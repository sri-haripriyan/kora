import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  ageEligibilitySchema,
  type AgeEligibilityInput,
  type SessionUserDto,
} from '../../shared';
import { AuthService, SESSION_COOKIE_NAME } from './auth.service';
import { SessionGuard } from '../../common/guards/session.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('me')
  async getMe(@Req() req: Request): Promise<{ ok: true; user: SessionUserDto | null }> {
    const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const user = await this.authService.getUserFromToken(token);
    return { ok: true, user };
  }

  @Post('guest')
  async createGuest(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ ok: true; user: SessionUserDto }> {
    const existingToken = req.cookies?.[SESSION_COOKIE_NAME] as
      | string
      | undefined;
    const existingUser = await this.authService.getUserFromToken(existingToken);

    if (existingUser) {
      if (existingUser.status === 'BANNED') {
        return { ok: true, user: existingUser };
      }
      return { ok: true, user: existingUser };
    }

    const clientIp =
      (req.headers['x-forwarded-for'] as string | undefined)
        ?.split(',')[0]
        ?.trim() ||
      req.ip ||
      'unknown';

    const { user, cookieValue } =
      await this.authService.createGuestSession(clientIp);

    const isProd = process.env['NODE_ENV'] === 'production';
    res.cookie(SESSION_COOKIE_NAME, cookieValue, {
      httpOnly: true,
      sameSite: isProd ? 'none' : 'lax',
      secure: isProd,
      path: '/',
      maxAge: 1000 * 60 * 60 * 24, // 24 hours
    });

    return { ok: true, user };
  }

  @Post('age-eligibility')
  @UseGuards(SessionGuard)
  async confirmAgeEligibility(
    @CurrentUser() user: SessionUserDto,
    @Body(new ZodValidationPipe(ageEligibilitySchema)) _body: AgeEligibilityInput,
  ): Promise<{ ok: true; user: SessionUserDto }> {
    const updated = await this.authService.confirmAgeEligibility(user.id);
    return { ok: true, user: updated };
  }

  @Post('admin-promote')
  @UseGuards(SessionGuard)
  async promoteAdmin(
    @CurrentUser() user: SessionUserDto,
    @Headers('x-admin-bootstrap-key') bootstrapKey: string | undefined,
  ): Promise<{ ok: true; user: SessionUserDto }> {
    const updated = await this.authService.promoteToAdminWithBootstrapKey(
      user.id,
      bootstrapKey,
    );
    return { ok: true, user: updated };
  }
}
