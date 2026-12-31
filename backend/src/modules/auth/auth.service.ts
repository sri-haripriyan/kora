import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import { RATE_LIMITS, type SessionUserDto } from '../../shared';
import { RedisService } from '../../infrastructure/redis/redis.service';

export const SESSION_COOKIE_NAME = 'kora_session';
const USER_KEY_PREFIX = 'kora:user:';
const GUEST_USER_TTL_SECONDS = 60 * 60 * 24; // 24 hours temporary guest session

@Injectable()
export class AuthService {
  private readonly sessionSecret: string;

  constructor(
    private readonly redis: RedisService,
    private readonly configService: ConfigService,
  ) {
    const configured = this.configService.get<string>('SESSION_SECRET')?.trim();
    if (!configured && process.env['NODE_ENV'] === 'production') {
      throw new Error('SESSION_SECRET must be set in production');
    }
    this.sessionSecret = configured || randomBytes(32).toString('hex');
  }

  private userKey(userId: string): string {
    return `${USER_KEY_PREFIX}${userId}`;
  }

  signUserId(userId: string): string {
    const sig = createHmac('sha256', this.sessionSecret)
      .update(userId)
      .digest('base64url');
    return `${userId}.${sig}`;
  }

  verifySignedToken(token: string | undefined): string | null {
    if (!token) return null;
    const dotIndex = token.indexOf('.');
    if (dotIndex <= 0) return null;

    const userId = token.slice(0, dotIndex);
    const providedSig = token.slice(dotIndex + 1);
    if (!userId || !providedSig) return null;

    const expectedSig = createHmac('sha256', this.sessionSecret)
      .update(userId)
      .digest('base64url');

    const providedBuf = Buffer.from(providedSig);
    const expectedBuf = Buffer.from(expectedSig);
    if (providedBuf.length !== expectedBuf.length) return null;

    if (!timingSafeEqual(providedBuf, expectedBuf)) {
      return null;
    }
    return userId;
  }

  async getUserFromToken(
    token: string | undefined,
  ): Promise<SessionUserDto | null> {
    const userId = this.verifySignedToken(token);
    if (!userId) return null;

    this.redis.assertAvailable();
    const raw = await this.redis.getClient().get(this.userKey(userId));
    if (!raw) return null;
    try {
      const user = JSON.parse(raw) as SessionUserDto;
      await this.redis
        .getClient()
        .expire(this.userKey(userId), GUEST_USER_TTL_SECONDS);
      return user;
    } catch {
      return null;
    }
  }

  async getUserById(userId: string): Promise<SessionUserDto | null> {
    this.redis.assertAvailable();
    const raw = await this.redis.getClient().get(this.userKey(userId));
    if (!raw) return null;
    try {
      return JSON.parse(raw) as SessionUserDto;
    } catch {
      return null;
    }
  }

  async saveUser(user: SessionUserDto): Promise<void> {
    this.redis.assertAvailable();
    await this.redis
      .getClient()
      .set(
        this.userKey(user.id),
        JSON.stringify(user),
        'EX',
        GUEST_USER_TTL_SECONDS,
      );
  }

  async createGuestSession(clientIp: string): Promise<{
    user: SessionUserDto;
    cookieValue: string;
  }> {
    const rateCheck = await this.redis.checkRateLimit(
      `kora:rl:guest:${clientIp}`,
      RATE_LIMITS.GUEST_SESSION_CREATE.limit,
      RATE_LIMITS.GUEST_SESSION_CREATE.windowSeconds,
    );

    if (!rateCheck.allowed) {
      throw new HttpException(
        {
          code: 'RATE_LIMITED',
          message: 'Too many guest sessions created. Please try again later.',
          retryAfterSeconds: rateCheck.retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const suffix = randomBytes(3).toString('hex').toUpperCase();
    const user: SessionUserDto = {
      id: `gst_${randomUUID().replace(/-/g, '').slice(0, 16)}`,
      displayName: `Guest-${suffix}`,
      ageEligible: false,
      role: 'GUEST',
      status: 'ACTIVE',
    };

    await this.saveUser(user);
    const cookieValue = this.signUserId(user.id);
    return { user, cookieValue };
  }

  async confirmAgeEligibility(userId: string): Promise<SessionUserDto> {
    const existing = await this.getUserById(userId);
    if (!existing) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Guest session expired or lost. Please refresh.',
      });
    }
    const updated: SessionUserDto = { ...existing, ageEligible: true };
    await this.saveUser(updated);
    return updated;
  }

  async promoteToAdminWithBootstrapKey(
    userId: string,
    providedKey: string | undefined,
  ): Promise<SessionUserDto> {
    const bootstrapKey = this.configService
      .get<string>('ADMIN_BOOTSTRAP_KEY')
      ?.trim();

    if (!bootstrapKey || !providedKey) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Admin bootstrap is not enabled or key is missing.',
      });
    }

    const a = Buffer.from(bootstrapKey);
    const b = Buffer.from(providedKey);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Invalid bootstrap key.',
      });
    }

    const existing = await this.getUserById(userId);
    if (!existing) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Session not found.',
      });
    }
    const updated: SessionUserDto = { ...existing, role: 'ADMIN' };
    await this.saveUser(updated);
    return updated;
  }
}
