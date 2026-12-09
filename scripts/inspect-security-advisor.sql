select json_agg(x) from (
 select c.relname, pg_get_viewdef(c.oid) def, c.reloptions from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relname in ('pending_payment_releases','urgent_quote_requests','movers_with_privacy','nearby_mission_opportunities','admin_contracts_view','quote_requests_with_counts','quote_requests_with_privacy')) x;
select json_agg(x) from (select column_name,data_type from information_schema.columns where table_name='notification_queue') x;
select json_agg(x) from (select grantee,privilege_type from information_schema.role_table_grants where table_name='notification_queue') x;
select count(*) from public.notification_queue;
select json_agg(x) from (select tablename, count(*) n from pg_policies where schemaname='public' and (qual ~ 'auth\.(uid|role|jwt)\(\)' or with_check ~ 'auth\.(uid|role|jwt)\(\)') group by 1) x;
