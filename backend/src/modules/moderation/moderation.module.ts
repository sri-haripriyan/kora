import { Module } from '@nestjs/common';
import { SessionsModule } from '../sessions/sessions.module';
import { MatchmakingModule } from '../matchmaking/matchmaking.module';
import { ModerationService } from './moderation.service';

@Module({
  imports: [SessionsModule, MatchmakingModule],
  providers: [ModerationService],
  exports: [ModerationService],
})
export class ModerationModule {}
