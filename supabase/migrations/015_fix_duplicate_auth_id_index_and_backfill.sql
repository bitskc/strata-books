-- GH5: Drop duplicate unique index on auth_id.
-- 000_initial_schema.sql already has `auth_id uuid unique` (creates a constraint + index).
-- 002_users_auth_id.sql added a second unique index on the same column — redundant.
drop index if exists users_auth_id_unique_idx;

-- GH6: Backfill missing public.users rows for any auth.users records
-- that were created before the trigger was installed.
insert into public.users (auth_id, email, name, tier, is_admin)
select
  a.id,
  a.email,
  coalesce(a.raw_user_meta_data ->> 'name', null),
  coalesce(
    case
      when (a.raw_user_meta_data ->> 'tier') in ('free', 'pro')
      then (a.raw_user_meta_data ->> 'tier')::public.tier
    end,
    'free'::public.tier
  ),
  coalesce(
    (a.raw_app_meta_data ->> 'isAdmin')::boolean,
    false
  )
from auth.users a
left join public.users u on u.auth_id = a.id
where u.id is null;
