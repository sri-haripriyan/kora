import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { SessionUserDto } from '../../shared';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): SessionUserDto | undefined => {
    const request = ctx.switchToHttp().getRequest<{ user?: SessionUserDto }>();
    return request.user;
  },
);
