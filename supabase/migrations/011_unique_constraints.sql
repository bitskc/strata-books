-- ARCH-2: Unique constraint on user_progress(user_id, book_id, episode_id)
-- Prevents duplicate progress rows and enables reliable upserts.
ALTER TABLE public.user_progress
  ADD CONSTRAINT user_progress_user_book_episode_key
  UNIQUE (user_id, book_id, episode_id);

-- ARCH-3: Unique constraint on episodes(book_id, episode_number)
-- Prevents duplicate episode numbers per book and enables safe re-runs.
ALTER TABLE public.episodes
  ADD CONSTRAINT episodes_book_episode_number_key
  UNIQUE (book_id, episode_number);
