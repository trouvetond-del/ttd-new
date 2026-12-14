\set ON_ERROR_STOP on
BEGIN;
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

-- Trigger functions are not browser RPCs. Keep service access for scheduled tasks.
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT p.oid::regprocedure signature,p.prorettype FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace LEFT JOIN pg_depend d ON d.objid=p.oid AND d.deptype='e'
 WHERE n.nspname='public' AND p.prosecdef AND d.objid IS NULL AND p.proname <> 'list_open_moves'
 LOOP
 EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon',f.signature);
 IF f.prorettype = 'trigger'::regtype THEN EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM authenticated',f.signature); END IF;
 EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',f.signature);
 END LOOP;
END $$;
-- Unchecked financial/system writers remain server-only; protected admin RPCs stay callable.
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT p.oid::regprocedure signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname IN ('auto_release_guarantee','increment_promo_code_uses','cleanup_expired_pending_signups','cleanup_test_mover_by_siret','create_payment_with_correct_calculations','release_mover_deposit_before_moving','check_and_alert_urgent_quote_requests','create_admin_alerts_for_urgent_quote_requests')
 LOOP EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM authenticated',f.signature); END LOOP;
END $$;
DO $$ DECLARE f text; BEGIN SELECT pg_get_functiondef('public.create_payment_release_request(uuid,jsonb)'::regprocedure) INTO f;
 f:=regexp_replace(f,'BEGIN','BEGIN IF coalesce(auth.role(), '''') <> ''service_role'' AND NOT EXISTS(SELECT 1 FROM public.payments p JOIN public.movers m ON m.id=p.mover_id WHERE p.id=p_payment_id AND m.user_id=auth.uid()) THEN RAISE EXCEPTION ''Unauthorized'' USING ERRCODE=''42501''; END IF;','i'); EXECUTE f; END $$;
-- Email lookup and account deletion require a validated admin, even when directly called.
DO $$ DECLARE f record; source text; BEGIN
 FOR f IN SELECT p.oid,pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname IN ('check_existing_auth_emails','delete_auth_user_by_id')
 LOOP
 source := regexp_replace(f.definition,'BEGIN', 'BEGIN IF NOT EXISTS (SELECT 1 FROM public.admins WHERE user_id = auth.uid()) AND coalesce(auth.role(), '''') <> ''service_role'' THEN RAISE EXCEPTION ''Unauthorized'' USING ERRCODE = ''42501''; END IF;', 'i');
 EXECUTE source;
 END LOOP;
END $$;
DROP POLICY IF EXISTS "Anyone can insert activity logs" ON public.activity_logs;
DROP POLICY IF EXISTS "Actors insert own activity logs" ON public.activity_logs;
CREATE POLICY "Actors insert own activity logs" ON public.activity_logs FOR INSERT TO authenticated
 WITH CHECK (user_id = (select auth.uid()) OR (select public.quote_trash_is_admin()));
DROP POLICY IF EXISTS "System can create activity timeline" ON public.activity_timeline;
DROP POLICY IF EXISTS "Actors insert own timeline" ON public.activity_timeline;
CREATE POLICY "Actors insert own timeline" ON public.activity_timeline FOR INSERT TO authenticated
 WITH CHECK (user_id = (select auth.uid()) OR (select public.quote_trash_is_admin()));
DROP POLICY IF EXISTS "Insert via service role" ON public.articles;
DROP POLICY IF EXISTS "Articles publics lisibles" ON public.articles;
DROP POLICY IF EXISTS "Published articles readable" ON public.articles;
CREATE POLICY "Published articles readable" ON public.articles FOR SELECT TO anon,authenticated USING (statut = 'publie');
DROP POLICY IF EXISTS "System can insert contracts" ON public.contracts;
DROP POLICY IF EXISTS "Admins or involved movers create contracts" ON public.contracts;
CREATE POLICY "Admins or involved movers create contracts" ON public.contracts FOR INSERT TO authenticated
 WITH CHECK ((select public.quote_trash_is_admin()) OR EXISTS (SELECT 1 FROM public.movers m JOIN public.quotes q ON q.mover_id=m.id WHERE m.user_id=(select auth.uid()) AND q.quote_request_id=contracts.quote_request_id AND q.status='accepted' AND m.id=contracts.mover_id));
DROP POLICY IF EXISTS "System can create fraud alerts" ON public.fraud_alerts;
DROP POLICY IF EXISTS "System can manage badges" ON public.mover_badges;
DROP POLICY IF EXISTS "Admins manage badges" ON public.mover_badges;
CREATE POLICY "Admins manage badges" ON public.mover_badges FOR ALL TO authenticated USING ((select public.quote_trash_is_admin())) WITH CHECK ((select public.quote_trash_is_admin()));
DROP POLICY IF EXISTS "mover_documents_insert_public" ON public.mover_documents;
DROP POLICY IF EXISTS "trucks_insert_public" ON public.trucks;
DROP POLICY IF EXISTS "Authenticated users can create moving status" ON public.moving_status;
DROP POLICY IF EXISTS "Movers can update moving status" ON public.moving_status;
DROP POLICY IF EXISTS "Anyone can view moving status" ON public.moving_status;
DROP POLICY IF EXISTS "Mission participants create status" ON public.moving_status;
CREATE POLICY "Mission participants create status" ON public.moving_status FOR INSERT TO authenticated
 WITH CHECK ((select public.quote_trash_is_admin()) OR EXISTS (SELECT 1 FROM public.quote_requests qr WHERE qr.id=quote_request_id AND qr.client_user_id=(select auth.uid())) OR public.mission_actor(quote_request_id) IS NOT NULL);
DROP POLICY IF EXISTS "Allow all for authenticated" ON public.platform_settings;
DROP POLICY IF EXISTS "Admins manage platform settings" ON public.platform_settings;
CREATE POLICY "Admins manage platform settings" ON public.platform_settings FOR ALL TO authenticated USING ((select public.quote_trash_is_admin())) WITH CHECK ((select public.quote_trash_is_admin()));
DROP POLICY IF EXISTS "System can create verification reports" ON public.verification_reports;
DROP POLICY IF EXISTS "Admins create verification reports" ON public.verification_reports;
CREATE POLICY "Admins create verification reports" ON public.verification_reports FOR INSERT TO authenticated WITH CHECK ((select public.quote_trash_is_admin()));
-- Request-bound notifications retain real client/mover/admin messaging without arbitrary recipients.
CREATE OR REPLACE FUNCTION public.can_send_request_notification(p_recipient uuid,p_request uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT auth.uid() IS NOT NULL AND (p_recipient=auth.uid() OR public.quote_trash_is_admin() OR EXISTS (
 SELECT 1 FROM public.quote_requests qr WHERE qr.id=p_request
 AND (qr.client_user_id=auth.uid() OR EXISTS(SELECT 1 FROM public.quotes q JOIN public.movers m ON m.id=q.mover_id WHERE q.quote_request_id=qr.id AND m.user_id=auth.uid()))
 AND (qr.client_user_id=p_recipient OR EXISTS(SELECT 1 FROM public.admins a WHERE a.user_id=p_recipient) OR EXISTS(SELECT 1 FROM public.quotes q JOIN public.movers m ON m.id=q.mover_id WHERE q.quote_request_id=qr.id AND m.user_id=p_recipient))));
$$;
REVOKE ALL ON FUNCTION public.can_send_request_notification(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_send_request_notification(uuid,uuid) TO authenticated,service_role;
DROP POLICY IF EXISTS "Authenticated users can insert notifications" ON public.notifications;
DROP POLICY IF EXISTS "Actors send request notifications" ON public.notifications;
CREATE POLICY "Actors send request notifications" ON public.notifications FOR INSERT TO authenticated WITH CHECK (public.can_send_request_notification(user_id,related_id));
CREATE OR REPLACE FUNCTION public.create_notification(p_user_id uuid,p_user_type text,p_title text,p_message text,p_type text,p_related_id uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_id uuid; BEGIN
 IF coalesce(auth.role(),'') <> 'service_role' AND NOT public.can_send_request_notification(p_user_id,p_related_id) THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE='42501'; END IF;
 INSERT INTO public.notifications(user_id,user_type,title,message,type,related_id) VALUES(p_user_id,p_user_type,p_title,p_message,p_type,p_related_id) RETURNING id INTO v_id; RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.create_notification(uuid,text,text,text,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_notification(uuid,text,text,text,text,uuid) TO authenticated,service_role;
-- Public URL delivery does not require public file listing. Owners and admins retain listing.
DROP POLICY IF EXISTS "Anyone can view furniture photos" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can read moving-photos" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can view moving photos" ON storage.objects;
DROP POLICY IF EXISTS "Photo owners and admins list files" ON storage.objects;
CREATE POLICY "Photo owners and admins list files" ON storage.objects FOR SELECT TO authenticated
 USING (bucket_id IN ('furniture-photos','moving-photos') AND ((storage.foldername(name))[1]=(select auth.uid())::text OR (select public.quote_trash_is_admin()) OR (bucket_id='moving-photos' AND CASE WHEN (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' THEN public.mission_actor(((storage.foldername(name))[1])::uuid) IS NOT NULL ELSE false END)));
-- Safe projections keep the existing column contract but never grant base-table access to other actors.
DO $privacy$
DECLARE v text; src text; cols text; projection text; fn text;
BEGIN
 FOREACH v IN ARRAY ARRAY['movers_with_privacy','quote_requests_with_privacy'] LOOP
  fn := 'secure_' || v || '_rows';
  IF to_regprocedure('public.' || fn || '()') IS NULL THEN
   SELECT pg_get_viewdef(('public.'||v)::regclass,true) INTO src;
   src := regexp_replace(src,';\s*$','');
   SELECT string_agg(format('%I %s',a.attname,format_type(a.atttypid,a.atttypmod)),', ' ORDER BY a.attnum),
    string_agg(CASE
     WHEN v='movers_with_privacy' AND a.attname IN ('siret','manager_firstname','manager_lastname','manager_phone','email','phone','address','insurance_number','user_id')
      THEN format('CASE WHEN NOT q.is_name_masked THEN q.%I ELSE NULL::%s END AS %I',a.attname,format_type(a.atttypid,a.atttypmod),a.attname)
     WHEN v='quote_requests_with_privacy' AND a.attname='furniture_photos'
      THEN format('CASE WHEN public.quote_trash_is_admin() OR q.client_user_id=auth.uid() THEN q.%I ELSE NULL::%s END AS %I',a.attname,format_type(a.atttypid,a.atttypmod),a.attname)
     ELSE format('q.%I',a.attname) END,', ' ORDER BY a.attnum)
   INTO cols,projection FROM pg_attribute a WHERE a.attrelid=('public.'||v)::regclass AND a.attnum>0 AND NOT a.attisdropped;
   IF v='movers_with_privacy' THEN
    src := format('SELECT %s FROM (%s) q WHERE auth.uid() IS NOT NULL AND (public.quote_trash_is_admin() OR q.user_id=auth.uid() OR (q.verification_status=''verified'' AND q.is_active))',projection,src);
   ELSE
    src := format('SELECT %s FROM (%s) q WHERE auth.uid() IS NOT NULL AND (public.quote_trash_is_admin() OR q.client_user_id=auth.uid() OR EXISTS(SELECT 1 FROM public.movers m WHERE m.user_id=auth.uid() AND m.verification_status=''verified'' AND m.is_active))',projection,src);
   END IF;
   EXECUTE format('CREATE FUNCTION public.%I() RETURNS TABLE(%s) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS %L',fn,cols,src);
  END IF;
  EXECUTE format('REVOKE ALL ON FUNCTION public.%I() FROM PUBLIC,anon',fn);
  EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I() TO authenticated,service_role',fn);
  EXECUTE format('CREATE OR REPLACE VIEW public.%I WITH (security_invoker=true,security_barrier=true) AS SELECT * FROM public.%I()',v,fn);
  EXECUTE format('REVOKE ALL ON public.%I FROM anon',v);
  EXECUTE format('GRANT SELECT ON public.%I TO authenticated,service_role',v);
 END LOOP;
END $privacy$;
DROP POLICY IF EXISTS "movers_select_verified_public" ON public.movers;
REVOKE SELECT ON public.movers FROM anon;
DROP POLICY IF EXISTS "Verified active movers can view all requests" ON public.quote_requests;
DROP POLICY IF EXISTS "Verified movers can view requests" ON public.quote_requests;
DROP POLICY IF EXISTS "Verified movers view requests" ON public.quote_requests;
-- Computed relationships preserve embedded quote/contract reads after using secure projections.
CREATE OR REPLACE FUNCTION public.movers_with_privacy(public.quotes) RETURNS SETOF public.movers_with_privacy ROWS 1 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$ SELECT * FROM public.movers_with_privacy WHERE id=$1.mover_id $$;
CREATE OR REPLACE FUNCTION public.quote_requests_with_privacy(public.contracts) RETURNS SETOF public.quote_requests_with_privacy ROWS 1 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$ SELECT * FROM public.quote_requests_with_privacy WHERE id=$1.quote_request_id $$;
CREATE OR REPLACE FUNCTION public.quote_requests_with_privacy(public.quotes) RETURNS SETOF public.quote_requests_with_privacy ROWS 1 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$ SELECT * FROM public.quote_requests_with_privacy WHERE id=$1.quote_request_id $$;
REVOKE ALL ON FUNCTION public.movers_with_privacy(public.quotes),public.quote_requests_with_privacy(public.contracts),public.quote_requests_with_privacy(public.quotes) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.movers_with_privacy(public.quotes),public.quote_requests_with_privacy(public.contracts),public.quote_requests_with_privacy(public.quotes) TO authenticated,service_role;

-- Guarded owner/admin RPCs intentionally remain SECURITY DEFINER: privilege is checked inside them.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prosecdef AND p.proname <> 'list_open_moves' AND has_function_privilege('anon',p.oid,'EXECUTE')) THEN RAISE EXCEPTION 'Unexpected anonymous privileged RPC'; END IF;
 IF EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND roles && ARRAY['public','anon','authenticated']::name[] AND cmd IN ('INSERT','UPDATE','DELETE','ALL') AND (qual='true' OR with_check='true')) THEN RAISE EXCEPTION 'Unrestricted public write policy remains'; END IF;
END $$;
COMMIT;
SELECT 'anonymous_privileged_functions',count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prosecdef AND has_function_privilege('anon',p.oid,'EXECUTE');
SELECT 'unrestricted_write_policies',count(*) FROM pg_policies WHERE schemaname='public' AND roles && ARRAY['public','anon','authenticated']::name[] AND cmd IN ('INSERT','UPDATE','DELETE','ALL') AND (qual='true' OR with_check='true');
SELECT 'requests_week',count(*) FILTER (WHERE coalesce(is_draft,false)=false AND deleted_at IS NULL),count(*) FILTER (WHERE is_draft=true) FROM public.quote_requests WHERE created_at >= '2026-12-07T00:00:00+01' AND created_at < '2026-12-14T00:00:00+01';
