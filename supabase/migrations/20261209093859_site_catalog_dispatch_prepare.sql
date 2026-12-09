create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
create function site_catalog_internal.dispatch() returns bigint language plpgsql security invoker set search_path='' as $$
declare req bigint;
begin
 if exists(select 1 from site_catalog_internal.queue where lease_until>now()) or not exists(select 1 from site_catalog_internal.queue where revision>published_revision and due_at<=now()) then return null; end if;
 select net.http_post(url:='https://aswyecjfjayvrlijmwzl.supabase.co/functions/v1/site-catalog-publisher',headers:=jsonb_build_object('Content-Type','application/json','x-catalog-worker',token),body:='{}'::jsonb,timeout_milliseconds:=100000) into req from site_catalog_internal.worker where singleton;
 return req;
end $$;
revoke all on function site_catalog_internal.dispatch() from public,anon,authenticated;
