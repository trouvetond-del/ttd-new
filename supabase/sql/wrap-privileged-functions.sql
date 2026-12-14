\set ON_ERROR_STOP on
BEGIN;

-- Privileged actions stay callable by the app, but no longer by name from the
-- public HTTP API: the real implementation moves to a private schema and a thin
-- non-privileged wrapper keeps the same public name and signature.
CREATE SCHEMA IF NOT EXISTS app_internal;
GRANT USAGE ON SCHEMA app_internal TO anon, authenticated, service_role;

DO $$
DECLARE
  r record;
  n_in integer;
  call_args text;
  pub_sig text;
  inner_sig text;
  vol text;
  body text;
  moved integer := 0;
BEGIN
  FOR r IN
    SELECT p.oid,
           p.proname,
           coalesce(p.provolatile::text, 'i') AS vol,
           pg_get_function_arguments(p.oid) AS args,
           pg_get_function_identity_arguments(p.oid) AS ident,
           pg_get_function_result(p.oid) AS res,
           p.proretset,
           coalesce(array_to_string(p.proargmodes::text[], ','), '') AS modes,
           coalesce(array_length(p.proargnames, 1), 0) AS n_names
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND (has_function_privilege('anon', p.oid, 'EXECUTE')
           OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))
    ORDER BY p.proname
  LOOP
    IF r.modes <> '' THEN
      SELECT count(*) INTO n_in FROM unnest(string_to_array(r.modes, ',')) m WHERE m = 'i';
    ELSE
      n_in := r.n_names;
    END IF;

    SELECT string_agg('$' || i, ', ' ORDER BY i) INTO call_args
      FROM generate_series(1, n_in) i;
    call_args := coalesce(call_args, '');

    IF r.proretset THEN
      body := 'SELECT * FROM app_internal.' || quote_ident(r.proname) || '(' || call_args || ')';
    ELSE
      body := 'SELECT app_internal.' || quote_ident(r.proname) || '(' || call_args || ')';
    END IF;

    vol := CASE r.vol WHEN 's' THEN 'STABLE' WHEN 'i' THEN 'IMMUTABLE' ELSE '' END;

    pub_sig := 'public.' || quote_ident(r.proname) || '(' || r.ident || ')';
    inner_sig := 'app_internal.' || quote_ident(r.proname) || '(' || r.ident || ')';

    EXECUTE format('ALTER FUNCTION %s SET SCHEMA app_internal', pub_sig);
    EXECUTE format('ALTER FUNCTION %s SET search_path TO public, app_internal, pg_temp', inner_sig);

    EXECUTE format(
      'CREATE OR REPLACE FUNCTION public.%I(%s) RETURNS %s LANGUAGE sql %s SECURITY INVOKER '
      || 'SET search_path TO public, app_internal, pg_temp AS $wrap$ %s $wrap$',
      r.proname, r.args, r.res, vol, body);

    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', pub_sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', pub_sig);
    IF r.proname = 'list_open_moves' THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon', pub_sig);
    END IF;

    moved := moved + 1;
  END LOOP;

  RAISE NOTICE 'WRAPPED=%', moved;
END $$;

-- Nothing privileged may remain reachable through the public API.
DO $$
DECLARE bad text[];
BEGIN
  SELECT array_agg(p.proname ORDER BY p.proname) INTO bad
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.prosecdef
     AND (has_function_privilege('anon', p.oid, 'EXECUTE')
          OR has_function_privilege('authenticated', p.oid, 'EXECUTE'));
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'Still privileged in public schema: %', array_to_string(bad, ', ');
  END IF;
END $$;

-- Every wrapper must point at a private implementation with the same arguments.
DO $$
DECLARE r record; missing text[] := ARRAY[]::text[];
BEGIN
  FOR r IN
    SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS ident
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.prosrc LIKE '%app_internal.%'
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_proc q JOIN pg_namespace m ON m.oid = q.pronamespace
       WHERE m.nspname = 'app_internal' AND q.proname = r.proname
         AND pg_get_function_identity_arguments(q.oid) = r.ident AND q.prosecdef
    ) THEN
      missing := missing || r.proname;
    END IF;
  END LOOP;
  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'Wrappers without a private implementation: %', array_to_string(missing, ', ');
  END IF;
END $$;

-- The read-only actions must still answer for a signed-in account.
DO $$
DECLARE r record;
BEGIN
  SET LOCAL ROLE authenticated;
  FOR r IN
    SELECT p.proname, p.proretset
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.provolatile = 's'
       AND pg_get_function_identity_arguments(p.oid) = ''
       AND p.prosrc LIKE '%app_internal.%'
  LOOP
    BEGIN
      IF r.proretset THEN
        EXECUTE 'SELECT * FROM public.' || quote_ident(r.proname) || '()';
      ELSE
        EXECUTE 'SELECT public.' || quote_ident(r.proname) || '()';
      END IF;
    EXCEPTION WHEN OTHERS THEN
      IF SQLSTATE IN ('42883', '42P01', '42P13', '42804') THEN
        RAISE EXCEPTION 'Wrapper % broken: % (%)', r.proname, SQLERRM, SQLSTATE;
      END IF;
    END;
  END LOOP;
  RESET ROLE;
END $$;

DO $$
BEGIN
  IF NOT has_function_privilege('anon', 'public.list_open_moves()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous visitors lost the public move list';
  END IF;
  IF has_function_privilege('anon', 'public.admin_trash_quote_request(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous accounts can call admin deletion';
  END IF;
END $$;

SELECT 'public_secdef_still_exposed|' || count(*)
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'public' AND p.prosecdef
   AND (has_function_privilege('anon', p.oid, 'EXECUTE')
        OR has_function_privilege('authenticated', p.oid, 'EXECUTE'));

SELECT 'private_implementations|' || count(*)
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'app_internal';

NOTIFY pgrst, 'reload schema';

COMMIT;
