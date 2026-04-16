create table if not exists public.chat_threads (
  id serial primary key,
  user_id integer not null references public.users(id) on delete cascade,
  book_id integer references public.books(id) on delete set null,
  episode_id integer references public.episodes(id) on delete set null,
  title varchar(255) not null,
  created_at timestamp not null default now(),
  updated_at timestamp not null default now()
);

create table if not exists public.chat_messages (
  id serial primary key,
  thread_id integer not null references public.chat_threads(id) on delete cascade,
  user_id integer not null references public.users(id) on delete cascade,
  episode_id integer references public.episodes(id) on delete set null,
  role varchar(20) not null,
  content text not null,
  created_at timestamp not null default now()
);

create index if not exists idx_chat_threads_user_id on public.chat_threads(user_id);
create index if not exists idx_chat_threads_episode_id on public.chat_threads(episode_id);
create index if not exists idx_chat_messages_thread_id on public.chat_messages(thread_id);
