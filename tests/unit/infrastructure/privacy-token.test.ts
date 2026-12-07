import { describe, it, expect } from 'vitest';
import { generatePrivacyToken, verifyPrivacyToken } from '@/infrastructure/privacy/privacy-token';
import { generateUnsubscribeToken } from '@/infrastructure/email/email-templates';

describe('scoped 24-hour privacy verification', () => {
  const now = 1800000000000;
  it('binds normalized email and action and expires after exactly 24 hours', () => {
    const token = generatePrivacyToken(' Person@Example.com ', 'DELETE_ALL_DATA', now);
    expect(verifyPrivacyToken('person@example.com', 'DELETE_ALL_DATA', token, now)).toBe(true);
    expect(verifyPrivacyToken('person@example.com', 'DELETE_ALL_DATA', token, now + 86400000 - 1)).toBe(true);
    expect(verifyPrivacyToken('person@example.com', 'DELETE_ALL_DATA', token, now + 86400000)).toBe(false);
    expect(verifyPrivacyToken('other@example.com', 'DELETE_ALL_DATA', token, now)).toBe(false);
    expect(verifyPrivacyToken('person@example.com', 'EXPORT_DATA', token, now)).toBe(false);
    expect(verifyPrivacyToken('person@example.com', 'DELETE_ALL_DATA', token, now - 1)).toBe(false);
  });
  it('rejects unsubscribe scope, tampering and malformed/non-ASCII tokens', () => {
    const token = generatePrivacyToken('person@example.com', 'DELETE_ALL_DATA', now);
    for (const invalid of [generateUnsubscribeToken('person@example.com'), token + 'a', 'invalid', 'é'.repeat(64), token.split('.')[0] + '.' + 'é'.repeat(64)]) expect(verifyPrivacyToken('person@example.com', 'DELETE_ALL_DATA', invalid, now)).toBe(false);
  });
  it('issues a distinct identity for intentional resends', () => {
    expect(generatePrivacyToken('person@example.com', 'EXPORT_DATA', now)).not.toBe(generatePrivacyToken('person@example.com', 'EXPORT_DATA', now));
  });
});
