import { Controller, Get } from '@nestjs/common';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { MatchmakingService } from './matchmaking.service';

@Controller()
export class StatsController {
  constructor(
    private readonly redis: RedisService,
    private readonly matchmakingService: MatchmakingService,
  ) {}

  @Get('health')
  async getHealth() {
    const redisHealthy = await this.redis.isHealthy();

    return {
      ok: redisHealthy,
      status: redisHealthy ? 'healthy' : 'recovering',
      services: {
        redis: redisHealthy ? 'up' : 'recovering',
        webrtc: 'stun-signaling',
      },
      timestamp: new Date().toISOString(),
    };
  }

  @Get('stats')
  async getStats() {
    const stats = await this.matchmakingService.getCommunityStats();
    return {
      ok: true,
      stats,
    };
  }
}
