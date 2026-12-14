\set ON_ERROR_STOP on
-- Database permission tests; no business row is inserted, updated or deleted.
DO $$ BEGIN IF has_function_privilege('anon','public.delete_auth_user_by_id(uuid)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous account deletion is allowed'; END IF; END $$;
DO $$ BEGIN IF has_function_privilege('authenticated','public.create_payment_with_correct_calculations(uuid,uuid,uuid,uuid,numeric,text)','EXECUTE') THEN RAISE EXCEPTION 'Client-controlled payment write is allowed'; END IF; END $$;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename IN ('mover_documents','trucks') AND with_check='true') THEN RAISE EXCEPTION 'Foreign equipment/document writes are allowed'; END IF; END $$;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_class WHERE oid IN ('public.movers_with_privacy'::regclass,'public.quote_requests_with_privacy'::regclass) AND NOT coalesce(reloptions,'{}') @> ARRAY['security_invoker=true']) THEN RAISE EXCEPTION 'Privacy view bypasses reader permissions'; END IF; END $$;
DO $$ BEGIN IF has_table_privilege('anon','public.movers','SELECT') THEN RAISE EXCEPTION 'Anonymous mover contact read is allowed'; END IF; END $$;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='storage' AND policyname IN ('Anyone can view furniture photos','Anyone can read moving-photos','Anyone can view moving photos')) THEN RAISE EXCEPTION 'Public listing of client photos is allowed'; END IF; END $$;
DO $$ BEGIN IF NOT has_function_privilege('anon','public.list_open_moves()','EXECUTE') THEN RAISE EXCEPTION 'Public safe Mission listing is unavailable'; END IF; END $$;
BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000014',true);
SELECT set_config('request.jwt.claim.role','authenticated',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN IF public.can_send_request_notification('00000000-0000-4000-8000-000000000015',NULL) THEN RAISE EXCEPTION 'Unrelated recipient notification allowed'; END IF; END $$;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.quote_requests) THEN RAISE EXCEPTION 'Unrelated account reads private requests'; END IF; END $$;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.movers) THEN RAISE EXCEPTION 'Unrelated account reads mover contacts'; END IF; END $$;
ROLLBACK;
SELECT 'security_checks_passed',10;
