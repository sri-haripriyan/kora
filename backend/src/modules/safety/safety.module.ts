import { Module } from '@nestjs/common';
import { SessionsModule } from '../sessions/sessions.module';
import { SafetyService } from './safety.service';

@Module({
  imports: [SessionsModule],
  providers: [SafetyService],
  exports: [SafetyService],
})
export class SafetyModule {}
