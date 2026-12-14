\set ON_ERROR_STOP on
BEGIN;
SET lock_timeout='5s';
-- The guarded bodies now live in the private schema; the public names are thin
-- wrappers. Read the real implementations from app_internal and keep testing the
-- public entry points, which is what the app and the API actually call.
DO $fix$
DECLARE def text;
BEGIN
 SELECT pg_get_functiondef('app_internal.check_existing_auth_emails(text[])'::regprocedure) INTO def;
 IF position('public.quote_trash_is_admin()' IN def)=0 THEN
  IF position('WHERE LOWER(u.email)' IN def)=0 THEN RAISE EXCEPTION 'Unexpected email lookup definition'; END IF;
  def:=replace(def,'WHERE LOWER(u.email)', 'WHERE (coalesce(auth.role(), '''') = ''service_role'' OR public.quote_trash_is_admin()) AND LOWER(u.email)');
  EXECUTE def;
 END IF;
 SELECT pg_get_functiondef('app_internal.get_expiring_documents(integer)'::regprocedure) INTO def;
 IF position('public.quote_trash_is_admin()' IN def)=0 THEN
  IF position('WHERE m.verification_status' IN def)=0 THEN RAISE EXCEPTION 'Unexpected expiry definition'; END IF;
  def:=replace(def,'WHERE m.verification_status', 'WHERE (coalesce(auth.role(), '''') = ''service_role'' OR public.quote_trash_is_admin()) AND m.verification_status');
  EXECUTE def;
 END IF;
 SELECT pg_get_functiondef('app_internal.complete_mission(uuid,uuid,jsonb)'::regprocedure) INTO def;
 IF position('q.quote_request_id = p_quote_request_id' IN def)=0 THEN
  IF position('WHERE p.id = p_payment_id' IN def)=0 THEN RAISE EXCEPTION 'Unexpected mission definition'; END IF;
  def:=replace(def,'WHERE p.id = p_payment_id', 'WHERE p.id = p_payment_id AND q.quote_request_id = p_quote_request_id');
  EXECUTE def;
 END IF;
END $fix$;
-- This is a rollback-free read/denial test, not a payment or account test.
CREATE TEMP TABLE security_test_emails AS SELECT email::text FROM auth.users WHERE email IS NOT NULL LIMIT 1;
GRANT SELECT ON security_test_emails TO authenticated;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000014","role":"authenticated","email":"security-check@example.invalid"}',true);
DO $test$
DECLARE emails text[]; candidates text[];
BEGIN
 SELECT array_agg(email) INTO candidates FROM security_test_emails;
 IF cardinality(candidates) IS NULL THEN RAISE EXCEPTION 'No input available for email privacy test'; END IF;
 SELECT array_agg(email) INTO emails FROM public.check_existing_auth_emails(candidates);
 IF cardinality(emails)>0 THEN RAISE EXCEPTION 'Email lookup returned data to a non-admin'; END IF;
 IF EXISTS(SELECT 1 FROM public.get_expiring_documents(36500)) THEN RAISE EXCEPTION 'Expiry listing returned data to a non-admin'; END IF;
END $test$;
RESET ROLE;
DO $test$
BEGIN
 IF position('public.quote_trash_is_admin()' IN pg_get_functiondef('app_internal.check_existing_auth_emails(text[])'::regprocedure))=0 THEN RAISE EXCEPTION 'Missing email access guard'; END IF;
 IF position('q.quote_request_id = p_quote_request_id' IN pg_get_functiondef('app_internal.complete_mission(uuid,uuid,jsonb)'::regprocedure))=0 THEN RAISE EXCEPTION 'Mission does not bind the supplied request to its payment'; END IF;
 IF has_function_privilege('anon','public.check_existing_auth_emails(text[])','EXECUTE') THEN RAISE EXCEPTION 'Anonymous email lookup still allowed'; END IF;
 IF NOT has_function_privilege('authenticated','public.get_expiring_documents(integer)','EXECUTE') THEN RAISE EXCEPTION 'Signed-in admin entry point removed'; END IF;
 IF has_function_privilege('anon','public.list_open_moves()','EXECUTE') IS NOT TRUE THEN RAISE EXCEPTION 'Public safe Mission listing is unavailable'; END IF;
END $test$;
SELECT 'security_remaining_checks_passed',5;
SELECT 'pg_net_relocatable', e.extrelocatable FROM pg_extension e WHERE extname='pg_net';
SELECT 'remaining_definer_warnings',count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prosecdef AND has_function_privilege('authenticated',p.oid,'EXECUTE');
COMMIT;
