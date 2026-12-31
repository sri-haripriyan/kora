import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import * as cookie from 'cookie';
import {
  chatSendSchema,
  chatTypingSchema,
  matchCancelSchema,
  matchJoinSchema,
  matchNextSchema,
  safetyBlockSchema,
  safetyReportSchema,
  sessionLeaveSchema,
  webrtcAnswerSchema,
  webrtcIceCandidateSchema,
  webrtcOfferSchema,
  type AckResponse,
  type ClientToServerEvents,
  type ErrorCode,
  type ServerToClientEvents,
  type SessionUserDto,
} from '../../shared';
import { AuthService, SESSION_COOKIE_NAME } from '../auth/auth.service';
import { MatchmakingService } from '../matchmaking/matchmaking.service';
import { QueueService } from '../matchmaking/queue.service';
import { SessionsService } from '../sessions/sessions.service';
import { SafetyService } from '../safety/safety.service';
import { ChatService } from './chat.service';

type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents> & {
  data: {
    user?: SessionUserDto;
  };
};

@WebSocketGateway({
  cors: {
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      const allowed = (
        process.env['FRONTEND_URL'] || 'http://localhost:5173'
      )
        .split(',')
        .map((s) => s.trim());
      if (!origin || allowed.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('CORS origin not allowed'));
      }
    },
    credentials: true,
  },
  transports: ['websocket', 'polling'],
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  server!: Server<ClientToServerEvents, ServerToClientEvents>;

  constructor(
    private readonly authService: AuthService,
    private readonly matchmakingService: MatchmakingService,
    private readonly queueService: QueueService,
    private readonly sessionsService: SessionsService,
    private readonly safetyService: SafetyService,
    private readonly chatService: ChatService,
  ) {}

  private userRoom(userId: string): string {
    return `user:${userId}`;
  }

  private sessionRoom(sessionId: string): string {
    return `session:${sessionId}`;
  }

  private extractError(err: unknown): {
    code: ErrorCode;
    message: string;
    retryAfterSeconds?: number;
  } {
    if (
      typeof err === 'object' &&
      err !== null &&
      'getResponse' in err &&
      typeof (err as { getResponse: () => unknown }).getResponse === 'function'
    ) {
      const resp = (err as { getResponse: () => unknown }).getResponse();
      if (typeof resp === 'object' && resp !== null) {
        const obj = resp as Record<string, unknown>;
        return {
          code: (obj['code'] as ErrorCode) ?? 'INTERNAL_ERROR',
          message:
            typeof obj['message'] === 'string'
              ? obj['message']
              : 'Request failed',
          retryAfterSeconds:
            typeof obj['retryAfterSeconds'] === 'number'
              ? obj['retryAfterSeconds']
              : undefined,
        };
      }
    }
    if (err instanceof Error) {
      return { code: 'INTERNAL_ERROR', message: err.message };
    }
    return { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' };
  }

  async handleConnection(client: TypedSocket): Promise<void> {
    try {
      const rawCookie = client.handshake.headers.cookie ?? '';
      const parsed = cookie.parse(rawCookie);
      const token = parsed[SESSION_COOKIE_NAME];
      const user = await this.authService.getUserFromToken(token);

      if (!user) {
        client.emit('server:error', {
          code: 'UNAUTHORIZED',
          message: 'Valid session cookie required.',
        });
        client.disconnect(true);
        return;
      }

      if (user.status === 'BANNED') {
        client.emit('server:error', {
          code: 'USER_BANNED',
          message: 'Your access has been suspended.',
        });
        client.disconnect(true);
        return;
      }

      client.data.user = user;
      await client.join(this.userRoom(user.id));
      await this.queueService.markOnline(user.id);
      this.logger.debug(`Socket connected: ${client.id} (user ${user.id})`);
    } catch (error) {
      const errInfo = this.extractError(error);
      client.emit('server:error', errInfo);
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: TypedSocket): Promise<void> {
    const user = client.data.user;
    if (!user) return;

    try {
      const socketsInRoom = await this.server
        .in(this.userRoom(user.id))
        .fetchSockets();
      if (socketsInRoom.length > 0) {
        return;
      }

      await this.queueService.markOffline(user.id);
      const { endedSession, partnerId } =
        await this.matchmakingService.handleUserDisconnect(user.id);

      if (endedSession && partnerId) {
        this.server.to(this.userRoom(partnerId)).emit('match:ended', {
          sessionId: endedSession.id,
          reason: 'DISCONNECTED',
          endedAt: new Date().toISOString(),
        });
      }
      this.logger.debug(`Socket disconnected: ${client.id} (user ${user.id})`);
    } catch (error) {
      this.logger.error(
        `Disconnect cleanup error for user ${user.id}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  @SubscribeMessage('match:join')
  async handleMatchJoin(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body: unknown,
  ): Promise<AckResponse> {
    const user = client.data.user;
    if (!user) {
      return {
        ok: false,
        error: { code: 'UNAUTHORIZED', message: 'Not authenticated' },
      };
    }

    const parsed = matchJoinSchema.safeParse(body);
    if (!parsed.success) {
      return {
        ok: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.errors[0]?.message ?? 'Invalid match payload',
        },
      };
    }

    try {
      const result = await this.matchmakingService.joinQueue(
        user.id,
        parsed.data.mode,
      );

      if (!result.matched) {
        const queuedPayload = {
          requestId: result.requestId,
          mode: result.mode,
          queuedAt: result.queuedAt,
        };
        client.emit('match:queued', queuedPayload);
        return { ok: true, data: queuedPayload };
      }

      const { session, partnerId } = result;
      const sessionRoomName = this.sessionRoom(session.id);

      await Promise.all([
        this.server.in(this.userRoom(user.id)).socketsJoin(sessionRoomName),
        this.server.in(this.userRoom(partnerId)).socketsJoin(sessionRoomName),
      ]);

      // Assign deterministic WebRTC initiator role to avoid offer glare
      this.server.to(this.userRoom(user.id)).emit('match:found', {
        sessionId: session.id,
        mode: session.mode,
        partnerId,
        partnerLabel: 'Stranger',
        state: session.state,
        startedAt: session.startedAt,
        isInitiator: true,
      });

      this.server.to(this.userRoom(partnerId)).emit('match:found', {
        sessionId: session.id,
        mode: session.mode,
        partnerId: user.id,
        partnerLabel: 'Stranger',
        state: session.state,
        startedAt: session.startedAt,
        isInitiator: false,
      });

      return {
        ok: true,
        data: {
          requestId: session.id,
          mode: session.mode,
          queuedAt: session.startedAt,
        },
      };
    } catch (err) {
      const error = this.extractError(err);
      client.emit('server:error', error);
      return { ok: false, error };
    }
  }

  @SubscribeMessage('match:cancel')
  async handleMatchCancel(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body: unknown,
  ): Promise<AckResponse<{ cancelled: boolean }>> {
    const user = client.data.user;
    if (!user) {
      return {
        ok: false,
        error: { code: 'UNAUTHORIZED', message: 'Not authenticated' },
      };
    }

    const parsed = matchCancelSchema.safeParse(body ?? {});
    if (!parsed.success) {
      return {
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid cancel payload' },
      };
    }

    try {
      const cancelled = await this.matchmakingService.cancelQueue(user.id);
      if (cancelled) {
        client.emit('match:cancelled', {
          requestId: parsed.data.requestId,
          reason: 'User cancelled search',
        });
      }
      return { ok: true, data: { cancelled } };
    } catch (err) {
      return { ok: false, error: this.extractError(err) };
    }
  }

  @SubscribeMessage('match:next')
  async handleMatchNext(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body: unknown,
  ): Promise<AckResponse<{ skipped: boolean }>> {
    const user = client.data.user;
    if (!user) {
      return {
        ok: false,
        error: { code: 'UNAUTHORIZED', message: 'Not authenticated' },
      };
    }

    const parsed = matchNextSchema.safeParse(body);
    if (!parsed.success) {
      return {
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid skip payload' },
      };
    }

    try {
      const { endedSession, partnerId } =
        await this.matchmakingService.skipSession(
          user.id,
          parsed.data.sessionId,
        );

      const endedAt = new Date().toISOString();
      this.server.to(this.userRoom(partnerId)).emit('match:ended', {
        sessionId: endedSession.id,
        reason: 'PARTNER_LEFT',
        endedAt,
      });

      this.server.to(this.userRoom(user.id)).emit('match:ended', {
        sessionId: endedSession.id,
        reason: 'SKIPPED',
        endedAt,
      });

      const roomName = this.sessionRoom(endedSession.id);
      this.server.in(roomName).socketsLeave(roomName);

      return { ok: true, data: { skipped: true } };
    } catch (err) {
      return { ok: false, error: this.extractError(err) };
    }
  }

  @SubscribeMessage('session:leave')
  async handleSessionLeave(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body: unknown,
  ): Promise<AckResponse<{ left: boolean }>> {
    const user = client.data.user;
    if (!user) {
      return {
        ok: false,
        error: { code: 'UNAUTHORIZED', message: 'Not authenticated' },
      };
    }

    const parsed = sessionLeaveSchema.safeParse(body);
    if (!parsed.success) {
      return {
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid leave payload' },
      };
    }

    try {
      const result = await this.matchmakingService.leaveSession(
        user.id,
        parsed.data.sessionId,
      );

      if (result) {
        const endedAt = new Date().toISOString();
        this.server.to(this.userRoom(result.partnerId)).emit('match:ended', {
          sessionId: result.endedSession.id,
          reason: 'PARTNER_LEFT',
          endedAt,
        });
        this.server.to(this.userRoom(user.id)).emit('match:ended', {
          sessionId: result.endedSession.id,
          reason: 'USER_LEFT',
          endedAt,
        });
        const roomName = this.sessionRoom(result.endedSession.id);
        this.server.in(roomName).socketsLeave(roomName);
      }

      return { ok: true, data: { left: true } };
    } catch (err) {
      return { ok: false, error: this.extractError(err) };
    }
  }

  @SubscribeMessage('webrtc:offer')
  async handleWebRtcOffer(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body: unknown,
  ): Promise<void> {
    const user = client.data.user;
    if (!user) return;
    const parsed = webrtcOfferSchema.safeParse(body);
    if (!parsed.success) return;

    const session = await this.sessionsService.getSession(
      parsed.data.sessionId,
    );
    if (!session || session.state === 'ENDED' || session.mode !== 'VIDEO') {
      return;
    }
    const partnerId = this.sessionsService.getPartnerId(session, user.id);
    if (!partnerId) return;

    this.server.to(this.userRoom(partnerId)).emit('webrtc:offer', parsed.data);
  }

  @SubscribeMessage('webrtc:answer')
  async handleWebRtcAnswer(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body: unknown,
  ): Promise<void> {
    const user = client.data.user;
    if (!user) return;
    const parsed = webrtcAnswerSchema.safeParse(body);
    if (!parsed.success) return;

    const session = await this.sessionsService.getSession(
      parsed.data.sessionId,
    );
    if (!session || session.state === 'ENDED' || session.mode !== 'VIDEO') {
      return;
    }
    const partnerId = this.sessionsService.getPartnerId(session, user.id);
    if (!partnerId) return;

    this.server.to(this.userRoom(partnerId)).emit('webrtc:answer', parsed.data);
  }

  @SubscribeMessage('webrtc:ice-candidate')
  async handleWebRtcIceCandidate(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body: unknown,
  ): Promise<void> {
    const user = client.data.user;
    if (!user) return;
    const parsed = webrtcIceCandidateSchema.safeParse(body);
    if (!parsed.success) return;

    const session = await this.sessionsService.getSession(
      parsed.data.sessionId,
    );
    if (!session || session.state === 'ENDED' || session.mode !== 'VIDEO') {
      return;
    }
    const partnerId = this.sessionsService.getPartnerId(session, user.id);
    if (!partnerId) return;

    this.server
      .to(this.userRoom(partnerId))
      .emit('webrtc:ice-candidate', parsed.data);
  }

  @SubscribeMessage('chat:send')
  async handleChatSend(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body: unknown,
  ): Promise<AckResponse> {
    const user = client.data.user;
    if (!user) {
      return {
        ok: false,
        error: { code: 'UNAUTHORIZED', message: 'Not authenticated' },
      };
    }

    const parsed = chatSendSchema.safeParse(body);
    if (!parsed.success) {
      return {
        ok: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.errors[0]?.message ?? 'Invalid message',
        },
      };
    }

    try {
      const { message, partnerId } = await this.chatService.sendMessage(
        user.id,
        parsed.data,
      );

      this.server.to(this.userRoom(partnerId)).emit('chat:message', {
        ...message,
        senderLabel: 'Stranger',
      });

      return {
        ok: true,
        data: {
          ...message,
          senderLabel: 'You',
        },
      };
    } catch (err) {
      return { ok: false, error: this.extractError(err) };
    }
  }

  @SubscribeMessage('chat:typing')
  async handleChatTyping(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body: unknown,
  ): Promise<void> {
    const user = client.data.user;
    if (!user) return;

    const parsed = chatTypingSchema.safeParse(body);
    if (!parsed.success) return;

    const session = await this.sessionsService.getSession(
      parsed.data.sessionId,
    );
    if (!session || session.state === 'ENDED') return;

    const partnerId = this.sessionsService.getPartnerId(session, user.id);
    if (!partnerId) return;

    this.server.to(this.userRoom(partnerId)).emit('chat:typing', {
      sessionId: parsed.data.sessionId,
      senderId: user.id,
      isTyping: parsed.data.isTyping,
    });
  }

  @SubscribeMessage('safety:report')
  async handleSafetyReport(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body: unknown,
  ): Promise<AckResponse> {
    const user = client.data.user;
    if (!user) {
      return {
        ok: false,
        error: { code: 'UNAUTHORIZED', message: 'Not authenticated' },
      };
    }

    const parsed = safetyReportSchema.safeParse(body);
    if (!parsed.success) {
      return {
        ok: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.errors[0]?.message ?? 'Invalid report payload',
        },
      };
    }

    try {
      const receipt = await this.safetyService.submitReport(
        user.id,
        parsed.data,
      );
      client.emit('safety:report:received', receipt);
      return { ok: true, data: receipt };
    } catch (err) {
      return { ok: false, error: this.extractError(err) };
    }
  }

  @SubscribeMessage('safety:block')
  async handleSafetyBlock(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body: unknown,
  ): Promise<AckResponse> {
    const user = client.data.user;
    if (!user) {
      return {
        ok: false,
        error: { code: 'UNAUTHORIZED', message: 'Not authenticated' },
      };
    }

    const parsed = safetyBlockSchema.safeParse(body);
    if (!parsed.success) {
      return {
        ok: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid block payload',
        },
      };
    }

    try {
      const result = await this.safetyService.blockPartnerInSession(
        user.id,
        parsed.data,
      );

      const endedAt = new Date().toISOString();
      this.server.to(this.userRoom(result.blockedUserId)).emit('match:ended', {
        sessionId: result.sessionId,
        reason: 'BLOCKED',
        endedAt,
      });

      client.emit('safety:block:confirmed', result);
      client.emit('match:ended', {
        sessionId: result.sessionId,
        reason: 'BLOCKED',
        endedAt,
      });

      const roomName = this.sessionRoom(result.sessionId);
      this.server.in(roomName).socketsLeave(roomName);

      return { ok: true, data: result };
    } catch (err) {
      return { ok: false, error: this.extractError(err) };
    }
  }
}
