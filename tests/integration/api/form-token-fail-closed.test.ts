import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/v1/inquiries/route';
import { container } from '@/infrastructure/container';
import { generateFormToken } from '@/infrastructure/security/form-token';
import { Email } from '@/domain/value-objects/email.vo';
import { InMemoryInquiryRepository } from '@/infrastructure/persistence/in-memory-inquiry.repository';

const payload = {
  clientName: 'Julian Sterling', companyName: 'Sterling Private Wealth', email: 'julian@sterling.com',
  companyTier: 'GLOBAL_ENTERPRISE', budgetRange: 'TIER_250K_500K', services: ['BRAND_DIRECTION'],
  message: 'Comprehensive margin recovery and perception diagnostic.', consentAccepted: true,
};

function request(token: string, key: string) {
  return new NextRequest('https://brandmania.co/api/v1/inquiries', {
    method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': key, 'x-form-token': token },
    body: JSON.stringify(payload),
  });
}

describe('Strategic Qualification Inquiry form token verification', () => {
  beforeEach(() => {
    if (!(container.inquiryRepository instanceof InMemoryInquiryRepository)) throw new Error('Tests require memory persistence');
    container.inquiryRepository.clear();
    container.rateLimiter.clearAll();
  });

  it.each(['1700000000000.deadbeefdeadbeefdeadbeefdeadbeef', 'not-a-token'])('rejects invalid token %s before persistence and releases the key', async (token) => {
    const key = `invalid-${token}`;
    const response = await POST(request(token, key));
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('INVALID_FORM_TOKEN');
    expect(await container.inquiryRepository.findByEmail(new Email(payload.email))).toHaveLength(0);
    const retry = await POST(request(await generateFormToken(Date.now() - 3000), key));
    expect(retry.status).toBe(201);
  });

  it('retains the time lock and releases the key after early submission', async () => {
    const early = await POST(request(await generateFormToken(), 'early-token'));
    expect(early.status).toBe(400);
    expect((await early.json()).error.code).toBe('TIME_LOCK_VIOLATION');
    expect((await POST(request(await generateFormToken(Date.now() - 3000), 'early-token'))).status).toBe(201);
  });
});
