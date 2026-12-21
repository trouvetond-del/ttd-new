\echo ==COLUMNS
SELECT table_name||'.'||column_name||':'||data_type FROM information_schema.columns WHERE table_schema='public' AND table_name IN ('partial_leads','mover_documents','mover_lead_verifications','articles','form_events','form_attempts') ORDER BY 1;
\echo ==MOVERS_COLS
SELECT column_name||':'||data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='movers' ORDER BY ordinal_position;
\echo ==POLICIES
SELECT tablename||' | '||policyname||' | '||cmd||' | '||coalesce(qual,'') FROM pg_policies WHERE schemaname='public' AND tablename IN ('partial_leads','mover_documents','articles','quote_requests');
\echo ==DOC_TYPES
SELECT document_type||' '||count(*)||' exp:'||count(expiration_date) FROM mover_documents GROUP BY 1;
\echo ==ARTICLES
SELECT slug||' | '||statut||' | '||length(contenu)||' | '||titre FROM articles WHERE slug ~ '(petit-volume|check|chantier)' ORDER BY 1;
\echo ==ARTICLE_STATUTS
SELECT statut||' '||count(*) FROM articles GROUP BY 1;
\echo ==COUNTS
SELECT 'partial_leads '||lead_type||' '||count(*) FROM partial_leads GROUP BY lead_type;
SELECT 'movers '||coalesce(verification_status,'null')||' '||count(*) FROM movers GROUP BY 1;
SELECT 'cron '||jobname||' '||schedule FROM cron.job WHERE jobname ~* '(callback|partial|lead)';
\echo ==EXPIRING_FN
SELECT pg_get_function_identity_arguments(p.oid)||' -> '||pg_get_function_result(p.oid) FROM pg_proc p WHERE proname='get_expiring_documents';
\echo ==PRIV_FN
SELECT pg_get_functiondef(p.oid) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE proname IN ('mover_has_paid_access') ;
