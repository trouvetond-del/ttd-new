\set ON_ERROR_STOP on
\t on
-- What exactly is named *privacy* in the public schema?
SELECT 'P|' || p.proname || '|secdef=' || p.prosecdef::int || '|vol=' || p.provolatile::text
       || '|args=' || replace(pg_get_function_arguments(p.oid), '|', ' ')
       || '|src=' || replace(replace(left(p.prosrc, 500), E'\n', ' '), '|', ' ')
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname LIKE '%privacy%'
ORDER BY p.proname;

-- Which public functions still call something that only exists in app_internal?
SELECT 'D|' || p.proname || '|calls=' || m.name
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
CROSS JOIN LATERAL unnest(ARRAY[
  'complete_mission','complete_mover_signup','create_mover_profile_secure',
  'create_mover_signup_intent','update_mover_signup_profile','is_mover_available',
  'is_platform_admin','mission_actor','quote_trash_is_admin','mover_has_paid_access',
  'can_send_request_notification','create_notification','delete_auth_user_by_id',
  'create_payment_release_request','get_inactive_clients','secure_movers_with_privacy_rows',
  'secure_quote_requests_with_privacy_rows']) AS m(name)
WHERE n.nspname = 'public'
  AND (p.prosrc LIKE '%(' || m.name || '(%' OR p.prosrc LIKE '% ' || m.name || '(%')
ORDER BY p.proname;

-- Population of the read-only test loop.
SELECT 'T|' || p.proname || '|retset=' || p.proretset::int
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.provolatile = 's'
  AND coalesce(array_length(p.proargnames, 1), 0) = 0
ORDER BY p.proname;
