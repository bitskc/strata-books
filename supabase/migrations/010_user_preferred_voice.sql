alter table public.users
  add column if not exists preferred_voice varchar(30) not null default 'adam';

update public.users
set preferred_voice = 'adam'
where preferred_voice is null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'users_preferred_voice_check'
  ) then
    alter table public.users
      add constraint users_preferred_voice_check
      check (preferred_voice in ('adam', 'rachel', 'bella'));
  end if;
end;
$$;