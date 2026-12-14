\set ON_ERROR_STOP on
\t on
SELECT 'F|' || p.oid::text || '|' || p.proname::text || '|' ||
       coalesce(p.provolatile::text, 'i') || '|' ||
       replace(replace(pg_get_function_arguments(p.oid)::text, E'\n', ' '), '|', ' ') || '|' ||
       replace(pg_get_function_result(p.oid)::text, '|', ' ') || '|' ||
       p.proretset::int::text || '|' ||
       coalesce(array_to_string(p.proargmodes::text[], ','), '') || '|' ||
       has_function_privilege('anon', p.oid, 'EXECUTE')::int::text || '|' ||
       has_function_privilege('authenticated', p.oid, 'EXECUTE')::int::text || '|' ||
       (p.proargnames IS NULL)::int::text
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.prosecdef
  AND (has_function_privilege('anon', p.oid, 'EXECUTE')
       OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))
ORDER BY p.proname;
SELECT 'SCHEMAS|' || coalesce(current_setting('pgrst.db_schemas', true)::text, 'unset');
