import type {
  ChatMessageDto,
  ChatMode,
  ErrorCode,
  MatchFoundPayload,
  MatchSessionState,
  ServerErrorPayload,
  SessionEndReason,
} from '../types/session';
import type {
  ChatSendInput,
  ChatTypingInput,
  MatchCancelInput,
  MatchJoinInput,
  MatchNextInput,
  SafetyBlockInput,
  SafetyReportInput,
  SessionLeaveInput,
  WebRtcAnswerInput,
  WebRtcIceCandidateInput,
  WebRtcOfferInput,
} from '../schemas/validation';

export interface AckSuccess<T = unknown> {
  ok: true;
  data: T;
}

export interface AckFailure {
  ok: false;
  error: {
    code: ErrorCode;
    message: string;
    retryAfterSeconds?: number;
  };
}

export type AckResponse<T = unknown> = AckSuccess<T> | AckFailure;

export interface MatchQueuedPayload {
  requestId: string;
  mode: ChatMode;
  queuedAt: string;
}

export interface MatchCancelledPayload {
  requestId?: string;
  reason: string;
}

export interface MatchEndedPayload {
  sessionId: string;
  reason: SessionEndReason;
  endedAt: string;
}

export interface ChatTypingPayload {
  sessionId: string;
  senderId: string;
  isTyping: boolean;
}

export interface SessionUpdatedPayload {
  sessionId: string;
  state: MatchSessionState;
  partnerConnected: boolean;
}

export interface SafetyReportReceivedPayload {
  reportId: string;
  sessionId: string;
  receivedAt: string;
}

export interface SafetyBlockConfirmedPayload {
  sessionId: string;
  blockedUserId: string;
}

export interface ClientToServerEvents {
  'match:join': (
    payload: MatchJoinInput,
    ack?: (response: AckResponse<MatchQueuedPayload>) => void,
  ) => void;
  'match:cancel': (
    payload: MatchCancelInput,
    ack?: (response: AckResponse<{ cancelled: boolean }>) => void,
  ) => void;
  'match:next': (
    payload: MatchNextInput,
    ack?: (response: AckResponse<{ skipped: boolean }>) => void,
  ) => void;
  'chat:send': (
    payload: ChatSendInput,
    ack?: (response: AckResponse<ChatMessageDto>) => void,
  ) => void;
  'chat:typing': (payload: ChatTypingInput) => void;
  'session:leave': (
    payload: SessionLeaveInput,
    ack?: (response: AckResponse<{ left: boolean }>) => void,
  ) => void;
  'webrtc:offer': (payload: WebRtcOfferInput) => void;
  'webrtc:answer': (payload: WebRtcAnswerInput) => void;
  'webrtc:ice-candidate': (payload: WebRtcIceCandidateInput) => void;
  'safety:report': (
    payload: SafetyReportInput,
    ack?: (response: AckResponse<SafetyReportReceivedPayload>) => void,
  ) => void;
  'safety:block': (
    payload: SafetyBlockInput,
    ack?: (response: AckResponse<SafetyBlockConfirmedPayload>) => void,
  ) => void;
}

export interface ServerToClientEvents {
  'match:queued': (payload: MatchQueuedPayload) => void;
  'match:found': (payload: MatchFoundPayload) => void;
  'match:cancelled': (payload: MatchCancelledPayload) => void;
  'match:ended': (payload: MatchEndedPayload) => void;
  'chat:message': (payload: ChatMessageDto) => void;
  'chat:typing': (payload: ChatTypingPayload) => void;
  'session:updated': (payload: SessionUpdatedPayload) => void;
  'webrtc:offer': (payload: WebRtcOfferInput) => void;
  'webrtc:answer': (payload: WebRtcAnswerInput) => void;
  'webrtc:ice-candidate': (payload: WebRtcIceCandidateInput) => void;
  'safety:report:received': (payload: SafetyReportReceivedPayload) => void;
  'safety:block:confirmed': (payload: SafetyBlockConfirmedPayload) => void;
  'server:error': (payload: ServerErrorPayload) => void;
}
