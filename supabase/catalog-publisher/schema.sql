-- Staged public catalogue publisher. Existing public and admin readers are not modified.
create schema if not exists site_catalog_internal;
revoke all on schema site_catalog_internal from public, anon, authenticated;
grant usage on schema site_catalog_internal to service_role;
create table site_catalog_internal.queue (
  group_name text primary key check(group_name in ('movies-animated','movies-kids','movies-documentary','movies-animation','books','magazines','video-study-legacy','playback-config')),
  revision bigint not null default 1,
  published_revision bigint not null default 0,
  due_at timestamptz not null default now(),
  lease uuid,
  lease_until timestamptz,
  version text,
  last_error text,
  published_at timestamptz
);
create table site_catalog_internal.worker (singleton boolean primary key default true check(singleton), token text not null);
insert into site_catalog_internal.worker(token) values (encode(extensions.gen_random_bytes(32),'hex'));
alter table site_catalog_internal.queue enable row level security;
alter table site_catalog_internal.worker enable row level security;
revoke all on all tables in schema site_catalog_internal from public, anon, authenticated;
grant select, update on site_catalog_internal.queue to service_role;
grant select on site_catalog_internal.worker to service_role;

create function site_catalog_internal.dirty(p_group text) returns void language sql set search_path='' as $$
 insert into site_catalog_internal.queue(group_name,due_at) values(p_group,now()+interval '60 seconds')
 on conflict(group_name) do update set revision=site_catalog_internal.queue.revision+1,due_at=now()+interval '60 seconds';
$$;
revoke all on function site_catalog_internal.dirty(text) from public, anon, authenticated;

-- Only statement-level triggers: one batch import does not produce one HTTP call per row.
create function site_catalog_internal.mark_movie() returns trigger language plpgsql security definer set search_path='' as $$
declare c text;
begin
 if TG_OP='INSERT' then
  for c in select distinct category from new_rows loop perform site_catalog_internal.dirty('movies-'||c); end loop;
 elsif TG_OP='DELETE' then
  for c in select distinct category from old_rows loop perform site_catalog_internal.dirty('movies-'||c); end loop;
 else
  for c in select category from new_rows union select category from old_rows loop perform site_catalog_internal.dirty('movies-'||c); end loop;
 end if;
 return null;
end $$;
revoke all on function site_catalog_internal.mark_movie() from public, anon, authenticated;
create trigger site_catalog_movies_insert after insert on public.movie_library referencing new table as new_rows for each statement execute function site_catalog_internal.mark_movie();
create trigger site_catalog_movies_update after update on public.movie_library referencing old table as old_rows new table as new_rows for each statement execute function site_catalog_internal.mark_movie();
create trigger site_catalog_movies_delete after delete on public.movie_library referencing old table as old_rows for each statement execute function site_catalog_internal.mark_movie();

create function site_catalog_internal.mark_other() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if TG_TABLE_NAME in ('story_books','story_book_shelf') then
  perform site_catalog_internal.dirty('books'); perform site_catalog_internal.dirty('magazines');
 elsif TG_TABLE_NAME='video_study_catalog' then perform site_catalog_internal.dirty('video-study-legacy');
 elsif TG_TABLE_NAME in ('movie_source_providers','movie_direct_rule') then perform site_catalog_internal.dirty('playback-config');
 end if;
 return null;
end $$;
revoke all on function site_catalog_internal.mark_other() from public, anon, authenticated;
create trigger site_catalog_books_change after insert or update or delete on public.story_books for each statement execute function site_catalog_internal.mark_other();
create trigger site_catalog_shelf_change after insert or update or delete on public.story_book_shelf for each statement execute function site_catalog_internal.mark_other();
create trigger site_catalog_legacy_change after insert or update or delete on public.video_study_catalog for each statement execute function site_catalog_internal.mark_other();
create trigger site_catalog_providers_change after insert or update or delete on public.movie_source_providers for each statement execute function site_catalog_internal.mark_other();
create trigger site_catalog_rule_change after insert or update or delete on public.movie_direct_rule for each statement execute function site_catalog_internal.mark_other();

create function public.site_catalog_claim(p_token text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare j site_catalog_internal.queue%rowtype;
begin
 if not exists(select 1 from site_catalog_internal.worker where token=p_token) then return '{"denied":true}'::jsonb; end if;
 -- Single active lease: do not allow two publishers to overwrite the same public object.
 perform pg_advisory_xact_lock(38162917);
 if exists(select 1 from site_catalog_internal.queue where lease_until>now()) then return null; end if;
 select * into j from site_catalog_internal.queue where revision>published_revision and due_at<=now() order by due_at,group_name limit 1 for update skip locked;
 if not found then return null; end if;
 update site_catalog_internal.queue set lease=gen_random_uuid(),lease_until=now()+interval '5 minutes' where group_name=j.group_name returning * into j;
 return jsonb_build_object('group',j.group_name,'revision',j.revision,'lease',j.lease);
end $$;

create function public.site_catalog_export(p_group text,p_lease uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if not exists(select 1 from site_catalog_internal.queue where group_name=p_group and lease=p_lease and lease_until>now()) then raise exception 'invalid lease'; end if;
 if p_group in ('movies-animated','movies-kids','movies-documentary','movies-animation') then
  select coalesce(jsonb_agg(to_jsonb(t) order by t.sort_order,t.id),'[]'::jsonb) into result from
  (select id,category,media_type,tmdb_id,title,title_zh,year,poster_url,season_number,episode_number,sort_order,episode_count from public.movie_library_catalog where category=substring(p_group from 8) and published=true)t;
 elsif p_group in ('books','magazines') then
  -- Preserve shelf tombstones for bundled R2 titles; do not export user/account IDs.
  select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(t) order by t.updated_at,t.id) from
  (select id,title,title_zh,level,description,source_url,cover_url,updated_at,uploader_nickname,audio_url,video_url,content_kind from public.story_books b where content_kind=case when p_group='books' then 'book' else 'magazine' end and not exists(select 1 from public.story_book_shelf s where s.id=b.id and s.deleted))t),'[]'::jsonb),
  'shelf',coalesce((select jsonb_agg(jsonb_build_object('id',id,'deleted',deleted,'sort_order',sort_order) order by id) from public.story_book_shelf),'[]'::jsonb)) into result;
 elsif p_group='video-study-legacy' then
  -- Do not touch the existing Actions-owned catalog-v2.json.
  select coalesce(jsonb_agg(to_jsonb(t) order by t.sort_order,t.id),'[]'::jsonb) into result from
  (select id,title_zh,title_en,category,cefr,cover_url,course_path,duration_seconds,sort_order,featured,status,published_at,updated_at from public.video_study_catalog where status='published')t;
 elsif p_group='playback-config' then
  select jsonb_build_object('providers',coalesce((select jsonb_agg(to_jsonb(t) order by t.sort_order,t.id) from (select id,name,movie_url,tv_url,enabled,sort_order from public.movie_source_providers where enabled)t),'[]'::jsonb),
  'directRule',(select to_jsonb(t) from(select id,movie_url,tv_url,enabled,updated_at from public.movie_direct_rule where id=1)t)) into result;
 else raise exception 'invalid group';
 end if;
 return result;
end $$;

create function public.site_catalog_finish(p_group text,p_lease uuid,p_revision bigint,p_version text,p_error text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update site_catalog_internal.queue set published_revision=case when p_error is null then p_revision else published_revision end,
 version=case when p_error is null then p_version else version end,
 published_at=case when p_error is null then now() else published_at end,
 last_error=p_error,lease=null,lease_until=null,
 due_at=case when p_error is not null then greatest(due_at,now()+interval '5 minutes') else due_at end
 where group_name=p_group and lease=p_lease and lease_until>now() and p_revision<=revision;
 return found;
end $$;
revoke all on function public.site_catalog_claim(text),public.site_catalog_export(text,uuid),public.site_catalog_finish(text,uuid,bigint,text,text) from public,anon,authenticated;
grant execute on function public.site_catalog_claim(text),public.site_catalog_export(text,uuid),public.site_catalog_finish(text,uuid,bigint,text,text) to service_role;

-- Start all snapshots dirty, but leave dispatch disabled until the worker is deployed and verified.
insert into site_catalog_internal.queue(group_name) select unnest(array['movies-animated','movies-kids','movies-documentary','movies-animation','books','magazines','video-study-legacy','playback-config']);
