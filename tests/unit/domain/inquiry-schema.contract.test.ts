import { describe, it, expect } from 'vitest';
import { submitInquirySchema } from '@/domain/validation/inquiry.schema';

const base = {
  clientName: 'Julian Sterling',
  companyName: 'Sterling Private Wealth',
  email: ' JULIAN@STERLING.COM ',
  companyTier: 'GLOBAL_ENTERPRISE',
  budgetRange: 'TIER_250K_500K',
  services: ['BRAND_DIRECTION'],
  message: 'Comprehensive margin recovery and perception diagnostic.',
  consentAccepted: true,
};

describe('Strategic Qualification Inquiry validation contract', () => {
  it('retains tier and budget validation messages', () => {
    const result = submitInquirySchema.safeParse({ ...base, companyTier: 'NOPE', budgetRange: 'NOPE' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.message)).toEqual([
        'Please select a valid annual commercial revenue tier',
        'Please select a valid advisory budget allocation',
      ]);
    }
  });

  it('retains email and consent validation messages', () => {
    const result = submitInquirySchema.safeParse({ ...base, email: 'not-an-email', consentAccepted: false });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.message)).toEqual([
        'Please provide a valid corporate email address',
        'You must confirm corporate authorization (18+) and accept the Privacy Policy and Terms of Engagement.',
      ]);
    }
  });

  it('normalizes email and strips unverified browser keys', () => {
    const result = submitInquirySchema.parse({ ...base, price: 999, discount: 10, priorityScore: 100 });
    expect(result.email).toBe('julian@sterling.com');
    expect(result).not.toHaveProperty('price');
    expect(result).not.toHaveProperty('discount');
    expect(result).not.toHaveProperty('priorityScore');
  });
});
