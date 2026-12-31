import { describe, expect, it, vi, beforeEach } from 'vitest';
import { MatchmakingService } from './matchmaking.service';

function createMocks() {
  const redis = {
    assertAvailable: vi.fn(),
    checkRateLimit: vi
      .fn()
      .mockResolvedValue({ allowed: true, remaining: 10, retryAfterSeconds: 1 }),
  };
  const authService = {
    getUserById: vi.fn().mockResolvedValue({
      id: 'user_1',
      displayName: 'Guest-1',
      status: 'ACTIVE',
      ageEligible: true,
      role: 'GUEST',
    }),
  };
  const queueService = {
    isQueued: vi.fn().mockResolvedValue(false),
    enqueue: vi.fn().mockResolvedValue({ queuedAt: '2026-01-01T00:00:00.000Z' }),
    dequeue: vi.fn().mockResolvedValue(true),
    findAndPopPartner: vi.fn().mockResolvedValue(null),
    setRecentPartner: vi.fn().mockResolvedValue(undefined),
    getRecentPartner: vi.fn().mockResolvedValue(null),
    getStats: vi
      .fn()
      .mockResolvedValue({ onlineUsers: 2, searchingText: 1, searchingVideo: 0 }),
  };
  const sessionsService = {
    getActiveSessionForUser: vi.fn().mockResolvedValue(null),
    getSession: vi.fn().mockResolvedValue(null),
    createSession: vi.fn().mockResolvedValue({
      id: 'sess_1',
      mode: 'TEXT',
      state: 'ACTIVE',
      participantA: 'user_1',
      participantB: 'user_2',
      startedAt: '2026-01-01T00:00:00.000Z',
    }),
    endSession: vi.fn().mockResolvedValue({
      id: 'sess_1',
      mode: 'TEXT',
      state: 'ENDED',
      participantA: 'user_1',
      participantB: 'user_2',
      startedAt: '2026-01-01T00:00:00.000Z',
    }),
    getPartnerId: vi.fn().mockReturnValue('user_2'),
    getActiveSessionCount: vi.fn().mockResolvedValue(1),
  };
  const safetyService = {
    getExcludedUserIds: vi.fn().mockResolvedValue([]),
  };

  const service = new MatchmakingService(
    redis as never,
    authService as never,
    queueService as never,
    sessionsService as never,
    safetyService as never,
  );

  return {
    service,
    redis,
    authService,
    queueService,
    sessionsService,
    safetyService,
  };
}

describe('MatchmakingService (Valkey/Redis)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('enqueues user when no partner is available', async () => {
    const { service, queueService } = createMocks();
    const res = await service.joinQueue('user_1', 'TEXT');
    expect(res.matched).toBe(false);
    expect(queueService.enqueue).toHaveBeenCalledTimes(1);
  });

  it('pairs two users when an eligible partner is in queue', async () => {
    const { service, queueService, sessionsService } = createMocks();
    queueService.findAndPopPartner.mockResolvedValueOnce('user_2');

    const res = await service.joinQueue('user_1', 'TEXT');
    expect(res.matched).toBe(true);
    if (res.matched) {
      expect(res.partnerId).toBe('user_2');
      expect(res.session.id).toBe('sess_1');
    }
    expect(sessionsService.createSession).toHaveBeenCalledWith(
      'TEXT',
      'user_1',
      'user_2',
    );
    expect(queueService.setRecentPartner).toHaveBeenCalledWith(
      'user_1',
      'user_2',
    );
  });

  it('prevents duplicate queue entries', async () => {
    const { service, queueService } = createMocks();
    queueService.isQueued.mockResolvedValueOnce(true);
    await expect(service.joinQueue('user_1', 'TEXT')).rejects.toThrow();
  });

  it('prevents joining when already in an active session', async () => {
    const { service, sessionsService } = createMocks();
    sessionsService.getActiveSessionForUser.mockResolvedValueOnce({
      id: 'sess_active',
    });
    await expect(service.joinQueue('user_1', 'TEXT')).rejects.toThrow();
  });

  it('excludes blocked users and recent partners when searching', async () => {
    const { service, safetyService, queueService } = createMocks();
    safetyService.getExcludedUserIds.mockResolvedValueOnce(['blocked_1']);
    queueService.getRecentPartner.mockResolvedValueOnce('recent_1');

    await service.joinQueue('user_1', 'TEXT');
    expect(queueService.findAndPopPartner).toHaveBeenCalledWith(
      'user_1',
      'TEXT',
      ['blocked_1', 'recent_1'],
    );
  });

  it('throws when Redis/Valkey is unavailable', async () => {
    const { service, redis } = createMocks();
    redis.assertAvailable.mockImplementationOnce(() => {
      throw new Error('REDIS_UNAVAILABLE');
    });
    await expect(service.joinQueue('user_1', 'TEXT')).rejects.toThrow();
  });

  it('enforces rate limiting on matchmaking', async () => {
    const { service, redis } = createMocks();
    redis.checkRateLimit.mockResolvedValueOnce({
      allowed: false,
      remaining: 0,
      retryAfterSeconds: 30,
    });
    await expect(service.joinQueue('user_1', 'TEXT')).rejects.toThrow();
  });

  it('handles skipSession and ends active session with SKIPPED', async () => {
    const { service, sessionsService } = createMocks();
    sessionsService.getSession.mockResolvedValueOnce({
      id: 'sess_1',
      mode: 'TEXT',
      state: 'ACTIVE',
      participantA: 'user_1',
      participantB: 'user_2',
    });

    const res = await service.skipSession('user_1', 'sess_1');
    expect(res.partnerId).toBe('user_2');
    expect(sessionsService.endSession).toHaveBeenCalledWith('sess_1', 'SKIPPED');
  });

  it('cleans up queue and active session on disconnect', async () => {
    const { service, queueService, sessionsService } = createMocks();
    sessionsService.getActiveSessionForUser.mockResolvedValueOnce({
      id: 'sess_1',
      mode: 'TEXT',
      state: 'ACTIVE',
      participantA: 'user_1',
      participantB: 'user_2',
    });

    const res = await service.handleUserDisconnect('user_1');
    expect(queueService.dequeue).toHaveBeenCalledWith('user_1');
    expect(sessionsService.endSession).toHaveBeenCalledWith(
      'sess_1',
      'DISCONNECTED',
    );
    expect(res.partnerId).toBe('user_2');
  });
});
