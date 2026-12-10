-- Private relationship only: never copy titles, URLs, or public book contents.
create table if not exists public.book_ownership (
 book_id text primary key check(book_id ~ '^[a-z0-9-]{1,100}$'),
 user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
alter table public.book_ownership enable row level security;
revoke all on public.book_ownership from public, anon, authenticated;
grant select on public.book_ownership to authenticated;
grant select, insert, update, delete on public.book_ownership to service_role;
create policy book_ownership_read_self on public.book_ownership for select to authenticated using ((select auth.uid())=user_id);
insert into public.book_ownership(book_id,user_id,created_at)
select id,owner_id,created_at from public.story_books where owner_id is not null
on conflict(book_id) do nothing;
