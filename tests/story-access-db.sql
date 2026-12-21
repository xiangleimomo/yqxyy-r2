-- Run only in an empty disposable PostgreSQL or PGlite database.
create role anon;
create role authenticated;
create schema auth;
create table auth.users (
  id uuid primary key, email text, email_confirmed_at timestamptz,
  is_anonymous boolean default false, raw_app_meta_data jsonb default '{}'
);
create function auth.uid() returns uuid language sql as
$$ select nullif(current_setting('test.story_user',true),'')::uuid $$;
-- migration-under-test
insert into auth.users (id,email,email_confirmed_at,is_anonymous,raw_app_meta_data) values
  ('10000000-0000-0000-0000-000000000001','admin@example.test',now(),false,'{"site_admin":true}'),
  ('10000000-0000-0000-0000-000000000002','student@example.test',now(),false,'{}'),
  ('10000000-0000-0000-0000-000000000003','unverified@example.test',null,false,'{}');

set role anon;
do $$ begin
  begin perform public.story_access_decision(); raise exception 'guest unexpectedly authorized';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated;
select set_config('test.story_user','10000000-0000-0000-0000-000000000002',false);
do $$ begin
  if public.story_access_decision() is not null then raise exception 'missing override should be NULL'; end if;
  begin perform public.story_access_manage('list'); raise exception 'non-admin listed users';
  exception when insufficient_privilege then null; end;
  begin perform public.story_access_manage('grant','student@example.test'); raise exception 'non-admin granted permission';
  exception when insufficient_privilege then null; end;
  begin perform email from story_access_private.permissions; raise exception 'private table exposed';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('test.story_user','10000000-0000-0000-0000-000000000001',false);
do $$ begin
  if (public.story_access_manage('grant',' STUDENT@example.test ') -> 'enabled') <> 'true'::jsonb then
    raise exception 'verified student not granted';
  end if;
  begin perform public.story_access_manage('grant','unverified@example.test'); raise exception 'granted unverified account';
  exception when no_data_found then null; end;
end $$;
select set_config('test.story_user','10000000-0000-0000-0000-000000000002',false);
do $$ begin
  if public.story_access_decision() is distinct from true then raise exception 'grant not effective'; end if;
end $$;
reset role;
delete from auth.users where id = '10000000-0000-0000-0000-000000000002';
insert into auth.users (id,email,email_confirmed_at) values
  ('10000000-0000-0000-0000-000000000004','student@example.test',now());
set role authenticated;
select set_config('test.story_user','10000000-0000-0000-0000-000000000004',false);
do $$ begin
  if public.story_access_decision() is distinct from false then raise exception 'recycled account inherited grant'; end if;
end $$;
select set_config('test.story_user','10000000-0000-0000-0000-000000000001',false);
select public.story_access_manage('grant','student@example.test');
select public.story_access_manage('revoke','student@example.test');
do $$ begin
  if (public.story_access_manage('list') -> 0 -> 'enabled') is distinct from 'false'::jsonb then
    raise exception 'revocation missing from admin list';
  end if;
end $$;
select set_config('test.story_user','10000000-0000-0000-0000-000000000004',false);
do $$ begin
  if public.story_access_decision() is distinct from false then raise exception 'revoke not effective'; end if;
end $$;
reset role;
