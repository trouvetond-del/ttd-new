-- Fixe search_path de toutes les fonctions public (alerte "Function Search Path Mutable").
SET lock_timeout = '5s';
SELECT format('ALTER FUNCTION %s SET search_path = public, extensions, pg_temp', p.oid::regprocedure)
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
LEFT JOIN pg_depend d ON d.objid=p.oid AND d.deptype='e'
WHERE n.nspname='public' AND d.objid IS NULL AND p.prokind IN ('f','p')
  AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig,'{}')) c WHERE c LIKE 'search_path=%') \gexec
SELECT 'fonctions sans search_path', count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
LEFT JOIN pg_depend d ON d.objid=p.oid AND d.deptype='e'
WHERE n.nspname='public' AND d.objid IS NULL AND p.prokind IN ('f','p')
  AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig,'{}')) c WHERE c LIKE 'search_path=%');
