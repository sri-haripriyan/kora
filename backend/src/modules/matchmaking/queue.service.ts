import { Injectable } from '@nestjs/common';
import {
  computeRecentPartnerCooldownSeconds,
  QUEUE_ENTRY_TTL_SECONDS,
  type ChatMode,
} from '../../shared';
import { RedisService } from '../../infrastructure/redis/redis.service';

const QUEUE_KEY_PREFIX = 'kora:queue:';
const ENTRY_KEY_PREFIX = 'kora:queue_entry:';
const RECENT_PARTNER_PREFIX = 'kora:recent_partner:';
const ONLINE_USERS_KEY = 'kora:online_users';

@Injectable()
export class QueueService {
  constructor(private readonly redis: RedisService) {}

  private queueKey(mode: ChatMode): string {
    return `${QUEUE_KEY_PREFIX}${mode}`;
  }

  private entryKey(userId: string): string {
    return `${ENTRY_KEY_PREFIX}${userId}`;
  }

  async markOnline(userId: string): Promise<void> {
    const client = this.redis.getClient();
    await client.sadd(ONLINE_USERS_KEY, userId);
    await client.expire(ONLINE_USERS_KEY, 60 * 60 * 24);
  }

  async markOffline(userId: string): Promise<void> {
    await this.redis.getClient().srem(ONLINE_USERS_KEY, userId);
  }

  async isQueued(userId: string): Promise<boolean> {
    const exists = await this.redis.getClient().exists(this.entryKey(userId));
    return exists === 1;
  }

  async enqueue(
    userId: string,
    mode: ChatMode,
    requestId: string,
  ): Promise<{ queuedAt: string }> {
    const client = this.redis.getClient();
    const nowSec = Math.floor(Date.now() / 1000);
    const expiresAt = nowSec + QUEUE_ENTRY_TTL_SECONDS;
    const queuedAt = new Date().toISOString();

    const pipeline = client.multi();
    pipeline.hset(this.entryKey(userId), {
      userId,
      mode,
      requestId,
      queuedAt,
      expiresAt: String(expiresAt),
    });
    pipeline.expire(this.entryKey(userId), QUEUE_ENTRY_TTL_SECONDS);
    // Remove any stale occurrence before pushing to tail
    pipeline.lrem(this.queueKey(mode), 0, userId);
    pipeline.rpush(this.queueKey(mode), userId);
    await pipeline.exec();

    return { queuedAt };
  }

  async dequeue(userId: string): Promise<boolean> {
    const client = this.redis.getClient();
    const mode = (await client.hget(this.entryKey(userId), 'mode')) as
      | ChatMode
      | null;

    const pipeline = client.multi();
    pipeline.del(this.entryKey(userId));
    if (mode) {
      pipeline.lrem(this.queueKey(mode), 0, userId);
    } else {
      pipeline.lrem(this.queueKey('TEXT'), 0, userId);
      pipeline.lrem(this.queueKey('VIDEO'), 0, userId);
    }
    await pipeline.exec();
    return Boolean(mode);
  }

  async findAndPopPartner(
    requesterId: string,
    mode: ChatMode,
    excludedUserIds: string[],
  ): Promise<string | null> {
    return this.redis.atomicFindAndPopPartner(
      this.queueKey(mode),
      ENTRY_KEY_PREFIX,
      requesterId,
      excludedUserIds,
    );
  }

  async getAdaptiveCooldownSeconds(): Promise<number> {
    const onlineUsers = await this.redis.getClient().scard(ONLINE_USERS_KEY);
    return computeRecentPartnerCooldownSeconds(onlineUsers);
  }

  async setRecentPartner(userA: string, userB: string): Promise<void> {
    const client = this.redis.getClient();
    const cooldownSeconds = await this.getAdaptiveCooldownSeconds();
    const nowMs = Date.now();

    const pipeline = client.multi();
    pipeline.set(
      `${RECENT_PARTNER_PREFIX}${userA}`,
      JSON.stringify({ partnerId: userB, matchedAt: nowMs }),
      'EX',
      cooldownSeconds,
    );
    pipeline.set(
      `${RECENT_PARTNER_PREFIX}${userB}`,
      JSON.stringify({ partnerId: userA, matchedAt: nowMs }),
      'EX',
      cooldownSeconds,
    );
    await pipeline.exec();
  }

  async getRecentPartner(userId: string): Promise<string | null> {
    const key = `${RECENT_PARTNER_PREFIX}${userId}`;
    const raw = await this.redis.getClient().get(key);
    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw) as {
        partnerId?: string;
        matchedAt?: number;
      };
      if (!parsed.partnerId || !parsed.matchedAt) return null;

      const cooldownSeconds = await this.getAdaptiveCooldownSeconds();
      const elapsedSeconds = (Date.now() - parsed.matchedAt) / 1000;
      if (elapsedSeconds >= cooldownSeconds) {
        await this.redis.getClient().del(key);
        return null;
      }
      return parsed.partnerId;
    } catch {
      // Backward compatibility if a plain string partnerId was stored
      return raw;
    }
  }

  async getStats(): Promise<{
    onlineUsers: number;
    searchingText: number;
    searchingVideo: number;
  }> {
    const client = this.redis.getClient();
    const [onlineUsers, searchingText, searchingVideo] = await Promise.all([
      client.scard(ONLINE_USERS_KEY),
      client.llen(this.queueKey('TEXT')),
      client.llen(this.queueKey('VIDEO')),
    ]);
    return {
      onlineUsers,
      searchingText,
      searchingVideo,
    };
  }
}
