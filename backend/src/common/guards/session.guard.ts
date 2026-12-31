import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import type { SessionUserDto } from '../../shared';
import {
  AuthService,
  SESSION_COOKIE_NAME,
} from '../../modules/auth/auth.service';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: SessionUserDto }>();
    const token = request.cookies?.[SESSION_COOKIE_NAME] as string | undefined;

    const user = await this.authService.getUserFromToken(token);
    if (!user) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Valid guest or user session required.',
      });
    }

    if (user.status === 'BANNED') {
      throw new ForbiddenException({
        code: 'USER_BANNED',
        message: 'Your access has been suspended for violating community guidelines.',
      });
    }

    request.user = user;
    return true;
  }
}
