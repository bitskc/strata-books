# Task 03 — Episode Player

**Status:** 🔄 In Progress

## What & Why
Build the core listening experience — the episode player where users actually consume the book. This is the product's most important surface and must feel polished, intuitive, and immersive.

## Done looks like
- A `/listen/[bookSlug]/[episodeSlug]` page (or `/app/listen/[bookSlug]/[episodeSlug]`) shows the episode player
- Users can play, pause, skip ±10 seconds, and adjust playback speed (0.65x – 2x)
- Commentary toggle shows/hides embedded AI commentary during playback
- Abridgment selector (Full / Standard / Essentials / Highlights Only) switches the audio track
- **Voice selection**: users choose from 3 ElevenLabs voice options; preference saved per book
- **Focus Mode**: commentary off, minimal UI (only progress and skip controls), speeds 1.25x/1.5x/1.75x, auto-advances through chapters
- **Sleep Mode**: slowed narration (0.65x), black screen after 5s, sleep timer (15/30/45/60 min), fade-out, and "you fell asleep at X — resume?" prompt next session
- Pro users get dual-track atmosphere control with independent narration and ambient volume sliders, plus preset swaps (Rain, Ocean, Fireplace, Forest, Brown Noise, Gregorian Chant, Lo-fi, Silence)
- Free users get the pre-mixed single track
- Progress (timestamp) is saved to the database and resumes on next visit
- Episode list for a book shows completion status and Must Read badges

## Out of scope
- Voice clone or custom voice upload
- Offline downloads
- Multi-voice character rendering (Phase 2)

## Tasks
1. **Book & episode library pages** — Build `/app/library`, `/app/books/[slug]`, and the episode list view pulling data from the DB, with Must Read badges on tagged episodes
2. **Audio player core** — Play/pause, skip ±10s, speed control, progress bar, bookmark, timestamp persistence
3. **Commentary toggle** — Switch between commentary-included and narration-only audio tracks
4. **Abridgment selector** — Switch active audio URL to the matching abridgment profile
5. **Voice selection (3 options)** — Voice picker with short preview clips; save per book
6. **Focus Mode** — Minimal UI, 1.25x/1.5x/1.75x speeds, auto-advance on completion
7. **Dual-track atmosphere control (Pro)** — Web Audio API independent volume sliders + preset atmosphere swaps
8. **Sleep Mode** — Sleep timer, black-screen UI, 0.65x speed, fade-out, resume prompt
9. **Progress sync** — Save and restore playback position per episode including completion tracking

## Relevant files
- `src/app/app/library/page.tsx`
- `src/app/app/listen/[bookSlug]/[episodeSlug]/page.tsx` (to be created)
- `src/components/player/` (to be created)
- `src/app/api/progress/route.ts` (to be created)
- `shared/schema.ts`
