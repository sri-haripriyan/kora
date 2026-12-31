import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/**
 * Valkey/Redis-compatible atomic Lua script to pop the first eligible partner.
 */
const ATOMIC_PAIR_LUA = `
local queueKey = KEYS[1]
local entryPrefix = KEYS[2]
local requesterId = ARGV[1]
local nowTs = tonumber(ARGV[2])
local excludedCsv = ARGV[3] or ""

local excluded = {}
excluded[requesterId] = true
for id in string.gmatch(excludedCsv, "([^,]+)") do
  if id ~= "" then
    excluded[id] = true
  end
end

local len = redis.call("LLEN", queueKey)
for i = 0, len - 1 do
  local candidateId = redis.call("LINDEX", queueKey, i)
  if candidateId then
    local entryKey = entryPrefix .. candidateId
    local expiresAt = tonumber(redis.call("HGET", entryKey, "expiresAt") or "0")
    if expiresAt == 0 or expiresAt < nowTs then
      redis.call("LREM", queueKey, 1, candidateId)
      redis.call("DEL", entryKey)
    elseif not excluded[candidateId] then
      redis.call("LREM", queueKey, 1, candidateId)
      redis.call("DEL", entryKey)
      return candidateId
    end
  end
end

return nil
`;

const RATE_LIMIT_LUA = `
local key = KEYS[1]
local window = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])

local current = redis.call("INCR", key)
if current == 1 then
  redis.call("EXPIRE", key, window)
end
local ttl = redis.call("TTL", key)
if current > limit then
  return {0, 0, ttl}
end
return {1, limit - current, ttl}
`;

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis;
  private ready = false;

  constructor(private readonly configService: ConfigService) {
    const redisUrl =
      this.configService.get<string>('REDIS_URL') ?? 'redis://localhost:6379';
    this.client = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      retryStrategy: (times) => Math.min(times * 250, 5000),
    });

    this.client.on('ready', () => {
      this.ready = true;
      this.logger.log('Valkey/Redis connection ready');
    });

    this.client.on('close', () => {
      this.ready = false;
      this.logger.warn('Valkey/Redis connection closed; attempting recovery');
    });

    this.client.on('error', (err) => {
      this.ready = false;
      this.logger.error(`Valkey/Redis error: ${err.message}`);
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.client.connect();
      this.ready = true;
    } catch (error) {
      this.ready = false;
      this.logger.error(
        'Initial Valkey/Redis connection failed; server will continue and recover when available',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit().catch(() => undefined);
    this.logger.log('Disconnected from Valkey/Redis');
  }

  getClient(): Redis {
    return this.client;
  }

  assertAvailable(): void {
    if (!this.ready && this.client.status !== 'ready') {
      throw new ServiceUnavailableException({
        code: 'REDIS_UNAVAILABLE',
        message:
          'Matchmaking storage is temporarily recovering. Please try again in a few seconds.',
      });
    }
  }

  async isHealthy(): Promise<boolean> {
    try {
      const pong = await this.client.ping();
      this.ready = pong === 'PONG';
      return this.ready;
    } catch {
      this.ready = false;
      return false;
    }
  }

  async atomicFindAndPopPartner(
    queueKey: string,
    entryPrefix: string,
    requesterId: string,
    excludedUserIds: string[],
  ): Promise<string | null> {
    this.assertAvailable();
    const nowTs = Math.floor(Date.now() / 1000);
    const result = await this.client.eval(
      ATOMIC_PAIR_LUA,
      2,
      queueKey,
      entryPrefix,
      requesterId,
      String(nowTs),
      excludedUserIds.join(','),
    );
    return typeof result === 'string' ? result : null;
  }

  async checkRateLimit(
    key: string,
    limit: number,
    windowSeconds: number,
  ): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
    this.assertAvailable();
    const res = (await this.client.eval(
      RATE_LIMIT_LUA,
      1,
      key,
      String(windowSeconds),
      String(limit),
    )) as [number, number, number];

    return {
      allowed: res[0] === 1,
      remaining: Math.max(0, res[1]),
      retryAfterSeconds: Math.max(1, res[2]),
    };
  }
}
