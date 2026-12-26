DROP POLICY IF EXISTS "Public Access" ON storage.objects;
DROP POLICY IF EXISTS "Public Access for product-images" ON storage.objects;
DROP POLICY IF EXISTS "Public Insert" ON storage.objects;
DROP POLICY IF EXISTS "Public Update" ON storage.objects;
UPDATE storage.buckets SET public = false, file_size_limit = 0, allowed_mime_types = ARRAY['application/x-disabled']::text[] WHERE id = 'product-images';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'rls_auto_enable'
  ) THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.rate_limit_buckets (
  key text PRIMARY KEY CHECK (char_length(key) BETWEEN 1 AND 256),
  tokens integer NOT NULL CHECK (tokens >= 0),
  last_refill_ms bigint NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_buckets_expires_at ON public.rate_limit_buckets (expires_at);
CREATE INDEX IF NOT EXISTS idx_inquiries_email ON public.inquiries (email);

ALTER TABLE public.inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dead_letter_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idempotency_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_suppressions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limit_buckets ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.inquiries FORCE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.dead_letter_jobs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.idempotency_records FORCE ROW LEVEL SECURITY;
ALTER TABLE public.email_suppressions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.booking_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limit_buckets FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.rate_limit_buckets FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rate_limit_buckets TO service_role;

DROP POLICY IF EXISTS service_role_manage_rate_limits ON public.rate_limit_buckets;
CREATE POLICY service_role_manage_rate_limits
  ON public.rate_limit_buckets
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only and immutable' USING ERRCODE = '42501';
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_audit_log_mutation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_log_mutation();

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_key text,
  p_max_requests integer DEFAULT 60,
  p_window_ms integer DEFAULT 60000
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_now_ms bigint := floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint;
  v_tokens integer;
  v_last_ms bigint;
  v_elapsed bigint;
  v_add integer;
  v_allowed boolean;
  v_reset_ms bigint;
  v_retry_sec integer;
  v_expires timestamptz := clock_timestamp() + make_interval(secs => GREATEST(60, ((p_window_ms * 10) / 1000)::int));
BEGIN
  IF p_key IS NULL OR char_length(p_key) < 1 OR char_length(p_key) > 256 THEN
    RAISE EXCEPTION 'Invalid rate limit key' USING ERRCODE = '22023';
  END IF;
  IF p_max_requests < 1 OR p_window_ms < 100 THEN
    RAISE EXCEPTION 'Invalid rate limit bounds' USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.rate_limit_buckets WHERE key = p_key AND expires_at < clock_timestamp();

  INSERT INTO public.rate_limit_buckets (key, tokens, last_refill_ms, expires_at)
  VALUES (p_key, p_max_requests - 1, v_now_ms, v_expires)
  ON CONFLICT (key) DO NOTHING;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'allowed', true,
      'limit', p_max_requests,
      'remaining', p_max_requests - 1,
      'resetTimeMs', v_now_ms + p_window_ms,
      'retryAfterSeconds', 0
    );
  END IF;

  SELECT tokens, last_refill_ms INTO v_tokens, v_last_ms
  FROM public.rate_limit_buckets
  WHERE key = p_key
  FOR UPDATE;

  v_elapsed := GREATEST(0, v_now_ms - v_last_ms);
  IF v_elapsed >= p_window_ms THEN
    v_tokens := p_max_requests;
    v_last_ms := v_now_ms;
  ELSE
    v_add := floor((v_elapsed::numeric / p_window_ms::numeric) * p_max_requests)::integer;
    IF v_add > 0 THEN
      v_tokens := LEAST(p_max_requests, v_tokens + v_add);
      v_last_ms := v_now_ms;
    END IF;
  END IF;

  IF v_tokens > 0 THEN
    v_tokens := v_tokens - 1;
    v_allowed := true;
    v_reset_ms := v_last_ms + p_window_ms;
    v_retry_sec := 0;
  ELSE
    v_allowed := false;
    v_reset_ms := v_last_ms + p_window_ms;
    v_retry_sec := GREATEST(1, ceil((v_reset_ms - v_now_ms)::numeric / 1000.0)::integer);
  END IF;

  UPDATE public.rate_limit_buckets
  SET tokens = v_tokens,
      last_refill_ms = v_last_ms,
      expires_at = v_expires
  WHERE key = p_key;

  RETURN jsonb_build_object(
    'allowed', v_allowed,
    'limit', p_max_requests,
    'remaining', v_tokens,
    'resetTimeMs', v_reset_ms,
    'retryAfterSeconds', v_retry_sec
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text, integer, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.claim_idempotency_key(
  p_key varchar,
  p_ttl_seconds integer DEFAULT 86400
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_existing public.idempotency_records%ROWTYPE;
BEGIN
  IF p_key IS NULL OR char_length(p_key) < 1 OR char_length(p_key) > 128 THEN
    RAISE EXCEPTION 'Invalid idempotency key' USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.idempotency_records WHERE key = p_key AND expires_at <= clock_timestamp();

  INSERT INTO public.idempotency_records (key, status, created_at, expires_at)
  VALUES (p_key, 'IN_FLIGHT', clock_timestamp(), clock_timestamp() + make_interval(secs => GREATEST(1, p_ttl_seconds)))
  ON CONFLICT (key) DO NOTHING;

  IF FOUND THEN
    RETURN jsonb_build_object('acquired', true, 'status', 'IN_FLIGHT');
  END IF;

  SELECT * INTO v_existing FROM public.idempotency_records WHERE key = p_key;
  RETURN jsonb_build_object(
    'acquired', false,
    'status', COALESCE(v_existing.status, 'IN_FLIGHT'),
    'statusCode', v_existing.status_code,
    'responsePayload', v_existing.response_payload
  );
END;
$$;

REVOKE ALL ON FUNCTION public.claim_idempotency_key(varchar, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_idempotency_key(varchar, integer) TO service_role;

ALTER FUNCTION public.submit_inquiry_transactional(varchar, varchar, varchar, varchar, varchar, jsonb, text, integer, varchar, varchar, varchar)
  SET search_path = pg_catalog, public;

CREATE OR REPLACE FUNCTION public.purge_expired_unqualified_inquiries(
  p_retention_days INTEGER DEFAULT 90
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_inquiries_purged INTEGER := 0;
  v_idempotency_purged INTEGER := 0;
  v_ratelimits_purged INTEGER := 0;
  v_safe_days INTEGER := GREATEST(1, LEAST(COALESCE(p_retention_days, 90), 3650));
  v_cutoff_time TIMESTAMPTZ := NOW() - make_interval(days => v_safe_days);
BEGIN
  DELETE FROM public.inquiries
  WHERE status IN ('REJECTED', 'UNQUALIFIED')
    AND created_at < v_cutoff_time;
  GET DIAGNOSTICS v_inquiries_purged = ROW_COUNT;

  DELETE FROM public.idempotency_records
  WHERE expires_at < NOW();
  GET DIAGNOSTICS v_idempotency_purged = ROW_COUNT;

  DELETE FROM public.rate_limit_buckets
  WHERE expires_at < NOW();
  GET DIAGNOSTICS v_ratelimits_purged = ROW_COUNT;

  INSERT INTO public.audit_logs (
    action,
    actor,
    resource_id,
    context,
    created_at
  ) VALUES (
    'DATA_RETENTION_PURGE',
    'SYSTEM_CRON',
    'RETENTION_JOB',
    jsonb_build_object(
      'retention_days', v_safe_days,
      'inquiries_purged', v_inquiries_purged,
      'idempotency_purged', v_idempotency_purged,
      'ratelimits_purged', v_ratelimits_purged,
      'cutoff_time', v_cutoff_time
    ),
    NOW()
  );

  RETURN jsonb_build_object(
    'success', true,
    'inquiries_purged', v_inquiries_purged,
    'idempotency_purged', v_idempotency_purged,
    'ratelimits_purged', v_ratelimits_purged,
    'cutoff_time', v_cutoff_time
  );
END;
$$;

REVOKE ALL ON FUNCTION public.purge_expired_unqualified_inquiries(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_expired_unqualified_inquiries(INTEGER) TO service_role;

