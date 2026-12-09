-- Applied migration 20261209000734: source task registry, admin-only.
create table if not exists public.video_study_source_tasks (
 task_id text primary key check(task_id ~ '^[a-f0-9]{64}$'),
 course_id text not null check(course_id ~ '^vs-[a-z0-9_-]{1,97}$'),
 title_zh text not null check(length(title_zh) between 1 and 180),
 source_url text not null check(source_url ~ '^https://u\.pone\.rs/[A-Za-z0-9_-]+\.(json|txt)$'),
 source_sha256 text not null check(source_sha256 ~ '^[a-f0-9]{64}$'),
 en_count integer not null check(en_count between 1 and 20000),
 zh_count integer not null check(zh_count between 0 and 20000),
 stage text not null default 'pending' check(stage in ('pending','authoring','queued','failed','published')),
 note text not null default '' check(length(note)<=1000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.video_study_source_tasks enable row level security;
revoke all on public.video_study_source_tasks from anon,authenticated;
grant select,insert,update on public.video_study_source_tasks to authenticated;
create policy video_source_admin_select on public.video_study_source_tasks for select to authenticated using ((select auth.jwt()->'app_metadata'->>'site_admin')='true');
create policy video_source_admin_insert on public.video_study_source_tasks for insert to authenticated with check ((select auth.jwt()->'app_metadata'->>'site_admin')='true');
create policy video_source_admin_update on public.video_study_source_tasks for update to authenticated using ((select auth.jwt()->'app_metadata'->>'site_admin')='true') with check ((select auth.jwt()->'app_metadata'->>'site_admin')='true');
