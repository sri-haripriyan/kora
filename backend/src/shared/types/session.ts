export const CHAT_MODES = ['TEXT', 'VIDEO'] as const;
export type ChatMode = (typeof CHAT_MODES)[number];

export const MATCH_SESSION_STATES = [
  'IDLE',
  'QUEUED',
  'MATCHED',
  'CONNECTING',
  'ACTIVE',
  'ENDED',
] as const;
export type MatchSessionState = (typeof MATCH_SESSION_STATES)[number];

export type UiSessionState =
  | 'idle'
  | 'requesting_permissions'
  | 'searching'
  | 'waiting'
  | 'match_found'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'stranger_disconnected'
  | 'ended'
  | 'service_recovering'
  | 'error';

export const USER_ROLES = ['GUEST', 'USER', 'MODERATOR', 'ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ['ACTIVE', 'SUSPENDED', 'BANNED'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const SESSION_END_REASONS = [
  'USER_LEFT',
  'PARTNER_LEFT',
  'SKIPPED',
  'DISCONNECTED',
  'REPORTED',
  'BLOCKED',
  'TIMEOUT',
  'SYSTEM',
] as const;
export type SessionEndReason = (typeof SESSION_END_REASONS)[number];

export const REPORT_REASONS = [
  'HARASSMENT',
  'NUDITY_OR_SEXUAL',
  'SPAM_OR_SCAM',
  'THREATS_OR_VIOLENCE',
  'SUSPECTED_UNDERAGE',
  'OTHER',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  HARASSMENT: 'Harassment or bullying',
  NUDITY_OR_SEXUAL: 'Nudity or sexually inappropriate behavior',
  SPAM_OR_SCAM: 'Spam, bots, or scams',
  THREATS_OR_VIOLENCE: 'Threats or violence',
  SUSPECTED_UNDERAGE: 'Suspected underage user (under 18)',
  OTHER: 'Other violation of guidelines',
};

export const REPORT_STATUSES = [
  'PENDING',
  'UNDER_REVIEW',
  'RESOLVED',
  'DISMISSED',
] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export interface SessionUserDto {
  id: string;
  displayName: string;
  ageEligible: boolean;
  role: UserRole;
  status: UserStatus;
}

export interface ChatMessageDto {
  id: string;
  clientMessageId: string;
  sessionId: string;
  senderId: string;
  senderLabel: 'You' | 'Stranger';
  text: string;
  timestamp: string;
}

export interface MatchFoundPayload {
  sessionId: string;
  mode: ChatMode;
  partnerId: string;
  partnerLabel: string;
  state: MatchSessionState;
  startedAt: string;
  isInitiator: boolean;
}

export interface CommunityStatsDto {
  onlineUsers: number;
  searchingText: number;
  searchingVideo: number;
  activeSessions: number;
  updatedAt: string;
}

export type ErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'AGE_INELIGIBLE'
  | 'USER_BANNED'
  | 'VALIDATION_ERROR'
  | 'RATE_LIMITED'
  | 'ALREADY_QUEUED'
  | 'ALREADY_IN_SESSION'
  | 'SESSION_NOT_FOUND'
  | 'INVALID_STATE_TRANSITION'
  | 'REDIS_UNAVAILABLE'
  | 'INTERNAL_ERROR';

export interface ServerErrorPayload {
  code: ErrorCode;
  message: string;
  retryAfterSeconds?: number;
}
