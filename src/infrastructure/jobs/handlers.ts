import type { IJobQueue } from '../../application/ports/job-queue.port';
import type { IEmailSender } from '../../application/ports/email.port';
import type { ILogger } from '../../application/ports/logger.port';
import type { BookingStore } from '../../application/ports/booking-store.port';
import type { IInquiryRepository } from '../../domain/repositories/inquiry.repository.interface';
import type { PrivacyRequestType } from '../privacy/privacy-token';

export interface NotificationDeps {
  emailSender: IEmailSender;
  repository: IInquiryRepository;
  bookings: BookingStore;
  ownerEmail: string;
  appUrl: string;
  logger: ILogger;
  exportInquiries?: (email: string) => Promise<unknown[]>;
}

export function registerNotificationHandlers(queue: IJobQueue, deps: NotificationDeps): void {
  for (const name of ['SEND_INQUIRY_NOTIFICATION', 'SEND_INQUIRY_CONFIRMATION']) {
    queue.registerHandler<{ inquiryId: string }>(name, async job => {
      const signal = AbortSignal.timeout(4500);
      const inquiry = await deps.repository.findById(job.data.inquiryId);
      if (!inquiry) return;
      const owner = name === 'SEND_INQUIRY_NOTIFICATION';
      const bodyText = owner ? [
        'A new Strategic Qualification Inquiry has been received.', `Reference Dossier ID: ${inquiry.id}`,
        `Executive: ${inquiry.clientName}`, `Company: ${inquiry.companyName}`, `Email: ${inquiry.email.value}`,
        `Revenue tier: ${inquiry.companyTier.value}`, `Advisory budget: ${inquiry.budgetRange.value}`,
        `Disciplines: ${inquiry.services.map(s => s.code).join(', ')}`, `Message:\n${inquiry.message}`, `Received: ${inquiry.createdAt.toISOString()}`,
      ].join('\n\n') : `Dear ${inquiry.clientName},\n\nYour Strategic Qualification Inquiry has been received. Reference Dossier ID: ${inquiry.id}. Expect a response within ${inquiry.companyTier.isHighTicket() ? 12 : 24} hours.\n\nBRANDMANIA`;
      const result = await deps.emailSender.send({ to: owner ? deps.ownerEmail : inquiry.email.value, subject: owner ? `New Strategic Qualification Inquiry — ${inquiry.id}` : `We received your inquiry — ${inquiry.id}`, bodyText, category: owner ? 'transactional' : 'commercial', idempotencyKey: `${owner ? 'owner' : 'confirmation'}_${inquiry.id}`, signal });
      if (!result.success) throw new Error('Inquiry email dispatch failed');
      deps.logger.info('Inquiry email dispatch completed', { inquiryId: inquiry.id, messageId: result.messageId });
    });
  }

  queue.registerHandler<{ email: string; requestType: PrivacyRequestType; token: string }>('SEND_PRIVACY_VERIFICATION', async job => {
    const signal = AbortSignal.timeout(4500);
    const { email, requestType, token } = job.data;
    const url = `${deps.appUrl}/privacy/verify?${new URLSearchParams({ email, type: requestType, token })}`;
    const result = await deps.emailSender.send({ to: email, subject: 'Confirm your BRANDMANIA privacy request',
      bodyText: `We received a privacy request for this email address.\nRequest type: ${requestType.replace(/_/g, ' ').toLowerCase()}\n\nOpen this link within 24 hours, then select Confirm request:\n${url}\n\nIf you did not make this request, ignore this email. No data has changed.`,
      category: 'transactional', idempotencyKey: job.idempotencyKey, signal });
    if (!result.success) throw new Error('Privacy verification dispatch failed');
  });

  queue.registerHandler<{ email: string }>('SEND_DATA_EXPORT', async job => {
    const signal = AbortSignal.timeout(4500);
    if (!deps.exportInquiries) throw new Error('Inquiry export is not configured');
    const [inquiries, bookings] = await Promise.all([deps.exportInquiries(job.data.email), deps.bookings.findByEmail(job.data.email)]);
    const result = await deps.emailSender.send({ to: job.data.email, subject: 'Your BRANDMANIA data export',
      bodyText: JSON.stringify({ inquiries, bookings }, null, 2), category: 'transactional', idempotencyKey: job.idempotencyKey, signal });
    if (!result.success) throw new Error('Privacy export dispatch failed');
  });

  queue.registerHandler<{ eventId: string }>('SEND_BOOKING_NOTIFICATION', async job => {
    const signal = AbortSignal.timeout(4500);
    const booking = await deps.bookings.find(job.data.eventId);
    if (!booking || booking.notification_status !== 'PENDING') return;
    const result = await deps.emailSender.send({ to: deps.ownerEmail,
      subject: booking.event_type === 'invitee.canceled' ? 'Consultation canceled' : 'Consultation booked',
      bodyText: [`Event: ${booking.event_type}`, `Executive: ${booking.invitee_name ?? 'Not provided'}`, `Email: ${booking.invitee_email}`, `Scheduled: ${booking.scheduled_start ?? 'Not provided'}`].join('\n'),
      category: 'transactional', idempotencyKey: `booking_${booking.event_id}`, signal });
    if (!result.success) throw new Error('Booking notification dispatch failed');
    await deps.bookings.markNotified(booking.event_id);
    deps.logger.info('Booking notification completed', { eventId: booking.event_id });
  });
}

export async function replayPendingBookings(queue: IJobQueue, bookings: BookingStore): Promise<void> {
  for (const row of await bookings.pending()) await queue.enqueue('SEND_BOOKING_NOTIFICATION', { eventId: row.event_id }, `booking_${row.event_id}`);
}
