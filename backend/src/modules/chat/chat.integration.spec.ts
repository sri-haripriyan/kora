import { describe, expect, it } from 'vitest';
import { MatchmakingService } from '../matchmaking/matchmaking.service';
import { QueueService } from '../matchmaking/queue.service';
import { SessionsService } from '../sessions/sessions.service';
import { SafetyService } from '../safety/safety.service';
import { ChatService } from './chat.service';

function createInMemoryValkeyHarness() {
  const kv = new Map<string, string>();
  const hashes = new Map<string, Map<string, string>>();
  const lists = new Map<string, string[]>();
  const sets = new Map<string, Set<string>>();

  const mockRedisClient = {
    sadd: async (key: string, val: string) => {
      if (!sets.has(key)) sets.set(key, new Set());
      sets.get(key)!.add(val);
      return 1;
    },
    srem: async (key: string, val: string) => {
      sets.get(key)?.delete(val);
      return 1;
    },
    smembers: async (key: string) => Array.from(sets.get(key) ?? []),
    scard: async (key: string) => sets.get(key)?.size ?? 0,
    exists: async (key: string) => (kv.has(key) || hashes.has(key) ? 1 : 0),
    hget: async (key: string, field: string) =>
      hashes.get(key)?.get(field) ?? null,
    get: async (key: string) => kv.get(key) ?? null,
    set: async (key: string, val: string) => {
      kv.set(key, val);
      return 'OK';
    },
    del: async (key: string) => {
      kv.delete(key);
      hashes.delete(key);
      return 1;
    },
    expire: async () => 1,
    llen: async (key: string) => lists.get(key)?.length ?? 0,
    lrange: async (key: string, start: number, stop: number) => {
      const arr = lists.get(key) ?? [];
      return arr.slice(start, stop === -1 ? undefined : stop + 1);
    },
    multi: () => {
      const ops: Array<() => void> = [];
      const chain = {
        hset: (key: string, obj: Record<string, string>) => {
          ops.push(() => {
            if (!hashes.has(key)) hashes.set(key, new Map());
            const m = hashes.get(key)!;
            for (const [k, v] of Object.entries(obj)) m.set(k, v);
          });
          return chain;
        },
        expire: () => chain,
        lrem: (key: string, _count: number, val: string) => {
          ops.push(() => {
            const arr = lists.get(key) ?? [];
            lists.set(
              key,
              arr.filter((x) => x !== val),
            );
          });
          return chain;
        },
        rpush: (key: string, val: string) => {
          ops.push(() => {
            if (!lists.has(key)) lists.set(key, []);
            lists.get(key)!.push(val);
          });
          return chain;
        },
        lpush: (key: string, val: string) => {
          ops.push(() => {
            if (!lists.has(key)) lists.set(key, []);
            lists.get(key)!.unshift(val);
          });
          return chain;
        },
        ltrim: (key: string, start: number) => {
          ops.push(() => {
            const arr = lists.get(key) ?? [];
            if (start < 0) lists.set(key, arr.slice(start));
          });
          return chain;
        },
        del: (key: string) => {
          ops.push(() => {
            kv.delete(key);
            hashes.delete(key);
          });
          return chain;
        },
        set: (key: string, val: string) => {
          ops.push(() => {
            kv.set(key, val);
          });
          return chain;
        },
        sadd: (key: string, val: string) => {
          ops.push(() => {
            if (!sets.has(key)) sets.set(key, new Set());
            sets.get(key)!.add(val);
          });
          return chain;
        },
        srem: (key: string, val: string) => {
          ops.push(() => {
            sets.get(key)?.delete(val);
          });
          return chain;
        },
        incr: (key: string) => {
          ops.push(() => {
            const cur = Number(kv.get(key) ?? '0');
            kv.set(key, String(cur + 1));
          });
          return chain;
        },
        exec: async () => {
          ops.forEach((fn) => fn());
          return [];
        },
      };
      return chain;
    },
  };

  const redisService = {
    getClient: () => mockRedisClient,
    assertAvailable: () => undefined,
    checkRateLimit: async () => ({
      allowed: true,
      remaining: 50,
      retryAfterSeconds: 1,
    }),
    atomicFindAndPopPartner: async (
      queueKey: string,
      entryPrefix: string,
      requesterId: string,
      excludedUserIds: string[],
    ) => {
      const arr = lists.get(queueKey) ?? [];
      const excluded = new Set([requesterId, ...excludedUserIds]);
      for (let i = 0; i < arr.length; i++) {
        const candidate = arr[i]!;
        if (!excluded.has(candidate)) {
          arr.splice(i, 1);
          hashes.delete(`${entryPrefix}${candidate}`);
          return candidate;
        }
      }
      return null;
    },
  };

  const authService = {
    getUserById: async (id: string) => ({
      id,
      displayName: id,
      ageEligible: true,
      role: 'GUEST',
      status: 'ACTIVE',
    }),
  };

  const queueService = new QueueService(redisService as never);
  const sessionsService = new SessionsService(redisService as never);
  const safetyService = new SafetyService(
    redisService as never,
    sessionsService,
  );
  const matchmakingService = new MatchmakingService(
    redisService as never,
    authService as never,
    queueService,
    sessionsService,
    safetyService,
  );
  const chatService = new ChatService(redisService as never, sessionsService);

  return { matchmakingService, safetyService, chatService };
}

describe('Two-client Valkey matchmaking, chat, video, skip, and block integration', () => {
  it('pairs two TEXT clients, exchanges deduplicated messages, and handles skip', async () => {
    const { matchmakingService, chatService } = createInMemoryValkeyHarness();

    const joinA = await matchmakingService.joinQueue('alice', 'TEXT');
    expect(joinA.matched).toBe(false);

    const joinB = await matchmakingService.joinQueue('bob', 'TEXT');
    expect(joinB.matched).toBe(true);
    if (!joinB.matched) return;

    const sessionId = joinB.session.id;

    const msg1 = await chatService.sendMessage('alice', {
      sessionId,
      clientMessageId: 'cid-1',
      text: 'Hello Bob!',
    });
    const msg1Retry = await chatService.sendMessage('alice', {
      sessionId,
      clientMessageId: 'cid-1',
      text: 'Hello Bob!',
    });
    expect(msg1.message.id).toBe(msg1Retry.message.id);
    expect(msg1.partnerId).toBe('bob');

    const skipped = await matchmakingService.skipSession('alice', sessionId);
    expect(skipped.partnerId).toBe('bob');
  });

  it('pairs two VIDEO clients for WebRTC signaling', async () => {
    const { matchmakingService } = createInMemoryValkeyHarness();

    await matchmakingService.joinQueue('alice', 'VIDEO');
    const match = await matchmakingService.joinQueue('bob', 'VIDEO');
    expect(match.matched).toBe(true);
    if (match.matched) {
      expect(match.session.mode).toBe('VIDEO');
    }
  });

  it('prevents a temporarily blocked pair from being matched again', async () => {
    const { matchmakingService, safetyService } = createInMemoryValkeyHarness();

    await matchmakingService.joinQueue('alice', 'TEXT');
    const match = await matchmakingService.joinQueue('bob', 'TEXT');
    expect(match.matched).toBe(true);
    if (!match.matched) return;

    await safetyService.blockPartnerInSession('alice', {
      sessionId: match.session.id,
    });

    const reA = await matchmakingService.joinQueue('alice', 'TEXT');
    const reB = await matchmakingService.joinQueue('bob', 'TEXT');
    expect(reA.matched).toBe(false);
    expect(reB.matched).toBe(false);
  });
});
