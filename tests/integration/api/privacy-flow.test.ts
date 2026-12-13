import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/v1/privacy/deletion-request/route';
import { container } from '@/infrastructure/container';
import { InMemoryInquiryRepository } from '@/infrastructure/persistence/in-memory-inquiry.repository';
import { generatePrivacyToken } from '@/infrastructure/privacy/privacy-token';
import { generateUnsubscribeToken, setSuppressionStore, suppressEmail } from '@/infrastructure/email/email-templates';
import { createInMemorySuppressionStore } from '@/infrastructure/email/suppression-store';
import { inquiry, booking } from '../../fixtures/l3';
import type { EmailMessage } from '@/application/ports/email.port';

const email = 'person@example.com';
const sent: EmailMessage[] = [];
function post(body: unknown) { return POST(new NextRequest('https://brandmania.co/api/v1/privacy/deletion-request', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })); }
beforeEach(async () => {
  if (!(container.inquiryRepository instanceof InMemoryInquiryRepository)) throw new Error('Tests require isolated memory repository');
  container.inquiryRepository.clear(); container.rateLimiter.clearAll(); container.jobQueue.clear();
  await container.bookingStore.eraseByEmail(email);
  setSuppressionStore(createInMemorySuppressionStore());
  sent.length = 0;
  vi.spyOn(container.emailSender, 'send').mockImplementation(async message => { sent.push(message); return { success: true, messageId: 'test' }; });
  await container.inquiryRepository.save(inquiry());
});
afterEach(() => vi.restoreAllMocks());

describe('verified privacy execution', () => {
  it('unverified requests only send transactional verification; keys allow different actions and resends', async () => {
    for (const requestType of ['EXPORT_DATA', 'DELETE_ALL_DATA', 'DELETE_ALL_DATA']) {
      const response = await post({ email, requestType });
      const json = await response.json();
      expect(json.success).toBe(true);
      expect(json.deletionReceiptId).toBeUndefined();
      expect(json.message).toMatch(/email|inbox/i);
    }
    await container.jobQueue.drain();
    expect(await container.inquiryRepository.count()).toBe(1);
    expect(sent).toHaveLength(3);
    expect(sent.every(m => m.category === 'transactional' && m.bodyText.includes('/privacy/verify?') && m.bodyText.includes('24 hours'))).toBe(true);
    expect(new Set(sent.map(m => m.idempotencyKey)).size).toBe(3);
    const link = new URL(sent[1].bodyText.match(/https?:\/\/[^\s]+/)![0]);
    const result = await post({ email, requestType: link.searchParams.get('type'), token: link.searchParams.get('token') });
    expect((await result.json()).recordsPurged).toBe(1);
  });
  it.each(['forged', 'expired', 'wrong-action', 'unsubscribe'])('rejects %s tokens without mutation or receipt', async kind => {
    const token = kind === 'expired' ? generatePrivacyToken(email, 'DELETE_ALL_DATA', Date.now() - 86400001) : kind === 'wrong-action' ? generatePrivacyToken(email, 'EXPORT_DATA') : kind === 'unsubscribe' ? generateUnsubscribeToken(email) : 'forged';
    const result = await (await post({ email, requestType: 'DELETE_ALL_DATA', token })).json();
    expect(result.deletionReceiptId).toBeUndefined();
    expect(await container.inquiryRepository.count()).toBe(1);
    expect(sent).toHaveLength(0);
  });
  it('deletes inquiries and erases booking PII while deduplication survives provider retries', async () => {
    const currentBooking = { ...booking, event_id: 'b'.repeat(64) };
    await container.bookingStore.record(currentBooking);
    const response = await post({ email, requestType: 'DELETE_ALL_DATA', token: generatePrivacyToken(email, 'DELETE_ALL_DATA') });
    const json = await response.json();
    expect(json.deletionReceiptId).toMatch(/^del_/);
    expect(json.recordsPurged).toBe(2);
    expect(await container.inquiryRepository.count()).toBe(0);
    expect(await container.bookingStore.findByEmail(email)).toHaveLength(0);
    expect(await container.bookingStore.record(currentBooking)).toBe(false);
    expect(JSON.stringify(await container.bookingStore.find(currentBooking.event_id))).not.toContain(email);
  });
  it('does not count an inquiry concurrently deleted elsewhere', async () => {
    vi.spyOn(container.inquiryRepository, 'delete').mockResolvedValue(false);
    const json = await (await post({ email, requestType: 'DELETE_ALL_DATA', token: generatePrivacyToken(email, 'DELETE_ALL_DATA') })).json();
    expect(json.recordsPurged).toBe(0);
  });
  it('returns generic failure without a receipt when deletion fails', async () => {
    vi.spyOn(container.inquiryRepository, 'delete').mockRejectedValue(new Error('private database failure'));
    const response = await post({ email, requestType: 'DELETE_ALL_DATA', token: generatePrivacyToken(email, 'DELETE_ALL_DATA') });
    const json = await response.json();
    expect(json.success).toBe(false);
    expect(json.deletionReceiptId).toBeUndefined();
    expect(JSON.stringify(json)).not.toContain('private database failure');
  });
  it('exports complete inquiry and booking records even after commercial opt-out', async () => {
    await suppressEmail(email);
    await container.bookingStore.record({ ...booking, event_id: 'c'.repeat(64) });
    const response = await post({ email, requestType: 'EXPORT_DATA', token: generatePrivacyToken(email, 'EXPORT_DATA') });
    expect((await response.json()).deletionReceiptId).toMatch(/^del_/);
    await container.jobQueue.drain();
    expect(sent).toHaveLength(1);
    expect(sent[0].category).toBe('transactional');
    const data = JSON.parse(sent[0].bodyText);
    expect(data.inquiries[0]).toMatchObject({ id: 'inq_contract', clientName: 'Example Executive', companyName: 'Example Enterprise', email, companyTier: 'MID_MARKET', budgetRange: 'TIER_100K_250K', services: ['BRAND_DIRECTION'], message: 'A complete inquiry message.', status: 'CONTACTED', createdAt: '2020-01-01T00:00:00.000Z', updatedAt: '2021-01-01T00:00:00.000Z' });
    expect(data.bookings[0]).toMatchObject({ invitee_email: email, payload: booking.payload, notification_status: 'PENDING' });
    expect(sent[0].bodyText).not.toContain('encrypted');
  });
});
