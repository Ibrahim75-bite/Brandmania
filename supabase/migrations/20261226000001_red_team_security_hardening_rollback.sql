DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
DROP FUNCTION IF EXISTS public.prevent_audit_log_mutation();
DROP FUNCTION IF EXISTS public.check_rate_limit(text, integer, integer);
DROP FUNCTION IF EXISTS public.claim_idempotency_key(varchar, integer);
DROP TABLE IF EXISTS public.rate_limit_buckets;
DROP INDEX IF EXISTS public.idx_inquiries_email;

ALTER TABLE public.inquiries NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.dead_letter_jobs NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.idempotency_records NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.email_suppressions NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.booking_events NO FORCE ROW LEVEL SECURITY;

