import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { container } from '@/infrastructure/container';
import { verifyWebhookSignature } from '@/infrastructure/security/webhook-verifier';
import { readBoundedBytes, PayloadTooLargeError, payloadTooLargeResponse } from '@/infrastructure/http/request-guards';
import { extractRequestContext } from '@/infrastructure/http/request-context';
import { scheduleBackgroundTask } from '@/infrastructure/http/background-tasks';

export const dynamic = 'force-dynamic';

const schema = z.object({ event: z.enum(['invitee.created', 'invitee.canceled']), payload: z.object({
  uri: z.string().url().refine(value => {
    const url = new URL(value);
    return url.origin === 'https://api.calendly.com' && !url.username && !url.password && !url.search && !url.hash && /^\/scheduled_events\/[A-Za-z0-9-]+\/invitees\/[A-Za-z0-9-]+$/.test(url.pathname);
  }),
  email: z.string().trim().toLowerCase().email(), name: z.string().max(500).optional(),
  scheduled_event: z.object({ start_time: z.string().datetime({ offset: true }).optional() }).optional(),
}) });

export async function POST(req: NextRequest) {
  const secret = process.env.CALENDLY_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ success: false, message: 'Webhook signing is not configured.' }, { status: 500 });
  let bytes: Uint8Array;
  try { bytes = await readBoundedBytes(req); } catch (error) {
    if (error instanceof PayloadTooLargeError) return payloadTooLargeResponse(extractRequestContext(req).requestId);
    return NextResponse.json({ success: false }, { status: 400 });
  }
  const verified = verifyWebhookSignature({ payload: Buffer.from(bytes), signatureHeader: req.headers.get('Calendly-Webhook-Signature'), secret, toleranceSeconds: 300, requireTimestamp: true });
  if (!verified.isValid) return NextResponse.json({ success: false }, { status: 401 });
  let raw: unknown;
  try { raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); } catch { return NextResponse.json({ success: false }, { status: 400 }); }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ success: false }, { status: 400 });
  const { event, payload } = parsed.data;
  const eventId = crypto.createHash('sha256').update(`${event}:${payload.uri}`).digest('hex');
  try {
    const inserted = await container.bookingStore.record({ event_id: eventId, event_type: event, invitee_uri: payload.uri, invitee_email: payload.email,
      invitee_name: payload.name ?? null, scheduled_start: payload.scheduled_event?.start_time ?? null, payload: raw });
    const saved = await container.bookingStore.find(eventId);
    if (!saved) throw new Error('Booking persistence did not return a record');
    if (saved.notification_status === 'PENDING') {
      await container.jobQueue.enqueue('SEND_BOOKING_NOTIFICATION', { eventId }, `booking_${eventId}`);
      scheduleBackgroundTask(() => container.jobQueue.drain());
    }
    return NextResponse.json({ success: true, eventId, deduplicated: !inserted });
  } catch {
    container.logger.error('Calendly event persistence or notification enqueue failed', undefined, { eventId });
    return NextResponse.json({ success: false, message: 'Webhook processing is temporarily unavailable.' }, { status: 503 });
  }
}
