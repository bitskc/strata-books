create type public.tier as enum ('free', 'pro');
create type public.pipeline_status as enum ('pending', 'running', 'done', 'error');

create table if not exists public.users (
  id serial primary key,
  auth_id uuid unique,
  email varchar(255) not null unique,
  password_hash text,
  name varchar(255),
  tier public.tier not null default 'free',
  is_admin boolean not null default false,
  streak_days integer not null default 0,
  last_active_date timestamp,
  created_at timestamp not null default now(),
  updated_at timestamp not null default now()
);

create table if not exists public.books (
  id serial primary key,
  slug varchar(255) not null unique,
  title text not null,
  author varchar(255) not null,
  gutenberg_url text,
  gutenberg_id varchar(50),
  description text,
  cover_image_url text,
  raw_text text,
  processing_stage varchar(100),
  status varchar(50) not null default 'processing',
  is_sleep_rated boolean not null default false,
  total_episodes integer not null default 0,
  created_at timestamp not null default now(),
  updated_at timestamp not null default now()
);

create table if not exists public.episodes (
  id serial primary key,
  book_id integer not null references public.books(id) on delete cascade,
  slug varchar(255) not null,
  title text not null,
  episode_number integer not null,
  chapter_ref varchar(255),
  duration_seconds integer,
  audio_url_full text,
  audio_url_narration text,
  audio_url_atmosphere text,
  audio_url_standard text,
  audio_url_essentials text,
  audio_url_highlights text,
  transcript text,
  transcript_standard text,
  transcript_essentials text,
  transcript_highlights text,
  commentary text,
  scene_mood varchar(100),
  atmosphere_prompt text,
  segment_type varchar(100),
  must_read boolean not null default false,
  most_quoted_passages text,
  characters text,
  published_at timestamp,
  status varchar(50) not null default 'pending',
  created_at timestamp not null default now(),
  updated_at timestamp not null default now()
);

create table if not exists public.pipeline_jobs (
  id serial primary key,
  book_id integer not null references public.books(id) on delete cascade,
  status public.pipeline_status not null default 'pending',
  current_step varchar(100),
  steps_log jsonb not null default '[]'::jsonb,
  total_episodes integer not null default 0,
  episodes_done integer not null default 0,
  error_message text,
  started_at timestamp,
  completed_at timestamp,
  created_at timestamp not null default now(),
  updated_at timestamp not null default now()
);

create table if not exists public.user_progress (
  id serial primary key,
  user_id integer not null references public.users(id) on delete cascade,
  book_id integer not null references public.books(id) on delete cascade,
  episode_id integer not null references public.episodes(id) on delete cascade,
  position_seconds integer not null default 0,
  completed boolean not null default false,
  sleep_position integer,
  updated_at timestamp not null default now()
);

create table if not exists public.notes (
  id serial primary key,
  user_id integer not null references public.users(id) on delete cascade,
  book_id integer not null references public.books(id) on delete cascade,
  episode_id integer not null references public.episodes(id) on delete cascade,
  position_seconds integer not null,
  text_snippet text,
  annotation text,
  created_at timestamp not null default now(),
  updated_at timestamp not null default now()
);

create index if not exists idx_episodes_book_id on public.episodes(book_id);
create index if not exists idx_pipeline_jobs_book_id on public.pipeline_jobs(book_id);
create index if not exists idx_user_progress_user_id on public.user_progress(user_id);
create index if not exists idx_user_progress_episode_id on public.user_progress(episode_id);
create index if not exists idx_notes_user_id on public.notes(user_id);
create index if not exists idx_notes_episode_id on public.notes(episode_id);
