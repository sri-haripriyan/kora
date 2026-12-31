import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  AdminUpdateReportInput,
  AdminUserModerationInput,
  ReportStatus,
} from '../../shared';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { AuthService } from '../auth/auth.service';
import { SessionsService } from '../sessions/sessions.service';
import { QueueService } from '../matchmaking/queue.service';
import type { EphemeralReport } from '../safety/safety.service';

const REPORTS_LIST_KEY = 'kora:reports:ids';
const REPORT_KEY_PREFIX = 'kora:report:';
const AUDIT_LOG_KEY = 'kora:audit_logs';
const BANNED_SET_KEY = 'kora:banned_users';

@Injectable()
export class ModerationService {
  constructor(
    private readonly redis: RedisService,
    private readonly authService: AuthService,
    private readonly sessionsService: SessionsService,
    private readonly queueService: QueueService,
  ) {}

  async getOverview() {
    this.redis.assertAvailable();
    const [
      totalSessions,
      activeSessions,
      queueStats,
      reportIds,
      bannedUsers,
    ] = await Promise.all([
      this.sessionsService.getTotalSessionsCount(),
      this.sessionsService.getActiveSessionCount(),
      this.queueService.getStats(),
      this.redis.getClient().lrange(REPORTS_LIST_KEY, 0, -1),
      this.redis.getClient().scard(BANNED_SET_KEY),
    ]);

    const reports = await this.listReports();
    const pendingReports = reports.filter((r) => r.status === 'PENDING').length;

    return {
      totalSessions,
      activeSessions,
      searchingText: queueStats.searchingText,
      searchingVideo: queueStats.searchingVideo,
      onlineUsers: queueStats.onlineUsers,
      pendingReports,
      totalReports: reportIds.length,
      bannedUsers,
      ephemeralStorageNotice:
        'Reports, sessions, and temporary bans are stored in Valkey/Redis with TTLs and do not survive a service restart.',
    };
  }

  async listReports(status?: ReportStatus) {
    this.redis.assertAvailable();
    const ids = await this.redis.getClient().lrange(REPORTS_LIST_KEY, 0, 99);
    if (ids.length === 0) return [];

    const raws = await this.redis
      .getClient()
      .mget(ids.map((id) => `${REPORT_KEY_PREFIX}${id}`));

    const results: Array<{
      id: string;
      reason: string;
      description: string | null;
      status: string;
      moderatorNotes: string | null;
      createdAt: string;
      reviewedAt: string | null;
      evidenceMessages: EphemeralReport['evidenceMessages'];
      reporter: { id: string; displayName: string; status: string };
      reportedUser: { id: string; displayName: string; status: string };
      session: { id: string; mode: string };
    }> = [];

    for (const raw of raws) {
      if (!raw) continue;
      try {
        const rep = JSON.parse(raw) as EphemeralReport;
        if (status && rep.status !== status) continue;
        const reportedUser = await this.authService.getUserById(
          rep.reportedUserId,
        );
        results.push({
          id: rep.id,
          reason: rep.reason,
          description: rep.description,
          status: rep.status,
          moderatorNotes: rep.moderatorNotes,
          createdAt: rep.createdAt,
          reviewedAt: rep.reviewedAt,
          evidenceMessages: rep.evidenceMessages,
          reporter: {
            id: rep.reporterId,
            displayName: rep.reporterId,
            status: 'ACTIVE',
          },
          reportedUser: {
            id: rep.reportedUserId,
            displayName: reportedUser?.displayName ?? rep.reportedUserId,
            status: reportedUser?.status ?? 'ACTIVE',
          },
          session: {
            id: rep.sessionId,
            mode: rep.mode,
          },
        });
      } catch {
        // skip malformed entry
      }
    }

    return results;
  }

  async updateReport(
    reportId: string,
    actorId: string,
    input: AdminUpdateReportInput,
  ) {
    this.redis.assertAvailable();
    const key = `${REPORT_KEY_PREFIX}${reportId}`;
    const raw = await this.redis.getClient().get(key);
    if (!raw) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message: 'Report not found or expired.',
      });
    }

    const existing = JSON.parse(raw) as EphemeralReport;
    const updated: EphemeralReport = {
      ...existing,
      status: input.status,
      moderatorNotes: input.moderatorNotes ?? existing.moderatorNotes,
      reviewedById: actorId,
      reviewedAt: new Date().toISOString(),
    };

    await this.redis
      .getClient()
      .set(key, JSON.stringify(updated), 'EX', 60 * 60 * 24);
    await this.appendAuditLog({
      actorId,
      targetUserId: existing.reportedUserId,
      action: `REPORT_${input.status}`,
      details: { reportId },
    });

    return updated;
  }

  async moderateUser(
    targetUserId: string,
    actorId: string,
    input: AdminUserModerationInput,
  ) {
    const existing = await this.authService.getUserById(targetUserId);
    if (!existing) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message: 'Guest session not found or expired.',
      });
    }

    const updated = { ...existing, status: input.status };
    await this.authService.saveUser(updated);

    if (input.status === 'BANNED' || input.status === 'SUSPENDED') {
      await this.redis.getClient().sadd(BANNED_SET_KEY, targetUserId);
      await this.redis.getClient().expire(BANNED_SET_KEY, 60 * 60 * 24);
      await this.queueService.dequeue(targetUserId);
      const active =
        await this.sessionsService.getActiveSessionForUser(targetUserId);
      if (active) {
        await this.sessionsService.endSession(active.id, 'SYSTEM');
      }
    } else {
      await this.redis.getClient().srem(BANNED_SET_KEY, targetUserId);
    }

    await this.appendAuditLog({
      actorId,
      targetUserId,
      action: `USER_STATUS_${input.status}`,
      details: { reason: input.reason },
    });

    return updated;
  }

  async listAuditLogs() {
    this.redis.assertAvailable();
    const raws = await this.redis.getClient().lrange(AUDIT_LOG_KEY, 0, 99);
    return raws
      .map((item) => {
        try {
          return JSON.parse(item) as Record<string, unknown>;
        } catch {
          return null;
        }
      })
      .filter((v): v is NonNullable<typeof v> => v !== null);
  }

  private async appendAuditLog(entry: {
    actorId: string;
    targetUserId: string;
    action: string;
    details: Record<string, unknown>;
  }): Promise<void> {
    const payload = JSON.stringify({
      ...entry,
      createdAt: new Date().toISOString(),
    });
    const client = this.redis.getClient();
    const pipeline = client.multi();
    pipeline.lpush(AUDIT_LOG_KEY, payload);
    pipeline.ltrim(AUDIT_LOG_KEY, 0, 199);
    pipeline.expire(AUDIT_LOG_KEY, 60 * 60 * 24);
    await pipeline.exec();
  }
}
