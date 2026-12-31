import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  adminUpdateReportSchema,
  adminUserModerationSchema,
  REPORT_STATUSES,
  type AdminUpdateReportInput,
  type AdminUserModerationInput,
  type ReportStatus,
  type SessionUserDto,
} from '../../shared';
import { SessionGuard } from '../../common/guards/session.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ModerationService } from '../moderation/moderation.service';

@Controller('admin')
@UseGuards(SessionGuard, RolesGuard)
@Roles('MODERATOR', 'ADMIN')
export class AdminController {
  constructor(private readonly moderationService: ModerationService) {}

  @Get('overview')
  async getOverview() {
    const overview = await this.moderationService.getOverview();
    return { ok: true, overview };
  }

  @Get('reports')
  async listReports(@Query('status') status?: string) {
    const validStatus =
      status && (REPORT_STATUSES as readonly string[]).includes(status)
        ? (status as ReportStatus)
        : undefined;
    const reports = await this.moderationService.listReports(validStatus);
    return { ok: true, reports };
  }

  @Patch('reports/:id')
  async updateReport(
    @Param('id') reportId: string,
    @CurrentUser() actor: SessionUserDto,
    @Body(new ZodValidationPipe(adminUpdateReportSchema))
    body: AdminUpdateReportInput,
  ) {
    const report = await this.moderationService.updateReport(
      reportId,
      actor.id,
      body,
    );
    return { ok: true, report };
  }

  @Post('users/:id/moderation')
  async moderateUser(
    @Param('id') targetUserId: string,
    @CurrentUser() actor: SessionUserDto,
    @Body(new ZodValidationPipe(adminUserModerationSchema))
    body: AdminUserModerationInput,
  ) {
    const user = await this.moderationService.moderateUser(
      targetUserId,
      actor.id,
      body,
    );
    return { ok: true, user };
  }

  @Get('audit-logs')
  async listAuditLogs() {
    const logs = await this.moderationService.listAuditLogs();
    return { ok: true, logs };
  }
}
