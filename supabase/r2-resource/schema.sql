create schema site_r2_internal;
revoke all on schema site_r2_internal from public,anon,authenticated;
grant usage on schema site_r2_internal to service_role;
create table site_r2_internal.worker(singleton boolean primary key default true check(singleton),token text not null);
insert into site_r2_internal.worker(token) values(encode(extensions.gen_random_bytes(32),'hex'));
alter table site_r2_internal.worker enable row level security;
revoke all on site_r2_internal.worker from public,anon,authenticated;
grant select on site_r2_internal.worker to service_role;
create function public.site_r2_resource_authorize(p_token text) returns boolean language sql security invoker set search_path='' as $$
 select exists(select 1 from site_r2_internal.worker where token=p_token)
$$;
revoke all on function public.site_r2_resource_authorize(text) from public,anon,authenticated;
grant execute on function public.site_r2_resource_authorize(text) to service_role;
create function site_r2_internal.request(p_body jsonb) returns bigint language plpgsql security invoker set search_path='' as $$
declare req bigint;
begin
 if jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text)>1400000 then raise exception 'invalid R2 request'; end if;
 select net.http_post(url:='https://aswyecjfjayvrlijmwzl.supabase.co/functions/v1/site-r2-resource',headers:=jsonb_build_object('Content-Type','application/json','x-r2-resource-worker',token),body:=p_body,timeout_milliseconds:=100000) into req from site_r2_internal.worker where singleton;
 return req;
end $$;
revoke all on function site_r2_internal.request(jsonb) from public,anon,authenticated;
-- SQL connector's project administrator invokes request; never expose it as a public RPC.
