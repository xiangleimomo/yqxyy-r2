begin;

create schema story_access_private;
revoke all on schema story_access_private from public, anon, authenticated;

create table story_access_private.permissions (
  email text primary key check (email = lower(btrim(email)) and length(email) <= 254),
  account_id uuid references auth.users(id) on delete set null,
  enabled boolean not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table story_access_private.permissions enable row level security;
revoke all on story_access_private.permissions from public, anon, authenticated;

-- NULL means this account has no override: consult the pre-existing deployment list.
-- FALSE explicitly removes access, including any legacy list entry.
create function public.story_access_decision()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case
    when not exists (
      select 1 from auth.users u where u.id = auth.uid()
        and not coalesce(u.is_anonymous, false) and u.email_confirmed_at is not null
    ) then false
    else (
      select p.enabled and (p.account_id is not distinct from u.id)
      from auth.users u join story_access_private.permissions p on p.email = lower(btrim(u.email))
      where u.id = auth.uid()
    )
  end
$$;
revoke all on function public.story_access_decision() from public, anon, authenticated;
grant execute on function public.story_access_decision() to authenticated;

create function public.story_access_manage(p_action text, p_email text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  addr text := lower(btrim(p_email));
  target uuid;
begin
  if not exists (
    select 1 from auth.users u where u.id = caller
      and not coalesce(u.is_anonymous, false)
      and (u.raw_app_meta_data -> 'site_admin') = 'true'::jsonb
  ) then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  if p_action = 'list' then
    return coalesce((
      select jsonb_agg(
        jsonb_build_object('email', p.email, 'enabled',
          p.enabled and exists (
            select 1 from auth.users u where u.id = p.account_id
              and lower(btrim(u.email)) = p.email
              and u.email_confirmed_at is not null and not coalesce(u.is_anonymous, false)
          ), 'updated_at', p.updated_at)
        order by p.email
      ) from story_access_private.permissions p
    ), '[]'::jsonb);
  end if;

  if p_action is null or p_action not in ('grant', 'revoke') or
     addr is null or length(addr) > 254 or addr !~ '^[^[:space:]@,]+@[^[:space:]@,]+[.][^[:space:]@,]+$' then
    raise exception 'Invalid action or email' using errcode = '22023';
  end if;

  -- Match only a single verified account. A grant never creates a user, and
  -- cannot carry over to a new account if the original account is deleted.
  if p_action = 'grant' then
    select u.id into strict target from auth.users u
      where lower(btrim(u.email)) = addr and u.email_confirmed_at is not null
        and not coalesce(u.is_anonymous, false);
  end if;

  insert into story_access_private.permissions (email, account_id, enabled, updated_by, updated_at)
    values (addr, target, p_action = 'grant', caller, now())
  on conflict (email) do update set account_id = excluded.account_id, enabled = excluded.enabled,
    updated_by = excluded.updated_by, updated_at = excluded.updated_at;

  return jsonb_build_object('email', addr, 'enabled', p_action = 'grant');
exception
  when no_data_found or too_many_rows then
    raise exception 'No single verified account for this email' using errcode = 'P0002';
end
$$;
revoke all on function public.story_access_manage(text, text) from public, anon, authenticated;
grant execute on function public.story_access_manage(text, text) to authenticated;

commit;
