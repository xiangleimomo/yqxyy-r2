create table site_r2_internal.requests(ticket text primary key,payload jsonb not null,expires_at timestamptz not null);
alter table site_r2_internal.requests enable row level security;
revoke all on site_r2_internal.requests from public,anon,authenticated;
grant select,delete on site_r2_internal.requests to service_role;
create function public.site_r2_resource_claim(p_ticket text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare payload_value jsonb;
begin
 delete from site_r2_internal.requests where ticket=p_ticket and expires_at>now() returning payload into payload_value;
 return payload_value;
end $$;
revoke all on function public.site_r2_resource_claim(text) from public,anon,authenticated;
grant execute on function public.site_r2_resource_claim(text) to service_role;
create or replace function site_r2_internal.request(p_body jsonb) returns bigint language plpgsql security invoker set search_path='' as $$
declare req bigint; t text;
begin
 if jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text)>1400000 then raise exception 'invalid R2 request'; end if;
 delete from site_r2_internal.requests where expires_at<=now();
 t:=encode(extensions.gen_random_bytes(32),'hex');
 insert into site_r2_internal.requests(ticket,payload,expires_at) values(t,p_body,now()+interval '2 minutes');
 select net.http_post(url:='https://aswyecjfjayvrlijmwzl.supabase.co/functions/v1/site-r2-resource',headers:=jsonb_build_object('Content-Type','application/json','x-r2-resource-worker',t),body:='{}'::jsonb,timeout_milliseconds:=100000) into req;
 return req;
end $$;
revoke all on function site_r2_internal.request(jsonb) from public,anon,authenticated;
revoke execute on function public.site_r2_resource_authorize(text) from service_role;
update site_r2_internal.worker set token=encode(extensions.gen_random_bytes(32),'hex');
-- Older catalogue dispatcher is not scheduled. Rotate its test token before future rollout.
update site_catalog_internal.worker set token=encode(extensions.gen_random_bytes(32),'hex');
