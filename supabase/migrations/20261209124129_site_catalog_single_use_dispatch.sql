-- Catalogue scheduler uses one-time tickets rather than long-lived secrets in pg_net.
create table site_catalog_internal.dispatch_tickets (
 ticket text primary key,
 expires_at timestamptz not null
);
alter table site_catalog_internal.dispatch_tickets enable row level security;
revoke all on site_catalog_internal.dispatch_tickets from public, anon, authenticated;
grant select, delete on site_catalog_internal.dispatch_tickets to service_role;

create or replace function public.site_catalog_claim(p_token text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare j site_catalog_internal.queue%rowtype;
begin
 perform pg_advisory_xact_lock(38162917);
 delete from site_catalog_internal.dispatch_tickets where ticket=p_token and expires_at>now();
 if not found then return '{"denied":true}'::jsonb; end if;
 if exists(select 1 from site_catalog_internal.queue where lease_until>now()) then return null; end if;
 select * into j from site_catalog_internal.queue where revision>published_revision and due_at<=now() order by due_at,group_name limit 1 for update skip locked;
 if not found then return null; end if;
 update site_catalog_internal.queue set lease=gen_random_uuid(),lease_until=now()+interval '5 minutes' where group_name=j.group_name returning * into j;
 return jsonb_build_object('group',j.group_name,'revision',j.revision,'lease',j.lease);
end $$;
revoke all on function public.site_catalog_claim(text) from public,anon,authenticated;
grant execute on function public.site_catalog_claim(text) to service_role;

create or replace function site_catalog_internal.dispatch() returns bigint
language plpgsql security invoker set search_path='' as $$
declare req bigint; ticket_value text;
begin
 perform pg_advisory_xact_lock(38162917);
 delete from site_catalog_internal.dispatch_tickets where expires_at<=now();
 if exists(select 1 from site_catalog_internal.dispatch_tickets)
 or exists(select 1 from site_catalog_internal.queue where lease_until>now())
 or not exists(select 1 from site_catalog_internal.queue where revision>published_revision and due_at<=now()) then return null; end if;
 ticket_value:=encode(extensions.gen_random_bytes(32),'hex');
 insert into site_catalog_internal.dispatch_tickets(ticket,expires_at) values(ticket_value,now()+interval '2 minutes');
 select net.http_post(url:='https://aswyecjfjayvrlijmwzl.supabase.co/functions/v1/site-catalog-publisher',headers:=jsonb_build_object('Content-Type','application/json','x-catalog-worker',ticket_value),body:='{}'::jsonb,timeout_milliseconds:=100000) into req;
 return req;
end $$;
revoke all on function site_catalog_internal.dispatch() from public,anon,authenticated;
-- Retire the old static authorization value. Keep its private table for compatibility.
update site_catalog_internal.worker set token=encode(extensions.gen_random_bytes(32),'hex');
