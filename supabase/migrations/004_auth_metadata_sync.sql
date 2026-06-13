-- Keep auth metadata and public.users aligned for middleware gating.

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_tier public.tier;
  v_is_admin boolean;
  v_name text;
begin
  v_tier := case
    when new.raw_user_meta_data ? 'tier'
      and (new.raw_user_meta_data ->> 'tier') in ('free', 'pro')
    then (new.raw_user_meta_data ->> 'tier')::public.tier
    else 'free'::public.tier
  end;

  v_is_admin := case
    when coalesce(new.raw_app_meta_data ->> 'isAdmin', '') in ('true', 'false')
      then (new.raw_app_meta_data ->> 'isAdmin')::boolean
    when coalesce(new.raw_user_meta_data ->> 'isAdmin', '') in ('true', 'false')
      then (new.raw_user_meta_data ->> 'isAdmin')::boolean
    else false
  end;

  v_name := coalesce(new.raw_user_meta_data ->> 'name', null);

  insert into public.users (auth_id, email, name, tier, is_admin)
  values (new.id, new.email, v_name, v_tier, v_is_admin)
  on conflict (auth_id)
  do update set
    email = excluded.email,
    name = coalesce(excluded.name, public.users.name),
    tier = excluded.tier,
    is_admin = excluded.is_admin,
    updated_at = now();

  return new;
end;
$$;

create or replace function public.sync_auth_metadata_from_public_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.auth_id is null then
    return new;
  end if;

  update auth.users
  set
    raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
      || jsonb_build_object(
        'tier', new.tier::text,
        'isAdmin', new.is_admin,
        'name', coalesce(new.name, raw_user_meta_data ->> 'name')
      ),
    raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
      || jsonb_build_object('isAdmin', new.is_admin)
  where id = new.auth_id;

  return new;
end;
$$;

drop trigger if exists on_public_user_synced_to_auth on public.users;

create trigger on_public_user_synced_to_auth
  after insert or update of tier, is_admin, name on public.users
  for each row execute procedure public.sync_auth_metadata_from_public_user();

-- Backfill: create public.users rows for any auth.users missing one.
insert into public.users (auth_id, email, name, tier, is_admin)
select
  au.id,
  au.email,
  coalesce(au.raw_user_meta_data ->> 'name', null),
  coalesce(
    nullif(au.raw_user_meta_data ->> 'tier', '')::public.tier,
    'free'::public.tier
  ),
  coalesce(
    (au.raw_app_meta_data ->> 'isAdmin')::boolean,
    false
  )
from auth.users au
where not exists (
  select 1 from public.users pu where pu.auth_id = au.id
)
on conflict (auth_id) do nothing;

-- Backfill metadata for existing users after introducing this sync.
update public.users
set updated_at = now()
where auth_id is not null;