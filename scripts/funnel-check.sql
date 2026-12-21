BEGIN;
DO $$ DECLARE n int; BEGIN
 IF has_function_privilege('anon','public.capture_consented_lead(text,text,text,text,text,text,text,text)','EXECUTE') THEN RAISE EXCEPTION 'Capture publique en accès direct';END IF;
 IF has_table_privilege('anon','public.partial_leads','SELECT') THEN RAISE EXCEPTION 'Prospects publics';END IF;
 SELECT count(*) INTO n FROM pg_constraint WHERE conrelid='public.verification_documents'::regclass AND conname='verification_documents_document_type_check';IF n<>1 THEN RAISE EXCEPTION 'Contrainte absente';END IF;
 RAISE NOTICE 'Droits et documents vérifiés';
END $$;
SELECT id AS id1,created AS created1 FROM public.capture_consented_lead('client','Test isolé','controle-funnel@example.invalid','0600000099',NULL,NULL,NULL,'devis_complet') \gset
SELECT id AS id2,created AS created2 FROM public.capture_consented_lead('client','Test isolé','controle-funnel@example.invalid','0600000099',NULL,NULL,NULL,'devis_complet') \gset
SELECT set_config('ttd.dedup',(:'id1'=:'id2' AND :'created1'='t' AND :'created2'='f')::text,true);
DO $$ BEGIN IF current_setting('ttd.dedup')<>'true' THEN RAISE EXCEPTION 'Duplicate lead'; END IF; END $$;
SELECT set_config('request.jwt.claim.sub',coalesce((SELECT user_id::text FROM public.movers WHERE verification_status='pending' LIMIT 1),'11111111-1111-1111-1111-111111111111'),true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.quote_requests_with_privacy) THEN RAISE EXCEPTION 'Unvalidated mover reads private requests';END IF;RAISE NOTICE 'Coordonnées invisibles au déménageur non validé';END $$;
RESET ROLE;
-- Trigger checks use only temporary tables, never a real mover or document.
CREATE TEMP TABLE approval_test(id uuid, verification_status text);
CREATE TRIGGER approval_test_guard BEFORE UPDATE ON approval_test FOR EACH ROW EXECUTE FUNCTION public.guard_new_mover_approval();
INSERT INTO approval_test VALUES('00000000-0000-4000-9000-000000009999','pending');
DO $$ BEGIN
 BEGIN
  UPDATE approval_test SET verification_status='verified';
  RAISE EXCEPTION 'Validation sans documents acceptée';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM NOT LIKE 'Document validé et à jour requis : %' THEN RAISE; END IF;
 END;
 RAISE NOTICE 'Validation sans documents refusée';
END $$;
CREATE TEMP TABLE document_test(document_url text,expiration_date date,verification_status text);
CREATE TRIGGER document_test_guard BEFORE INSERT OR UPDATE ON document_test FOR EACH ROW EXECUTE FUNCTION public.guard_document_review();
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-9000-000000009999","role":"authenticated"}',true);
INSERT INTO document_test VALUES('test.pdf',CURRENT_DATE+30,'verified');
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM document_test WHERE verification_status<>'pending') THEN RAISE EXCEPTION 'Auto-validation acceptée';END IF;
 BEGIN
  UPDATE document_test SET verification_status='verified';
  RAISE EXCEPTION 'Auto-validation acceptée';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'Seule l’équipe peut valider ce document' THEN RAISE;END IF;
 END;
 RAISE NOTICE 'Auto-validation des documents refusée';
END $$;
ROLLBACK;
