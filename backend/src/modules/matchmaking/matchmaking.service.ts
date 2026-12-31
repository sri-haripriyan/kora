import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  RATE_LIMITS,
  type ChatMode,
  type CommunityStatsDto,
} from '../../shared';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { AuthService } from '../auth/auth.service';
import { QueueService } from './queue.service';
import {
  SessionsService,
  type EphemeralSession,
} from '../sessions/sessions.service';
import { SafetyService } from '../safety/safety.service';

export type JoinQueueResult =
  | {
      matched: false;
      requestId: string;
      mode: ChatMode;
      queuedAt: string;
    }
  | {
      matched: true;
      session: EphemeralSession;
      partnerId: string;
    };

@Injectable()
export class MatchmakingService {
  constructor(
    private readonly redis: RedisService,
    private readonly authService: AuthService,
    private readonly queueService: QueueService,
    private readonly sessionsService: SessionsService,
    private readonly safetyService: SafetyService,
  ) {}

  async joinQueue(userId: string, mode: ChatMode): Promise<JoinQueueResult> {
    this.redis.assertAvailable();

    const rateCheck = await this.redis.checkRateLimit(
      `kora:rl:match_join:${userId}`,
      RATE_LIMITS.MATCH_JOIN.limit,
      RATE_LIMITS.MATCH_JOIN.windowSeconds,
    );
    if (!rateCheck.allowed) {
      throw new HttpException(
        {
          code: 'RATE_LIMITED',
          message: 'Too many matchmaking requests. Please wait a moment.',
          retryAfterSeconds: rateCheck.retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.authService.getUserById(userId);
    if (!user || user.status === 'BANNED') {
      throw new ForbiddenException({
        code: 'USER_BANNED',
        message: 'Your session is not permitted to join matchmaking.',
      });
    }

    if (!user.ageEligible) {
      throw new ForbiddenException({
        code: 'AGE_INELIGIBLE',
        message: 'You must confirm adult (18+) eligibility before chatting.',
      });
    }

    const existingSession =
      await this.sessionsService.getActiveSessionForUser(userId);
    if (existingSession) {
      throw new BadRequestException({
        code: 'ALREADY_IN_SESSION',
        message: 'You are already in an active chat session.',
      });
    }

    const alreadyQueued = await this.queueService.isQueued(userId);
    if (alreadyQueued) {
      throw new BadRequestException({
        code: 'ALREADY_QUEUED',
        message: 'You are already searching for a match.',
      });
    }

    const [blockedIds, recentPartner] = await Promise.all([
      this.safetyService.getExcludedUserIds(userId),
      this.queueService.getRecentPartner(userId),
    ]);

    const excludedIds = new Set(blockedIds);
    if (recentPartner) {
      excludedIds.add(recentPartner);
    }

    const partnerId = await this.queueService.findAndPopPartner(
      userId,
      mode,
      Array.from(excludedIds),
    );

    if (!partnerId) {
      const requestId = randomUUID();
      const { queuedAt } = await this.queueService.enqueue(
        userId,
        mode,
        requestId,
      );
      return {
        matched: false,
        requestId,
        mode,
        queuedAt,
      };
    }

    const partnerActiveSession =
      await this.sessionsService.getActiveSessionForUser(partnerId);
    if (partnerActiveSession) {
      const requestId = randomUUID();
      const { queuedAt } = await this.queueService.enqueue(
        userId,
        mode,
        requestId,
      );
      return {
        matched: false,
        requestId,
        mode,
        queuedAt,
      };
    }

    const session = await this.sessionsService.createSession(
      mode,
      userId,
      partnerId,
    );
    await this.queueService.setRecentPartner(userId, partnerId);

    return {
      matched: true,
      session,
      partnerId,
    };
  }

  async cancelQueue(userId: string): Promise<boolean> {
    return this.queueService.dequeue(userId);
  }

  async skipSession(
    userId: string,
    sessionId: string,
  ): Promise<{ endedSession: EphemeralSession; partnerId: string }> {
    const rateCheck = await this.redis.checkRateLimit(
      `kora:rl:match_next:${userId}`,
      RATE_LIMITS.MATCH_NEXT.limit,
      RATE_LIMITS.MATCH_NEXT.windowSeconds,
    );
    if (!rateCheck.allowed) {
      throw new HttpException(
        {
          code: 'RATE_LIMITED',
          message: 'You are skipping too quickly. Please wait a moment.',
          retryAfterSeconds: rateCheck.retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const session = await this.sessionsService.getSession(sessionId);
    if (!session || session.state === 'ENDED') {
      throw new BadRequestException({
        code: 'SESSION_NOT_FOUND',
        message: 'Active session not found.',
      });
    }

    const partnerId = this.sessionsService.getPartnerId(session, userId);
    if (!partnerId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'You are not a participant of this session.',
      });
    }

    const ended = await this.sessionsService.endSession(sessionId, 'SKIPPED');
    return {
      endedSession: ended ?? session,
      partnerId,
    };
  }

  async leaveSession(
    userId: string,
    sessionId: string,
  ): Promise<{ endedSession: EphemeralSession; partnerId: string } | null> {
    const session = await this.sessionsService.getSession(sessionId);
    if (!session || session.state === 'ENDED') {
      return null;
    }

    const partnerId = this.sessionsService.getPartnerId(session, userId);
    if (!partnerId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'You are not a participant of this session.',
      });
    }

    const ended = await this.sessionsService.endSession(sessionId, 'USER_LEFT');
    return {
      endedSession: ended ?? session,
      partnerId,
    };
  }

  async handleUserDisconnect(userId: string): Promise<{
    endedSession?: EphemeralSession;
    partnerId?: string;
  }> {
    try {
      await this.queueService.dequeue(userId);
      const active = await this.sessionsService.getActiveSessionForUser(userId);
      if (!active) {
        return {};
      }

      const partnerId =
        this.sessionsService.getPartnerId(active, userId) ?? undefined;
      const ended = await this.sessionsService.endSession(
        active.id,
        'DISCONNECTED',
      );
      return {
        endedSession: ended ?? active,
        partnerId,
      };
    } catch {
      return {};
    }
  }

  async getCommunityStats(): Promise<CommunityStatsDto> {
    this.redis.assertAvailable();
    const [queueStats, activeSessions] = await Promise.all([
      this.queueService.getStats(),
      this.sessionsService.getActiveSessionCount(),
    ]);
    return {
      onlineUsers: queueStats.onlineUsers,
      searchingText: queueStats.searchingText,
      searchingVideo: queueStats.searchingVideo,
      activeSessions,
      updatedAt: new Date().toISOString(),
    };
  }
}
