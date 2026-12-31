import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  RATE_LIMITS,
  type ReportStatus,
  type SafetyBlockInput,
  type SafetyReportInput,
} from '../../shared';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { SessionsService } from '../sessions/sessions.service';

const BLOCKS_KEY_PREFIX = 'kora:blocks:';
const BLOCK_TTL_SECONDS = 60 * 60 * 24; // 24 hours temporary block
const REPORTS_LIST_KEY = 'kora:reports:ids';
const REPORT_KEY_PREFIX = 'kora:report:';
const REPORT_TTL_SECONDS = 60 * 60 * 24; // 24 hours temporary report retention

export interface EphemeralReport {
  id: string;
  reporterId: string;
  reportedUserId: string;
  sessionId: string;
  mode: 'TEXT' | 'VIDEO';
  reason: string;
  description: string | null;
  evidenceMessages: Array<{
    id: string;
    senderId: string;
    text: string;
    timestamp: string;
  }> | null;
  status: ReportStatus;
  moderatorNotes: string | null;
  reviewedById: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

@Injectable()
export class SafetyService {
  constructor(
    private readonly redis: RedisService,
    private readonly sessionsService: SessionsService,
  ) {}

  async getExcludedUserIds(userId: string): Promise<string[]> {
    this.redis.assertAvailable();
    return this.redis.getClient().smembers(`${BLOCKS_KEY_PREFIX}${userId}`);
  }

  async blockPartnerInSession(
    blockerId: string,
    input: SafetyBlockInput,
  ): Promise<{ sessionId: string; blockedUserId: string }> {
    const session = await this.sessionsService.getSession(input.sessionId);
    if (!session) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message: 'Session not found.',
      });
    }

    const partnerId = this.sessionsService.getPartnerId(session, blockerId);
    if (!partnerId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'You are not a participant of this session.',
      });
    }

    const client = this.redis.getClient();
    const pipeline = client.multi();
    pipeline.sadd(`${BLOCKS_KEY_PREFIX}${blockerId}`, partnerId);
    pipeline.expire(`${BLOCKS_KEY_PREFIX}${blockerId}`, BLOCK_TTL_SECONDS);
    pipeline.sadd(`${BLOCKS_KEY_PREFIX}${partnerId}`, blockerId);
    pipeline.expire(`${BLOCKS_KEY_PREFIX}${partnerId}`, BLOCK_TTL_SECONDS);
    await pipeline.exec();

    await this.sessionsService.endSession(input.sessionId, 'BLOCKED');

    return {
      sessionId: input.sessionId,
      blockedUserId: partnerId,
    };
  }

  async submitReport(
    reporterId: string,
    input: SafetyReportInput,
  ): Promise<{ reportId: string; sessionId: string; receivedAt: string }> {
    const rateCheck = await this.redis.checkRateLimit(
      `kora:rl:report:${reporterId}`,
      RATE_LIMITS.REPORT_SUBMIT.limit,
      RATE_LIMITS.REPORT_SUBMIT.windowSeconds,
    );

    if (!rateCheck.allowed) {
      throw new HttpException(
        {
          code: 'RATE_LIMITED',
          message:
            'Too many reports submitted. Please wait before submitting another.',
          retryAfterSeconds: rateCheck.retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const session = await this.sessionsService.getSession(input.sessionId);
    if (!session) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message: 'Session not found.',
      });
    }

    const partnerId = this.sessionsService.getPartnerId(session, reporterId);
    if (!partnerId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'You are not a participant of this session.',
      });
    }

    let evidenceMessages: EphemeralReport['evidenceMessages'] = null;
    if (session.mode === 'TEXT') {
      const recent = await this.sessionsService.getRecentMessages(
        input.sessionId,
      );
      if (recent.length > 0) {
        evidenceMessages = recent;
      }
    }

    const report: EphemeralReport = {
      id: `rep_${randomUUID().replace(/-/g, '').slice(0, 16)}`,
      reporterId,
      reportedUserId: partnerId,
      sessionId: input.sessionId,
      mode: session.mode,
      reason: input.reason,
      description: input.description ?? null,
      evidenceMessages,
      status: 'PENDING',
      moderatorNotes: null,
      reviewedById: null,
      createdAt: new Date().toISOString(),
      reviewedAt: null,
    };

    const client = this.redis.getClient();
    const pipeline = client.multi();
    pipeline.set(
      `${REPORT_KEY_PREFIX}${report.id}`,
      JSON.stringify(report),
      'EX',
      REPORT_TTL_SECONDS,
    );
    pipeline.lpush(REPORTS_LIST_KEY, report.id);
    pipeline.ltrim(REPORTS_LIST_KEY, 0, 199);
    pipeline.expire(REPORTS_LIST_KEY, REPORT_TTL_SECONDS);
    await pipeline.exec();

    return {
      reportId: report.id,
      sessionId: input.sessionId,
      receivedAt: report.createdAt,
    };
  }
}
