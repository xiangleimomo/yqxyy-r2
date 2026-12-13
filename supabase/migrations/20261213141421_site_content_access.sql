create table public.site_content_access (
 id smallint primary key check (id=1),
 story_series jsonb not null check (jsonb_typeof(story_series)='array'),
 animated_movies jsonb not null check (jsonb_typeof(animated_movies)='array'),
 documentaries jsonb not null check (jsonb_typeof(documentaries)='array'),
 kids_names text[] not null,
 kids_limit integer not null check (kids_limit between 0 and 100),
 books_limit integer not null check (books_limit between 0 and 100),
 magazines_limit integer not null check (magazines_limit between 0 and 100),
 study_limit integer not null check (study_limit between 0 and 100)
);
alter table public.site_content_access enable row level security;
revoke all on table public.site_content_access from public, anon, authenticated;
grant select on table public.site_content_access to anon, authenticated;
grant update (story_series, animated_movies, documentaries, kids_names, kids_limit, books_limit, magazines_limit, study_limit) on table public.site_content_access to authenticated;
create policy "Read public content rules" on public.site_content_access for select to anon, authenticated using (true);
create policy "Only site admins change content rules" on public.site_content_access for update to authenticated
using ((select auth.jwt()->'app_metadata'->'site_admin')='true'::jsonb and (select auth.uid()) is not null)
with check ((select auth.jwt()->'app_metadata'->'site_admin')='true'::jsonb and (select auth.uid()) is not null);
insert into public.site_content_access (id, story_series, animated_movies, documentaries, kids_names, kids_limit, books_limit, magazines_limit, study_limit) values
(1,'[["three-kingdoms","三国演义"],["journey-to-the-west","西游记"],["little-fox-rocket-girl-fs0065","火箭女孩"],["little-fox-rocket-girl-s-journey-to-the-west-fs0110","火箭女孩西游记"]]'::jsonb,
'[["dragon-1"],["kung-fu-panda-1"],["zootopia-1"],["despicable-me-1"]]'::jsonb,
'[["tmdb-tv-13579","蓝色星球"],["tmdb-tv-74313","蓝色星球2"],["tmdb-tv-208929","蓝色星球3"],["tmdb-tv-1044","地球"]]'::jsonb,
array['海绵宝宝','SpongeBob','布鲁伊','Bluey','小猪佩奇','Peppa Pig','汪汪队','PAW Patrol'],4,4,4,3);
comment on table public.site_content_access is 'Public client content visibility policy, not an R2 authorization boundary. Signed-in users have full content visibility under current product rules.';
