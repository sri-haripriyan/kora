import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  REPORT_EVIDENCE_MAX_MESSAGES,
  VALID_STATE_TRANSITIONS,
  type ChatMessageDto,
  type ChatMode,
  type MatchSessionState,
  type SessionEndReason,
} from '../../shared';
import { RedisService } from '../../infrastructure/redis/redis.service';

const SESSION_KEY_PREFIX = 'kora:session:';
const USER_SESSION_PREFIX = 'kora:user_session:';
const SESSION_MSGS_PREFIX = 'kora:session_msgs:';
const ACTIVE_SESSIONS_SET = 'kora:active_sessions';
const TOTAL_SESSIONS_KEY = 'kora:total_sessions_count';
const SESSION_TTL_SECONDS = 60 * 60 * 4; // 4 hours max ephemeral state

export interface EphemeralSession {
  id: string;
  mode: ChatMode;
  state: MatchSessionState;
  participantA: string;
  participantB: string;
  startedAt: string;
  endedAt?: string;
  endReason?: SessionEndReason;
}

@Injectable()
export class SessionsService {
  constructor(private readonly redis: RedisService) {}

  async createSession(
    mode: ChatMode,
    userA: string,
    userB: string,
  ): Promise<EphemeralSession> {
    this.redis.assertAvailable();
    const session: EphemeralSession = {
      id: `ses_${randomUUID().replace(/-/g, '').slice(0, 16)}`,
      mode,
      state: 'ACTIVE',
      participantA: userA,
      participantB: userB,
      startedAt: new Date().toISOString(),
    };

    const client = this.redis.getClient();
    const pipeline = client.multi();
    pipeline.set(
      `${SESSION_KEY_PREFIX}${session.id}`,
      JSON.stringify(session),
      'EX',
      SESSION_TTL_SECONDS,
    );
    pipeline.set(
      `${USER_SESSION_PREFIX}${userA}`,
      session.id,
      'EX',
      SESSION_TTL_SECONDS,
    );
    pipeline.set(
      `${USER_SESSION_PREFIX}${userB}`,
      session.id,
      'EX',
      SESSION_TTL_SECONDS,
    );
    pipeline.sadd(ACTIVE_SESSIONS_SET, session.id);
    pipeline.expire(ACTIVE_SESSIONS_SET, SESSION_TTL_SECONDS);
    pipeline.incr(TOTAL_SESSIONS_KEY);
    pipeline.expire(TOTAL_SESSIONS_KEY, 60 * 60 * 24 * 7);
    await pipeline.exec();

    return session;
  }

  async getSession(sessionId: string): Promise<EphemeralSession | null> {
    this.redis.assertAvailable();
    const raw = await this.redis
      .getClient()
      .get(`${SESSION_KEY_PREFIX}${sessionId}`);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as EphemeralSession;
    } catch {
      return null;
    }
  }

  async getActiveSessionForUser(
    userId: string,
  ): Promise<EphemeralSession | null> {
    this.redis.assertAvailable();
    const sessionId = await this.redis
      .getClient()
      .get(`${USER_SESSION_PREFIX}${userId}`);
    if (!sessionId) return null;
    const session = await this.getSession(sessionId);
    if (!session || session.state === 'ENDED') {
      await this.redis.getClient().del(`${USER_SESSION_PREFIX}${userId}`);
      return null;
    }
    return session;
  }

  async transitionState(
    sessionId: string,
    nextState: MatchSessionState,
  ): Promise<EphemeralSession | null> {
    const session = await this.getSession(sessionId);
    if (!session) return null;

    const allowed = VALID_STATE_TRANSITIONS[session.state] ?? [];
    if (!allowed.includes(nextState)) {
      throw new BadRequestException({
        code: 'INVALID_STATE_TRANSITION',
        message: `Cannot transition session from ${session.state} to ${nextState}`,
      });
    }

    const updated: EphemeralSession = { ...session, state: nextState };
    await this.redis
      .getClient()
      .set(
        `${SESSION_KEY_PREFIX}${sessionId}`,
        JSON.stringify(updated),
        'EX',
        SESSION_TTL_SECONDS,
      );
    return updated;
  }

  async endSession(
    sessionId: string,
    reason: SessionEndReason,
  ): Promise<EphemeralSession | null> {
    const session = await this.getSession(sessionId);
    if (!session || session.state === 'ENDED') {
      return session;
    }

    const ended: EphemeralSession = {
      ...session,
      state: 'ENDED',
      endedAt: new Date().toISOString(),
      endReason: reason,
    };

    const client = this.redis.getClient();
    const pipeline = client.multi();
    pipeline.set(
      `${SESSION_KEY_PREFIX}${sessionId}`,
      JSON.stringify(ended),
      'EX',
      3600,
    );
    pipeline.del(`${USER_SESSION_PREFIX}${session.participantA}`);
    pipeline.del(`${USER_SESSION_PREFIX}${session.participantB}`);
    pipeline.srem(ACTIVE_SESSIONS_SET, sessionId);
    await pipeline.exec();

    return ended;
  }

  getPartnerId(session: EphemeralSession, userId: string): string | null {
    if (session.participantA === userId) return session.participantB;
    if (session.participantB === userId) return session.participantA;
    return null;
  }

  async appendMessageEvidence(
    sessionId: string,
    msg: Pick<ChatMessageDto, 'id' | 'senderId' | 'text' | 'timestamp'>,
  ): Promise<void> {
    const key = `${SESSION_MSGS_PREFIX}${sessionId}`;
    const client = this.redis.getClient();
    const pipeline = client.multi();
    pipeline.rpush(key, JSON.stringify(msg));
    pipeline.ltrim(key, -REPORT_EVIDENCE_MAX_MESSAGES, -1);
    pipeline.expire(key, 3600);
    await pipeline.exec();
  }

  async getRecentMessages(
    sessionId: string,
  ): Promise<
    Array<Pick<ChatMessageDto, 'id' | 'senderId' | 'text' | 'timestamp'>>
  > {
    const raw = await this.redis
      .getClient()
      .lrange(`${SESSION_MSGS_PREFIX}${sessionId}`, 0, -1);
    return raw
      .map((item) => {
        try {
          return JSON.parse(item) as Pick<
            ChatMessageDto,
            'id' | 'senderId' | 'text' | 'timestamp'
          >;
        } catch {
          return null;
        }
      })
      .filter((v): v is NonNullable<typeof v> => v !== null);
  }

  async getActiveSessionCount(): Promise<number> {
    return this.redis.getClient().scard(ACTIVE_SESSIONS_SET);
  }

  async getTotalSessionsCount(): Promise<number> {
    const raw = await this.redis.getClient().get(TOTAL_SESSIONS_KEY);
    return raw ? Number(raw) : 0;
  }
}
