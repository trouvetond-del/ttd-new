\set ON_ERROR_STOP on
BEGIN;

-- Privileged actions that nothing in the app or in the database calls any more.
-- They move out of the exposed API schema so signed-in users can no longer reach
-- them through the HTTP API, while every function the app really uses stays put.
CREATE SCHEMA IF NOT EXISTS app_internal;
GRANT USAGE ON SCHEMA app_internal TO service_role;

DO $$
DECLARE
  cand text[] := ARRAY[
    'complete_mission',
    'complete_mover_signup',
    'create_mover_profile_secure',
    'create_mover_signup_intent',
    'update_mover_signup_profile',
    'is_mover_available'
  ];
  r record;
  refs integer;
  moved text[] := ARRAY[]::text[];
  kept text[] := ARRAY[]::text[];
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig, p.oid AS oid, p.proname AS name
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = ANY(cand)
      AND p.prosecdef
    ORDER BY p.proname
  LOOP
    SELECT COALESCE(SUM(c), 0) INTO refs FROM (
      SELECT count(*) AS c FROM pg_policies
        WHERE qual LIKE '%' || r.name || '%' OR with_check LIKE '%' || r.name || '%'
      UNION ALL
      SELECT count(*) FROM pg_views WHERE definition LIKE '%' || r.name || '%'
      UNION ALL
      SELECT count(*) FROM pg_proc q
        JOIN pg_namespace m ON m.oid = q.pronamespace
        WHERE m.nspname = 'public' AND q.oid <> r.oid AND q.prosrc LIKE '%' || r.name || '%'
      UNION ALL
      SELECT count(*) FROM pg_trigger WHERE tgfoid = r.oid
      UNION ALL
      SELECT count(*) FROM pg_attrdef WHERE pg_get_expr(adbin, adrelid) LIKE '%' || r.name || '%'
      UNION ALL
      SELECT count(*) FROM pg_index WHERE pg_get_indexdef(indexrelid) LIKE '%' || r.name || '%'
      UNION ALL
      SELECT count(*) FROM pg_constraint
        WHERE conbin IS NOT NULL AND pg_get_constraintdef(oid) LIKE '%' || r.name || '%'
      UNION ALL
      SELECT count(*) FROM pg_depend d
        WHERE d.refclassid = 'pg_proc'::regclass
          AND d.refobjid = r.oid
          AND d.classid <> 'pg_proc'::regclass
          AND d.objid <> r.oid
    ) s;

    IF refs = 0 THEN
      EXECUTE format('ALTER FUNCTION %s SET SCHEMA app_internal', r.sig);
      moved := moved || r.name;
    ELSE
      kept := kept || r.name;
    END IF;
  END LOOP;

  RAISE NOTICE 'MOVED=%', array_to_string(moved, ',');
  RAISE NOTICE 'KEPT=%', array_to_string(kept, ',');
END $$;

-- Every action the browser still calls must remain reachable in the public schema.
DO $$
DECLARE
  need text[] := ARRAY[
    'admin_add_quote_for_mover','admin_groupage_alert_movers','admin_remove_list_records',
    'admin_restore_quote_request','admin_trash_quote_request','admin_verify_request_action',
    'approve_payment_release','attach_partner_referral','check_existing_auth_emails',
    'driver_missions','get_all_users','get_expiring_documents','get_recent_users',
    'get_user_email','mission_add_photo','mission_advance','mission_assign_driver',
    'mission_state','reject_payment_release','list_open_moves'
  ];
  m text;
  missing text[] := ARRAY[]::text[];
BEGIN
  FOREACH m IN ARRAY need LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = m
    ) THEN
      missing := missing || m;
    END IF;
  END LOOP;
  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'App actions missing from public schema: %', array_to_string(missing, ',');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT has_function_privilege('anon', 'public.list_open_moves()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous visitors lost the public move list';
  END IF;
  IF has_function_privilege('anon', 'public.delete_auth_user_by_id(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous account deletion is allowed';
  END IF;
END $$;

SELECT 'moved_to_app_internal|' || COALESCE(string_agg(p.proname, ',' ORDER BY p.proname), 'none')
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'app_internal';

SELECT 'public_secdef_auth_executable|' || count(*)
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'public' AND p.prosecdef
   AND has_function_privilege('authenticated', p.oid, 'EXECUTE');

COMMIT;
