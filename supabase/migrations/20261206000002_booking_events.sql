CREATE TABLE IF NOT EXISTS public.booking_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id text UNIQUE NOT NULL CHECK (event_id ~ '^[0-9a-f]{64}$'),
  event_type text NOT NULL,
  invitee_uri text,
  invitee_email text,
  invitee_name text,
  scheduled_start timestamptz,
  payload jsonb,
  notification_status text NOT NULL DEFAULT 'PENDING' CHECK (notification_status IN ('PENDING', 'NOTIFIED', 'ERASED')),
  notified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_booking_events_email ON public.booking_events (invitee_email);
CREATE INDEX IF NOT EXISTS idx_booking_events_pending ON public.booking_events (event_id) WHERE notification_status = 'PENDING';
ALTER TABLE public.booking_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.booking_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.booking_events TO service_role;
DROP POLICY IF EXISTS service_role_manage_booking_events ON public.booking_events;
CREATE POLICY service_role_manage_booking_events ON public.booking_events
  FOR ALL TO service_role USING (true) WITH CHECK (true);
