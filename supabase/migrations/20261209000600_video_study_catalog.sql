create table if not exists public.video_study_catalog (
 id text primary key check(id ~ '^[a-z0-9_-]{1,100}$'),
 title_zh text not null check(length(title_zh) between 1 and 180),
 title_en text not null default '' check(length(title_en)<=180),
 category text not null check(category in ('英语学习','影视片段','动画','知识科普','日常英语')),
 cefr text not null check(cefr in ('A1','A2','B1','B2','C1','C2')),
 cover_url text not null default '' check(length(cover_url)<=2000 and (cover_url='' or cover_url ~ '^https://' or cover_url ~ '^/data/')),
 course_path text not null check(course_path ~ '^/data/video-study/[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*\.json$'),
 duration_seconds integer not null default 0 check(duration_seconds between 0 and 86400),
 sort_order integer not null default 0 check(sort_order between 0 and 99999),
 featured boolean not null default false,
 status text not null default 'draft' check(status in ('draft','published','offline')),
 published_at timestamptz,
 updated_at timestamptz not null default now()
);
alter table public.video_study_catalog enable row level security;
revoke all on public.video_study_catalog from anon, authenticated;
grant select on public.video_study_catalog to anon, authenticated;
grant insert, update on public.video_study_catalog to authenticated;
create policy video_catalog_public on public.video_study_catalog for select to anon,authenticated using (status='published');
create policy video_catalog_admin_select on public.video_study_catalog for select to authenticated using ((select auth.jwt()->'app_metadata'->>'site_admin')='true');
create policy video_catalog_admin_insert on public.video_study_catalog for insert to authenticated with check ((select auth.jwt()->'app_metadata'->>'site_admin')='true');
create policy video_catalog_admin_update on public.video_study_catalog for update to authenticated using ((select auth.jwt()->'app_metadata'->>'site_admin')='true') with check ((select auth.jwt()->'app_metadata'->>'site_admin')='true');
