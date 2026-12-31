export const MAX_MESSAGE_LENGTH = 1000;
export const MAX_REPORT_DESCRIPTION_LENGTH = 1000;
export const REPORT_EVIDENCE_MAX_MESSAGES = 20;
export const REPORT_EVIDENCE_RETENTION_DAYS = 30;
export const QUEUE_ENTRY_TTL_SECONDS = 300;
export const RECENT_PARTNER_COOLDOWN_SECONDS = 120;

export function computeRecentPartnerCooldownSeconds(
  onlineUsers: number,
): number {
  if (onlineUsers <= 4) return 5;
  if (onlineUsers <= 15) return 30;
  if (onlineUsers <= 50) return 120;
  return 300;
}

export const VALID_STATE_TRANSITIONS: Record<string, readonly string[]> = {
  IDLE: ['QUEUED'],
  QUEUED: ['MATCHED', 'IDLE', 'ENDED'],
  MATCHED: ['CONNECTING', 'ACTIVE', 'ENDED'],
  CONNECTING: ['ACTIVE', 'ENDED'],
  ACTIVE: ['ENDED'],
  ENDED: ['IDLE', 'QUEUED'],
};

export const RATE_LIMITS = {
  GUEST_SESSION_CREATE: { limit: 10, windowSeconds: 3600 },
  MATCH_JOIN: { limit: 30, windowSeconds: 60 },
  MATCH_NEXT: { limit: 20, windowSeconds: 60 },
  CHAT_SEND: { limit: 25, windowSeconds: 10 },
  REPORT_SUBMIT: { limit: 5, windowSeconds: 300 },
  VIDEO_TOKEN: { limit: 15, windowSeconds: 60 },
} as const;
