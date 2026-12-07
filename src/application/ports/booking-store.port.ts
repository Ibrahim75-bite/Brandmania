export interface BookingRecord {
  event_id: string;
  event_type: string;
  invitee_uri: string | null;
  invitee_email: string | null;
  invitee_name: string | null;
  scheduled_start: string | null;
  payload: unknown;
  id?: string;
  notification_status: 'PENDING' | 'NOTIFIED' | 'ERASED';
  notified_at: string | null;
  created_at: string;
}

export type NewBooking = Omit<BookingRecord, 'id' | 'notification_status' | 'notified_at' | 'created_at'>;

export interface BookingStore {
  record(booking: NewBooking): Promise<boolean>;
  find(eventId: string): Promise<BookingRecord | null>;
  pending(): Promise<BookingRecord[]>;
  markNotified(eventId: string): Promise<void>;
  findByEmail(email: string): Promise<BookingRecord[]>;
  eraseByEmail(email: string): Promise<number>;
}
