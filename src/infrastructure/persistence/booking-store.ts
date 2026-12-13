import type { BookingRecord, BookingStore } from '../../application/ports/booking-store.port';
import { RestClient } from './rest-client';

const erased = { invitee_uri: null, invitee_email: null, invitee_name: null, scheduled_start: null, payload: null, notification_status: 'ERASED' as const, notified_at: null };
const normalize = (email: string) => email.trim().toLowerCase();

export function createInMemoryBookingStore(): BookingStore {
  const rows = new Map<string, BookingRecord>();
  return {
    async record(booking) {
      if (rows.has(booking.event_id)) return false;
      rows.set(booking.event_id, { ...booking, notification_status: 'PENDING', notified_at: null, created_at: new Date().toISOString() });
      return true;
    },
    async find(id) { return rows.get(id) ?? null; },
    async pending() { return [...rows.values()].filter(row => row.notification_status === 'PENDING'); },
    async markNotified(id) { const row = rows.get(id); if (row?.notification_status === 'PENDING') rows.set(id, { ...row, notification_status: 'NOTIFIED', notified_at: new Date().toISOString() }); },
    async findByEmail(email) { return [...rows.values()].filter(row => row.invitee_email === normalize(email)); },
    async eraseByEmail(email) {
      let count = 0;
      for (const [id, row] of rows) if (row.invitee_email === normalize(email)) { rows.set(id, { ...row, ...erased }); count++; }
      return count;
    },
  };
}

export function createSupabaseBookingStore(url: string, key: string): BookingStore {
  const rest = new RestClient(url, key);
  return {
    async record(booking) {
      const response = await rest.request('booking_events?on_conflict=event_id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: JSON.stringify(booking) });
      return (await rest.rows<BookingRecord>(response)).length > 0;
    },
    async find(id) {
      const rows = await rest.rows<BookingRecord>(await rest.request(`booking_events?event_id=eq.${encodeURIComponent(id)}&select=*&limit=1`));
      return rows[0] ?? null;
    },
    async pending() { return rest.all<BookingRecord>('booking_events?notification_status=eq.PENDING&select=*&order=event_id.asc'); },
    async markNotified(id) {
      await rest.request(`booking_events?event_id=eq.${encodeURIComponent(id)}&notification_status=eq.PENDING`, { method: 'PATCH', body: JSON.stringify({ notification_status: 'NOTIFIED', notified_at: new Date().toISOString() }) });
    },
    async findByEmail(email) { return rest.all<BookingRecord>(`booking_events?invitee_email=eq.${encodeURIComponent(normalize(email))}&select=*&order=event_id.asc`); },
    async eraseByEmail(email) {
      return rest.mutationCount(`booking_events?invitee_email=eq.${encodeURIComponent(normalize(email))}`, { method: 'PATCH', body: JSON.stringify(erased) });
    },
  };
}
