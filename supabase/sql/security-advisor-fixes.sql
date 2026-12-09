-- Corrections Security Advisor (9 déc. 2026). Transaction : tout ou rien.
BEGIN;

-- 1) notification_queue : seules les fonctions serveur (service_role) l'utilisent.
DO $$
DECLARE bad text;
BEGIN
  SELECT string_agg(p.proname, ', ') INTO bad FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND NOT p.prosecdef AND p.prosrc ILIKE '%notification_queue%';
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'Fonctions non SECURITY DEFINER qui écrivent dans notification_queue : %', bad; END IF;
END $$;
ALTER TABLE public.notification_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notification_queue FROM anon, authenticated;
GRANT ALL ON public.notification_queue TO service_role;

-- 2) Vues d'administration : appliquer les droits de l'utilisateur qui lit.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['contracts','payment_release_requests','movers','payments','quote_requests','quotes'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=t AND cmd IN ('SELECT','ALL')
                   AND (qual ILIKE '%admins%' OR qual ILIKE '%is_admin%' OR qual ILIKE '%has_role%')) THEN
      RAISE EXCEPTION 'Pas de règle de lecture admin sur % : vue laissée telle quelle', t;
    END IF;
  END LOOP;
END $$;
ALTER VIEW public.admin_contracts_view SET (security_invoker = on);
ALTER VIEW public.pending_payment_releases SET (security_invoker = on);
ALTER VIEW public.urgent_quote_requests SET (security_invoker = on);
ALTER VIEW public.quote_requests_with_counts SET (security_invoker = on);
ALTER VIEW public.nearby_mission_opportunities SET (security_invoker = on);
REVOKE ALL ON public.admin_contracts_view, public.pending_payment_releases FROM anon;

COMMIT;

-- 3) Performances (Auth RLS Initialization Plan) : auth.uid() évalué une fois par requête.
-- Une règle par transaction (\gexec) pour éviter les blocages avec le trafic réel.
SET lock_timeout = '5s';
SELECT format('ALTER POLICY %I ON public.%I', policyname, tablename)
  || coalesce(' USING (' || regexp_replace(qual, '(?<!SELECT )auth\.(uid|role|jwt)\(\)', '(SELECT auth.\1())', 'g') || ')', '')
  || coalesce(' WITH CHECK (' || regexp_replace(with_check, '(?<!SELECT )auth\.(uid|role|jwt)\(\)', '(SELECT auth.\1())', 'g') || ')', '')
FROM pg_policies WHERE schemaname='public'
  AND (coalesce(qual,'')||coalesce(with_check,'')) ~ '(?<!SELECT )auth\.(uid|role|jwt)\(\)' \gexec


-- Vérifications
SELECT 'rls notification_queue', relrowsecurity FROM pg_class WHERE oid='public.notification_queue'::regclass;
SELECT 'vues invoker', count(*) FROM pg_class WHERE relname IN ('admin_contracts_view','pending_payment_releases','urgent_quote_requests','quote_requests_with_counts','nearby_mission_opportunities') AND reloptions::text ILIKE '%security_invoker=on%';
SELECT 'règles restantes non optimisées', count(*) FROM pg_policies WHERE schemaname='public' AND (coalesce(qual,'')||coalesce(with_check,'')) ~ '(?<!SELECT )auth\.(uid|role|jwt)\(\)';
