-- Opportunistically prune ALL expired rate-limit buckets on every check,
-- not just the bucket for the current key. Prevents IP-rotation floods
-- from bloating table storage unboundedly.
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

  -- Opportunistic global prune: remove ALL expired buckets, not just current key.
  DELETE FROM public.rate_limit_buckets WHERE expires_at < clock_timestamp();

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
    END IF;
  END IF;

  IF v_tokens > 0 THEN
    v_tokens := v_tokens - 1;
    v_allowed := true;
    v_reset_ms := v_last_ms + p_window_ms;
    v_retry_sec := 0;
  ELSE
    v_allowed := false;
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
