\echo ==VD_CONSTRAINTS
SELECT conname||' :: '||pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='public.verification_documents'::regclass;
\echo ==VD_COLS
SELECT column_name||':'||data_type||':'||is_nullable FROM information_schema.columns WHERE table_schema='public' AND table_name='verification_documents';
\echo ==VD_TYPES
SELECT document_type, count(*), count(expiration_date) FROM verification_documents GROUP BY document_type;
\echo ==MLV_NULLS
SELECT column_name||':'||is_nullable FROM information_schema.columns WHERE table_schema='public' AND table_name='mover_lead_verifications';
\echo ==COUNTS
SELECT lead_type, count(*), count(converted_at) FROM partial_leads GROUP BY lead_type;
SELECT coalesce(verification_status,'null'), count(*) FROM movers GROUP BY 1;
SELECT statut, count(*) FROM articles GROUP BY statut;
SELECT 'draft='||coalesce(is_draft,false)||' status='||status, count(*) FROM quote_requests WHERE deleted_at IS NULL GROUP BY 1;
\echo ==END
