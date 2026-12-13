CREATE TABLE IF NOT EXISTS public.email_suppressions (
  email_hash text PRIMARY KEY CHECK (email_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.email_suppressions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_suppressions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.email_suppressions TO service_role;
DROP POLICY IF EXISTS service_role_manage_email_suppressions ON public.email_suppressions;
CREATE POLICY service_role_manage_email_suppressions ON public.email_suppressions
  FOR ALL TO service_role USING (true) WITH CHECK (true);
