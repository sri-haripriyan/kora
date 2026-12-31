import { Module } from '@nestjs/common';
import { SessionsModule } from '../sessions/sessions.module';
import { SafetyModule } from '../safety/safety.module';
import { QueueService } from './queue.service';
import { MatchmakingService } from './matchmaking.service';

@Module({
  imports: [SessionsModule, SafetyModule],
  providers: [QueueService, MatchmakingService],
  exports: [QueueService, MatchmakingService],
})
export class MatchmakingModule {}
