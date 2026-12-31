import { z } from 'zod';
import {
  CHAT_MODES,
  REPORT_REASONS,
  REPORT_STATUSES,
  USER_STATUSES,
} from '../types/session';
import {
  MAX_MESSAGE_LENGTH,
  MAX_REPORT_DESCRIPTION_LENGTH,
} from '../constants/limits';

export const ageEligibilitySchema = z.object({
  confirmAdult: z.literal(true, {
    errorMap: () => ({
      message: 'You must confirm that you are 18 years of age or older.',
    }),
  }),
  acceptTerms: z.literal(true, {
    errorMap: () => ({
      message: 'You must agree to the Terms of Service and Community Guidelines.',
    }),
  }),
});

export type AgeEligibilityInput = z.infer<typeof ageEligibilitySchema>;

export const matchJoinSchema = z.object({
  mode: z.enum(CHAT_MODES),
  language: z.string().trim().min(2).max(10).optional(),
});

export type MatchJoinInput = z.infer<typeof matchJoinSchema>;

export const matchCancelSchema = z.object({
  requestId: z.string().min(1).max(128).optional(),
});

export type MatchCancelInput = z.infer<typeof matchCancelSchema>;

export const matchNextSchema = z.object({
  sessionId: z.string().min(1).max(128),
});

export type MatchNextInput = z.infer<typeof matchNextSchema>;

export const chatSendSchema = z.object({
  sessionId: z.string().min(1).max(128),
  clientMessageId: z.string().min(1).max(128),
  text: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(
      MAX_MESSAGE_LENGTH,
      `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters`,
    ),
});

export type ChatSendInput = z.infer<typeof chatSendSchema>;

export const chatTypingSchema = z.object({
  sessionId: z.string().min(1).max(128),
  isTyping: z.boolean(),
});

export type ChatTypingInput = z.infer<typeof chatTypingSchema>;

export const sessionLeaveSchema = z.object({
  sessionId: z.string().min(1).max(128),
});

export type SessionLeaveInput = z.infer<typeof sessionLeaveSchema>;

export const webrtcOfferSchema = z.object({
  sessionId: z.string().min(1).max(128),
  sdp: z.object({
    type: z.literal('offer'),
    sdp: z.string().min(1),
  }),
});

export type WebRtcOfferInput = z.infer<typeof webrtcOfferSchema>;

export const webrtcAnswerSchema = z.object({
  sessionId: z.string().min(1).max(128),
  sdp: z.object({
    type: z.literal('answer'),
    sdp: z.string().min(1),
  }),
});

export type WebRtcAnswerInput = z.infer<typeof webrtcAnswerSchema>;

export const webrtcIceCandidateSchema = z.object({
  sessionId: z.string().min(1).max(128),
  candidate: z.object({
    candidate: z.string(),
    sdpMid: z.string().nullable().optional(),
    sdpMLineIndex: z.number().nullable().optional(),
    usernameFragment: z.string().nullable().optional(),
  }),
});

export type WebRtcIceCandidateInput = z.infer<typeof webrtcIceCandidateSchema>;

export const safetyReportSchema = z.object({
  sessionId: z.string().min(1).max(128),
  reason: z.enum(REPORT_REASONS),
  description: z
    .string()
    .trim()
    .max(
      MAX_REPORT_DESCRIPTION_LENGTH,
      `Description cannot exceed ${MAX_REPORT_DESCRIPTION_LENGTH} characters`,
    )
    .optional(),
});

export type SafetyReportInput = z.infer<typeof safetyReportSchema>;

export const safetyBlockSchema = z.object({
  sessionId: z.string().min(1).max(128),
  targetUserId: z.string().min(1).max(128).optional(),
});

export type SafetyBlockInput = z.infer<typeof safetyBlockSchema>;

export const adminUpdateReportSchema = z.object({
  status: z.enum(REPORT_STATUSES),
  moderatorNotes: z.string().trim().max(1000).optional(),
});

export type AdminUpdateReportInput = z.infer<typeof adminUpdateReportSchema>;

export const adminUserModerationSchema = z.object({
  status: z.enum(USER_STATUSES),
  reason: z.string().trim().min(3).max(500),
});

export type AdminUserModerationInput = z.infer<typeof adminUserModerationSchema>;
