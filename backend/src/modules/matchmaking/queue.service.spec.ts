import { describe, expect, it, vi } from 'vitest';
import { computeRecentPartnerCooldownSeconds } from '../../shared';
import { QueueService } from './queue.service';

describe('QueueService adaptive recent-partner cooldown', () => {
  it('decreases cooldown for small user counts and increases it for large user counts', () => {
    expect(computeRecentPartnerCooldownSeconds(2)).toBe(5);
    expect(computeRecentPartnerCooldownSeconds(10)).toBe(30);
    expect(computeRecentPartnerCooldownSeconds(35)).toBe(120);
    expect(computeRecentPartnerCooldownSeconds(100)).toBe(300);
  });

  it('stores recent partner with adaptive TTL based on online user count', async () => {
    const setMock = vi.fn();
    const execMock = vi.fn().mockResolvedValue([]);
    const client = {
      scard: vi.fn().mockResolvedValue(80),
      multi: () => ({
        set: setMock,
        exec: execMock,
      }),
    };
    const redis = { getClient: () => client };
    const queueService = new QueueService(redis as never);

    await queueService.setRecentPartner('u1', 'u2');

    expect(setMock).toHaveBeenCalledWith(
      'kora:recent_partner:u1',
      expect.stringContaining('"partnerId":"u2"'),
      'EX',
      300,
    );
    expect(setMock).toHaveBeenCalledWith(
      'kora:recent_partner:u2',
      expect.stringContaining('"partnerId":"u1"'),
      'EX',
      300,
    );
  });

  it('clears recent partner early when online users drop and elapsed exceeds current cooldown', async () => {
    const delMock = vi.fn().mockResolvedValue(1);
    const client = {
      scard: vi.fn().mockResolvedValue(2), // 5s cooldown
      get: vi.fn().mockResolvedValue(
        JSON.stringify({
          partnerId: 'u2',
          matchedAt: Date.now() - 10_000, // 10s ago
        }),
      ),
      del: delMock,
    };
    const redis = { getClient: () => client };
    const queueService = new QueueService(redis as never);

    const partner = await queueService.getRecentPartner('u1');
    expect(partner).toBeNull();
    expect(delMock).toHaveBeenCalledWith('kora:recent_partner:u1');
  });
});
