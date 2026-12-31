import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  RATE_LIMITS,
  type ChatMessageDto,
  type ChatSendInput,
} from '../../shared';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { SessionsService } from '../sessions/sessions.service';

@Injectable()
export class ChatService {
  constructor(
    private readonly redis: RedisService,
    private readonly sessionsService: SessionsService,
  ) {}

  async sendMessage(
    senderId: string,
    input: ChatSendInput,
  ): Promise<{ message: ChatMessageDto; partnerId: string }> {
    const rateCheck = await this.redis.checkRateLimit(
      `kora:rl:chat:${senderId}`,
      RATE_LIMITS.CHAT_SEND.limit,
      RATE_LIMITS.CHAT_SEND.windowSeconds,
    );

    if (!rateCheck.allowed) {
      throw new HttpException(
        {
          code: 'RATE_LIMITED',
          message: 'You are sending messages too quickly. Please slow down.',
          retryAfterSeconds: rateCheck.retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const session = await this.sessionsService.getSession(input.sessionId);
    if (!session || session.state === 'ENDED') {
      throw new BadRequestException({
        code: 'SESSION_NOT_FOUND',
        message: 'This chat session has ended.',
      });
    }

    const partnerId = this.sessionsService.getPartnerId(session, senderId);
    if (!partnerId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'You are not a participant of this session.',
      });
    }

    // Deduplicate retries by clientMessageId
    const dedupKey = `kora:dedup:${input.sessionId}:${senderId}:${input.clientMessageId}`;
    const existingRaw = await this.redis.getClient().get(dedupKey);
    if (existingRaw) {
      return {
        message: JSON.parse(existingRaw) as ChatMessageDto,
        partnerId,
      };
    }

    const message: ChatMessageDto = {
      id: randomUUID(),
      clientMessageId: input.clientMessageId,
      sessionId: input.sessionId,
      senderId,
      senderLabel: 'Stranger',
      text: input.text,
      timestamp: new Date().toISOString(),
    };

    await Promise.all([
      this.redis
        .getClient()
        .set(dedupKey, JSON.stringify(message), 'EX', 60),
      this.sessionsService.appendMessageEvidence(input.sessionId, {
        id: message.id,
        senderId: message.senderId,
        text: message.text,
        timestamp: message.timestamp,
      }),
    ]);

    return { message, partnerId };
  }
}
