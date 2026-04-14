# Task 13 — Episode Content & Regeneration Editor

**Status:** ⏳ Pending
**Depends on:** Task #12 (Book Library)

## What & Why
Give the admin full editing control over every piece of episode-level content — transcripts, titles, abridged versions, atmosphere prompts, mood, must-read flags, and episode order — and the ability to regenerate individual pipeline steps after edits without re-running the entire book.

## Done looks like
- Each episode in the book's Library detail page links to a dedicated full-page episode editor at `/admin/library/[bookId]/episodes/[episodeId]`
- Editor sections (each with save button and unsaved-change indicators): Content (title, transcript), Abridged Versions (Standard/Essentials/Highlights in tabs), AI Metadata (atmosphere prompt, scene mood, must-read toggle, characters, most-quoted passages), Commentary
- "Audio is stale" warning banner when any content field has been saved since audio was last generated — dismisses only when audio is regenerated
- Navigating away with unsaved changes shows a confirmation prompt
- Episodes can be reordered in the book's Library detail page using up/down controls or drag handles (only `episodeNumber` changes, IDs never change)
- Inline audio player at top: preview full mix, narration-only, atmosphere-only
- Contextual regeneration buttons: "Re-generate Commentary", "Re-generate Narration", "Re-generate Atmosphere + Mix" (atmosphere always chains to mix), "Re-generate Full Mix"
- After regenerating for an episode already in `ready` state, it returns directly to `ready` (no re-approval needed)
- Regeneration runs in background; page polls for completion; regeneration continues if admin navigates away

## Out of scope
- Bulk transcript editing across multiple episodes
- AI-assisted transcript correction
- Waveform visualization of audio

## Tasks
1. **Episode update API routes** — Update any editable field; record `contentEditedAt` timestamp to track stale audio
2. **Episode reorder endpoint** — Accept new ordered list of episode IDs; update all `episodeNumber` values in a transaction; IDs never change
3. **Per-step regeneration logic** — Library functions to re-run: AI commentary, TTS narration, atmosphere SFX (always chained with mix), FFmpeg mix only. Episodes in `ready` state return to `ready` after regeneration (not draft). Fire-and-forget background pattern
4. **Per-step regeneration API endpoints** — Admin-only triggers for each regeneration function; return immediately after starting background work; episode status → `regenerating`
5. **Episode editor page** — `/admin/library/[bookId]/episodes/[episodeId]` with sectioned content, per-field unsaved indicators, save per section, stale-audio banner (`contentEditedAt` vs `audioGeneratedAt`), inline audio player, contextual regeneration buttons with loading states
6. **Episode list and reorder UI** — Episode list on book Library detail page with links to episode editor, up/down reorder controls, stale-audio warning icons per episode

## Relevant files
- `shared/schema.ts`
- `src/lib/pipeline/runner.ts`
- `src/lib/pipeline/claude.ts`
- `src/lib/pipeline/elevenlabs.ts`
- `src/lib/pipeline/audio.ts`
- `src/app/admin/library/[bookId]/episodes/[episodeId]/page.tsx` (to be created)
- `src/app/api/pipeline/jobs/[bookId]/route.ts`
