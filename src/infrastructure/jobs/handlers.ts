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
  bookingUrl?: string;
  logger: ILogger;
  exportInquiries?: (email: string) => Promise<unknown[]>;
}

export function registerNotificationHandlers(queue: IJobQueue, deps: NotificationDeps): void {
  const bookingUrl = deps.bookingUrl || 'https://calendly.com/brandmania-consultation/30min';

  for (const name of ['SEND_INQUIRY_NOTIFICATION', 'SEND_INQUIRY_CONFIRMATION']) {
    queue.registerHandler<{ inquiryId: string }>(name, async job => {
      const signal = AbortSignal.timeout(10000);
      const inquiry = await deps.repository.findById(job.data.inquiryId);
      if (!inquiry) return;
      const owner = name === 'SEND_INQUIRY_NOTIFICATION';
      const responseHours = inquiry.companyTier.isHighTicket() ? 12 : 24;
      const bodyText = owner ? [
        'A new Strategic Qualification Inquiry has been received.', `Reference Dossier ID: ${inquiry.id}`,
        `Executive: ${inquiry.clientName}`, `Company: ${inquiry.companyName}`, `Email: ${inquiry.email.value}`,
        `Revenue tier: ${inquiry.companyTier.value}`, `Advisory budget: ${inquiry.budgetRange.value}`,
        `Disciplines: ${inquiry.services.map(s => s.code).join(', ')}`, `Message:\n${inquiry.message}`, `Received: ${inquiry.createdAt.toISOString()}`,
      ].join('\n\n') : [
        `Dear ${inquiry.clientName},`,
        `Thank you for contacting BRANDMANIA. Your Strategic Qualification Inquiry for ${inquiry.companyName} has been received and logged under our mutual NDA confidentiality protocol.`,
        `Reference Dossier ID: ${inquiry.id}`,
        `Expected Executive Response: Within ${responseHours} hours.`,
        `If you prefer to reserve your private 30-minute executive briefing directly, you may schedule immediately here:\n${bookingUrl}`,
        'You may also reply directly to this email if you wish to share additional context ahead of our review.',
        'BRANDMANIA\nStrategic Brand & Commercial Advisory',
      ].join('\n\n');
      const result = await deps.emailSender.send({
        to: owner ? deps.ownerEmail : inquiry.email.value,
        replyTo: owner ? inquiry.email.value : deps.ownerEmail,
        subject: owner ? `New Strategic Qualification Inquiry — ${inquiry.id}` : `We received your inquiry — ${inquiry.id}`,
        bodyText,
        category: owner ? 'transactional' : 'commercial',
        idempotencyKey: `${owner ? 'owner' : 'confirmation'}_${inquiry.id}`,
        signal,
      });
      if (!result.success) throw new Error('Inquiry email dispatch failed');
      deps.logger.info('Inquiry email dispatch completed', { inquiryId: inquiry.id, jobName: name, messageId: result.messageId });
    });
  }

  queue.registerHandler<{ email: string; requestType: PrivacyRequestType; token: string }>('SEND_PRIVACY_VERIFICATION', async job => {
    const signal = AbortSignal.timeout(10000);
    const { email, requestType, token } = job.data;
    const url = `${deps.appUrl}/privacy/verify?${new URLSearchParams({ email, type: requestType, token })}`;
    const result = await deps.emailSender.send({ to: email, subject: 'Confirm your BRANDMANIA privacy request',
      bodyText: `We received a privacy request for this email address.\nRequest type: ${requestType.replace(/_/g, ' ').toLowerCase()}\n\nOpen this link within 24 hours, then select Confirm request:\n${url}\n\nIf you did not make this request, ignore this email. No data has changed.`,
      category: 'transactional', idempotencyKey: job.idempotencyKey, signal });
    if (!result.success) throw new Error('Privacy verification dispatch failed');
  });

  queue.registerHandler<{ email: string }>('SEND_DATA_EXPORT', async job => {
    const signal = AbortSignal.timeout(10000);
    if (!deps.exportInquiries) throw new Error('Inquiry export is not configured');
    const [inquiries, bookings] = await Promise.all([deps.exportInquiries(job.data.email), deps.bookings.findByEmail(job.data.email)]);
    const result = await deps.emailSender.send({ to: job.data.email, subject: 'Your BRANDMANIA data export',
      bodyText: JSON.stringify({ inquiries, bookings }, null, 2), category: 'transactional', idempotencyKey: job.idempotencyKey, signal });
    if (!result.success) throw new Error('Privacy export dispatch failed');
  });

  queue.registerHandler<{ eventId: string }>('SEND_BOOKING_NOTIFICATION', async job => {
    const signal = AbortSignal.timeout(10000);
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
