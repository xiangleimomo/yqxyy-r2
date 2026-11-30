-- Already applied to hosted Supabase as 20261130145911_movie_dynamic_direct_rule.
create table if not exists public.movie_direct_rule (
 id integer primary key check (id=1),
 movie_url text not null check (char_length(movie_url) between 20 and 2048 and movie_url ~ '^https://[^/@{}[:space:]]+/' and position('{tmdbId}' in movie_url)>0 and movie_url !~ '[[:space:][:cntrl:]]' and movie_url ~* '[.](m3u8|mp4)([?#].*)?$'),
 tv_url text not null check (char_length(tv_url) between 20 and 2048 and tv_url ~ '^https://[^/@{}[:space:]]+/' and position('{tmdbId}' in tv_url)>0 and position('{seasonNumber}' in tv_url)>0 and position('{episodeNumber}' in tv_url)>0 and tv_url !~ '[[:space:][:cntrl:]]' and tv_url ~* '[.](m3u8|mp4)([?#].*)?$'),
 enabled boolean not null default true,
 updated_at timestamptz not null default now()
);
alter table public.movie_direct_rule enable row level security;
revoke all on public.movie_direct_rule from public,anon,authenticated;
grant select on public.movie_direct_rule to anon,authenticated;
grant update on public.movie_direct_rule to authenticated;
create policy "movie_direct_rule_read" on public.movie_direct_rule for select to anon,authenticated using (true);
create policy "movie_direct_rule_admin_update" on public.movie_direct_rule for update to authenticated
using ((select auth.jwt()->'app_metadata'->>'site_admin')='true')
with check ((select auth.jwt()->'app_metadata'->>'site_admin')='true');
insert into public.movie_direct_rule(id,movie_url,tv_url) values (1,'https://api.obj3.top/hls/movie/{tmdbId}/master.m3u8','https://api.obj3.top/hls/tv/{tmdbId}/{seasonNumber}/{episodeNumber}/master.m3u8') on conflict(id) do nothing;
