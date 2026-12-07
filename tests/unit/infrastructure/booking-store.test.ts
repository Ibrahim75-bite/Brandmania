import { describe, it, expect, vi, afterEach } from 'vitest';
import { createInMemoryBookingStore, createSupabaseBookingStore } from '@/infrastructure/persistence/booking-store';

import { booking } from '../../fixtures/l3';
afterEach(() => vi.unstubAllGlobals());
describe('durable booking adapter', () => {
  it('memory deduplicates and retains only an erased tombstone after privacy deletion', async () => {
    const store = createInMemoryBookingStore();
    expect(await store.record(booking)).toBe(true);
    expect(await store.record(booking)).toBe(false);
    expect(await store.pending()).toHaveLength(1);
    expect(await store.findByEmail('person@example.com')).toHaveLength(1);
    expect(await store.eraseByEmail('person@example.com')).toBe(1);
    expect(await store.eraseByEmail('person@example.com')).toBe(0);
    expect(await store.pending()).toHaveLength(0);
    expect(await store.record(booking)).toBe(false);
    const tombstone = await store.find(booking.event_id);
    expect(JSON.stringify(tombstone)).not.toMatch(/person@example|Example Executive|private body|calendly\.com/);
    expect(tombstone?.notification_status).toBe('ERASED');
  });
  it('uses unique insert semantics, paginates matches and counts the entire redaction', async () => {
    const rows = Array.from({ length: 5 }, (_, n) => ({ ...booking, event_id: String(n).padStart(64, '0'), notification_status: 'PENDING' }));
    const requests: { url: URL; init: RequestInit }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: string, init: RequestInit) => {
      const url = new URL(input); requests.push({ url, init });
      if (init.method === 'POST') return Response.json([], { status: 201 });
      if (init.method === 'PATCH') return new Response(null, { headers: { 'content-range': '*/5' } });
      const offset = Number(url.searchParams.get('offset') ?? 0);
      return Response.json(rows.slice(offset, offset + 2), { headers: { 'content-range': `${offset}-${Math.min(offset + 1, 4)}/5` } });
    }));
    const store = createSupabaseBookingStore('https://db.example', 'key');
    expect(await store.record(booking)).toBe(false);
    expect((requests[0].init.headers as Record<string, string>).Prefer).toContain('resolution=ignore-duplicates');
    expect(await store.findByEmail('Person@Example.com')).toHaveLength(5);
    expect(await store.pending()).toHaveLength(5);
    expect(await store.eraseByEmail('person@example.com')).toBe(5);
    const patch = JSON.parse(String(requests.at(-1)!.init.body));
    expect(patch).toMatchObject({ invitee_email: null, invitee_name: null, invitee_uri: null, scheduled_start: null, payload: null, notification_status: 'ERASED' });
    expect(requests.filter(r => !r.init.method).every(r => r.url.searchParams.get('order') === 'event_id.asc')).toBe(true);
  });
  it('propagates storage failures for record, reads, notification update and privacy deletion', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 503 })));
    const store = createSupabaseBookingStore('https://db.example', 'key');
    for (const operation of [() => store.record(booking), () => store.find(booking.event_id), () => store.pending(), () => store.markNotified(booking.event_id), () => store.findByEmail('person@example.com'), () => store.eraseByEmail('person@example.com')]) await expect(operation()).rejects.toThrow(/503/);
  });
});
