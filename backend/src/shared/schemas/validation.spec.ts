import { describe, expect, it } from 'vitest';
import {
  ageEligibilitySchema,
  chatSendSchema,
  matchJoinSchema,
  safetyReportSchema,
} from './validation';
import { MAX_MESSAGE_LENGTH } from '../constants/limits';

describe('Shared validation schemas', () => {
  it('validates age eligibility confirmation', () => {
    expect(
      ageEligibilitySchema.safeParse({ confirmAdult: true, acceptTerms: true })
        .success,
    ).toBe(true);
    expect(
      ageEligibilitySchema.safeParse({ confirmAdult: false, acceptTerms: true })
        .success,
    ).toBe(false);
  });

  it('validates matchJoinSchema modes', () => {
    expect(matchJoinSchema.safeParse({ mode: 'TEXT' }).success).toBe(true);
    expect(
      matchJoinSchema.safeParse({ mode: 'VIDEO', language: 'en' }).success,
    ).toBe(true);
    expect(matchJoinSchema.safeParse({ mode: 'AUDIO' }).success).toBe(false);
  });

  it('enforces chat message trimming and max length', () => {
    expect(
      chatSendSchema.safeParse({
        sessionId: 'sess_1',
        clientMessageId: 'msg_1',
        text: '   ',
      }).success,
    ).toBe(false);

    expect(
      chatSendSchema.safeParse({
        sessionId: 'sess_1',
        clientMessageId: 'msg_1',
        text: 'a'.repeat(MAX_MESSAGE_LENGTH + 1),
      }).success,
    ).toBe(false);

    const parsed = chatSendSchema.safeParse({
      sessionId: 'sess_1',
      clientMessageId: 'msg_1',
      text: '  Hello stranger!  ',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.text).toBe('Hello stranger!');
    }
  });

  it('validates safety report reasons', () => {
    expect(
      safetyReportSchema.safeParse({
        sessionId: 'sess_1',
        reason: 'HARASSMENT',
        description: 'Abusive messages',
      }).success,
    ).toBe(true);

    expect(
      safetyReportSchema.safeParse({
        sessionId: 'sess_1',
        reason: 'INVALID_REASON',
      }).success,
    ).toBe(false);
  });
});
