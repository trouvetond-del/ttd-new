\set ON_ERROR_STOP on
\t on
SELECT 'F|' || p.oid || '|' || p.proname || '|' ||
       coalesce(p.provolatile,'i') || '|' ||
       replace(replace(pg_get_function_arguments(p.oid), E'\n', ' '), '|', ' ') || '|' ||
       replace(pg_get_function_result(p.oid), '|', ' ') || '|' ||
       p.proretset::int || '|' ||
       coalesce(array_to_string(p.proargmodes, ','), '') || '|' ||
       has_function_privilege('anon', p.oid, 'EXECUTE')::int || '|' ||
       has_function_privilege('authenticated', p.oid, 'EXECUTE')::int || '|' ||
       (p.proargnames IS NULL)::int
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.prosecdef
  AND (has_function_privilege('anon', p.oid, 'EXECUTE')
       OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))
ORDER BY p.proname;
SELECT 'SCHEMAS|' || current_setting('pgrst.db_schemas', true);
