import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/v1/webhooks/calendly/route';
import { container } from '@/infrastructure/container';
import { InMemoryJobQueue } from '@/infrastructure/jobs/memory-job-queue';
import { registerNotificationHandlers, replayPendingBookings } from '@/infrastructure/jobs/handlers';
import type { EmailMessage } from '@/application/ports/email.port';

const secret = 'calendly-signature-test-0123456789ABCDEFG';
let counter = 0;
const fixture = () => ({ event: 'invitee.created', created_at: '2026-12-07T00:00:00Z', created_by: 'https://api.calendly.com/users/host', payload: { uri: `https://api.calendly.com/scheduled_events/event/invitees/invitee-${counter++}`, email: 'person@example.com', name: 'José Example', status: 'active', scheduled_event: { uri: 'https://api.calendly.com/scheduled_events/event', start_time: '2026-12-10T15:00:00Z' } } });
function signed(raw: string, offset = 0, header?: string, original = raw) {
  const t = Math.floor(Date.now() / 1000) + offset;
  const v1 = crypto.createHmac('sha256', secret).update(`${t}.${original}`).digest('hex');
  return new NextRequest('https://brandmania.co/api/v1/webhooks/calendly', { method: 'POST', headers: { 'Calendly-Webhook-Signature': header ?? `t=${t},v1=${v1}`, 'Content-Type': 'application/json' }, body: raw });
}
beforeEach(() => { vi.stubEnv('CALENDLY_WEBHOOK_SECRET', secret); container.jobQueue.clear(); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
describe('signed Calendly ingestion and recovery', () => {
  it('accepts official payload without top-level id and persists before owner dispatch', async () => {
    const event = fixture();
    const sent: EmailMessage[] = [];
    vi.spyOn(container.emailSender, 'send').mockImplementation(async message => {
      expect(await container.bookingStore.find(message.idempotencyKey!.slice(8))).not.toBeNull();
      sent.push(message); return { success: true, messageId: 'sent' };
    });
    const response = await POST(signed(JSON.stringify(event)));
    const json = await response.json();
    expect(response.status).toBe(200);
    const canonical = crypto.createHash('sha256').update(`${event.event}:${event.payload.uri}`).digest('hex');
    expect(json.eventId).toBe(canonical);
    await container.jobQueue.drain();
    expect(sent).toHaveLength(1);
    expect(sent[0].bodyText).toContain('José Example');
    expect((await container.bookingStore.find(canonical))?.notification_status).toBe('NOTIFIED');
    const duplicate = await POST(signed(JSON.stringify(event)));
    expect((await duplicate.json()).deduplicated).toBe(true);
    await container.jobQueue.drain();
    expect(sent).toHaveLength(1);
  });
  it('rejects a tampered raw payload using the original signature', async () => {
    const original = JSON.stringify(fixture());
    const tampered = original.replace('person@example.com', 'evil@attacker.com');
    expect((await POST(signed(tampered, 0, undefined, original))).status).toBe(401);
  });
  it.each([-301, 301])('rejects stale/future timestamps (%i)', async offset => { expect((await POST(signed(JSON.stringify(fixture()), offset))).status).toBe(401); });
  it.each(['sha256=' + 'a'.repeat(64), 'a'.repeat(64), 't=123oops,v1=' + 'a'.repeat(64), 't=123,v1=zz', 't=1,t=2,v1=' + 'a'.repeat(64)])('rejects malformed or untimestamped signatures %s', async header => { expect((await POST(signed(JSON.stringify(fixture()), 0, header))).status).toBe(401); });
  it('returns 400 for authentic malformed JSON and 413 for oversized streaming bodies', async () => {
    expect((await POST(signed('{broken'))).status).toBe(400);
    expect((await POST(signed('x'.repeat(65537)))).status).toBe(413);
  });
  it('fails closed when secret is missing', async () => {
    vi.stubEnv('CALENDLY_WEBHOOK_SECRET', '');
    expect((await POST(signed(JSON.stringify(fixture())))).status).toBe(500);
  });
  it('returns retryable failure on persistence failure', async () => {
    vi.spyOn(container.bookingStore, 'record').mockRejectedValue(new Error('private DB error'));
    const response = await POST(signed(JSON.stringify(fixture())));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('private DB error');
  });
  it('recovers after insert followed by enqueue failure on a provider retry', async () => {
    const event = fixture();
    vi.spyOn(container.emailSender, 'send').mockResolvedValue({ success: true, messageId: 'sent' });
    const enqueue = vi.spyOn(container.jobQueue, 'enqueue').mockRejectedValueOnce(new Error('queue failed'));
    expect((await POST(signed(JSON.stringify(event)))).status).toBe(503);
    expect((await POST(signed(JSON.stringify(event)))).status).toBe(200);
    await container.jobQueue.drain();
    expect(enqueue).toHaveBeenCalledTimes(2);
    expect(container.emailSender.send).toHaveBeenCalledTimes(1);
  });
  it('replays durable pending rows after a restart between insert/enqueue and notification completion', async () => {
    const event = fixture();
    const oldEnqueue = vi.spyOn(container.jobQueue, 'enqueue').mockResolvedValue('old-process-job');
    const response = await POST(signed(JSON.stringify(event)));
    const { eventId } = await response.json();
    expect(oldEnqueue).toHaveBeenCalled();
    oldEnqueue.mockRestore();
    const sent: EmailMessage[] = [];
    const restarted = new InMemoryJobQueue();
    registerNotificationHandlers(restarted, { repository: container.inquiryRepository, bookings: container.bookingStore,
      emailSender: { async send(message) { sent.push(message); return { success: true, messageId: 'sent' }; } },
      ownerEmail: 'owner@brandmania.co', appUrl: 'https://brandmania.co', logger: container.logger });
    await replayPendingBookings(restarted, container.bookingStore); await restarted.drain();
    expect(sent.some(message => message.idempotencyKey === `booking_${eventId}`)).toBe(true);
    expect((await container.bookingStore.find(eventId))?.notification_status).toBe('NOTIFIED');
    sent.length = 0;
    await replayPendingBookings(new InMemoryJobQueue(), container.bookingStore);
    expect(sent).toHaveLength(0);
  });
  it('racing deliveries create one durable row and one owner notification', async () => {
    const event = JSON.stringify(fixture());
    const send = vi.spyOn(container.emailSender, 'send').mockResolvedValue({ success: true, messageId: 'sent' });
    const results = await Promise.all([POST(signed(event)), POST(signed(event))]);
    expect(results.map(r => r.status)).toEqual([200, 200]);
    await container.jobQueue.drain();
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('retries a failed durable completion update with the same provider idempotency key', async () => {
    const sent: EmailMessage[] = [];
    vi.spyOn(container.emailSender, 'send').mockImplementation(async message => { sent.push(message); return { success: true, messageId: 'sent' }; });
    vi.spyOn(container.bookingStore, 'markNotified').mockRejectedValueOnce(new Error('database unavailable'));
    const response = await POST(signed(JSON.stringify(fixture())));
    const { eventId } = await response.json();
    await container.jobQueue.drain();
    expect(sent).toHaveLength(2);
    expect(sent.map(message => message.idempotencyKey)).toEqual([`booking_${eventId}`, `booking_${eventId}`]);
    expect((await container.bookingStore.find(eventId))?.notification_status).toBe('NOTIFIED');
  });
  it('does not merge created and canceled events for the same canonical invitee', async () => {
    vi.spyOn(container.emailSender, 'send').mockResolvedValue({ success: true, messageId: 'sent' });
    const created = fixture();
    const canceled = { ...created, event: 'invitee.canceled' };
    const a = await (await POST(signed(JSON.stringify(created)))).json();
    const b = await (await POST(signed(JSON.stringify(canceled)))).json();
    await container.jobQueue.drain();
    expect(a.eventId).not.toBe(b.eventId);
    expect(await container.bookingStore.find(a.eventId)).not.toBeNull();
    expect(await container.bookingStore.find(b.eventId)).not.toBeNull();
    expect(container.emailSender.send).toHaveBeenCalledTimes(2);
  });
});
