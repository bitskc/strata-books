create table if not exists public.highlights (
  id serial primary key,
  user_id integer not null references public.users(id) on delete cascade,
  book_id integer not null references public.books(id) on delete cascade,
  episode_id integer not null references public.episodes(id) on delete cascade,
  position_seconds integer not null,
  text_snippet text not null,
  annotation text,
  created_at timestamp not null default now(),
  updated_at timestamp not null default now()
);

create index if not exists idx_highlights_user_id on public.highlights(user_id);
create index if not exists idx_highlights_episode_id on public.highlights(episode_id);
