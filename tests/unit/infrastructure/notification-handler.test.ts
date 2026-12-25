import { describe, it, expect, vi } from 'vitest';
import { registerNotificationHandlers } from '@/infrastructure/jobs/handlers';
import { InMemoryJobQueue } from '@/infrastructure/jobs/memory-job-queue';
import { InMemoryInquiryRepository } from '@/infrastructure/persistence/in-memory-inquiry.repository';
import { SubmitInquiryUseCase } from '@/application/use-cases/submit-inquiry.use-case';
import { SystemClock } from '@/application/ports/clock.port';
import { StructuredLogger } from '@/infrastructure/logging/logger';
import { createInMemoryBookingStore } from '@/infrastructure/persistence/booking-store';
import type { EmailMessage } from '@/application/ports/email.port';

describe('submission producer to independent email dispatch', () => {
  it('enqueues both messages and retries confirmation without repeating owner mail', async () => {
    const sent: EmailMessage[] = [];
    let failures = 0;
    const repository = new InMemoryInquiryRepository();
    const queue = new InMemoryJobQueue({ initialDelayMs: 1 });
    const logger = new StructuredLogger('error');
    registerNotificationHandlers(queue, { repository, bookings: createInMemoryBookingStore(), emailSender: { async send(message) {
      sent.push(message);
      if (message.to === 'person@example.com' && failures++ === 0) throw new Error('provider unavailable');
      return { success: true, messageId: 'sent' };
    } }, ownerEmail: 'owner@brandmania.co', appUrl: 'https://brandmania.co', logger });
    const output = await new SubmitInquiryUseCase(repository, logger, queue, new SystemClock()).execute({ clientName: 'Example Executive', companyName: 'Example Enterprise', email: 'person@example.com', companyTier: 'MID_MARKET', budgetRange: 'TIER_100K_250K', services: ['BRAND_DIRECTION'], message: 'A complete inquiry message.' });
    await queue.drain();
    expect(sent.filter(m => m.to === 'owner@brandmania.co')).toHaveLength(1);
    const confirmations = sent.filter(m => m.to === 'person@example.com');
    expect(confirmations).toHaveLength(2);
    expect(confirmations[0].idempotencyKey).toBe(confirmations[1].idempotencyKey);
    expect(confirmations[0].idempotencyKey).not.toBe(sent[0].idempotencyKey);
    expect(confirmations[0].bodyText).toContain(output.inquiryId);
    expect(confirmations[0].bodyText).toContain('Example Enterprise');
    expect(confirmations[0].bodyText).toContain('https://calendly.com/brandmania-consultation/30min');
    expect(confirmations[0].replyTo).toBe('owner@brandmania.co');
    expect(sent.find(m => m.to === 'owner@brandmania.co')?.replyTo).toBe('person@example.com');
    expect(confirmations[0].category).toBe('commercial');
    expect(queue.getDeadLetterJobs()).toHaveLength(0);
  });
  it('dead-letters repeated provider failure while preserving the inquiry', async () => {
    const repository = new InMemoryInquiryRepository();
    const queue = new InMemoryJobQueue({ initialDelayMs: 1, maxAttempts: 2 });
    const logger = new StructuredLogger('error');
    const send = vi.fn().mockRejectedValue(new Error('provider unavailable'));
    registerNotificationHandlers(queue, { repository, bookings: createInMemoryBookingStore(), emailSender: { send }, ownerEmail: 'owner@brandmania.co', appUrl: 'https://brandmania.co', logger });
    await new SubmitInquiryUseCase(repository, logger, queue, new SystemClock()).execute({ clientName: 'Example Executive', companyName: 'Example Enterprise', email: 'person@example.com', companyTier: 'MID_MARKET', budgetRange: 'TIER_100K_250K', services: ['BRAND_DIRECTION'], message: 'A complete inquiry message.' });
    await queue.drain();
    expect(queue.getDeadLetterJobs().map(job => job.name).sort()).toEqual(['SEND_INQUIRY_CONFIRMATION', 'SEND_INQUIRY_NOTIFICATION']);
    expect(await repository.count()).toBe(1);
    expect(send).toHaveBeenCalledTimes(4);
  });
});
