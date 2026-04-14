# Task 02 — Automated Content Pipeline

**Status:** ✅ Complete

## What & Why
Build the end-to-end pipeline that takes a Project Gutenberg URL and produces fully assembled, narrated episodes stored in the database — the core engine that makes Strata possible.

**Implementation note:** Originally planned to use pydub (Python) for audio mixing, but switched to FFmpeg via `fluent-ffmpeg` since the runtime is Node.js. Claude segmentation was redesigned to return metadata-only (no transcript in JSON) to avoid token overflow issues. ElevenLabs TTS is chunked at 9,500 chars to respect the API's 10,000 char limit.

## Done looks like
- Pasting a Gutenberg URL into `/admin/pipeline` triggers the full pipeline
- Claude segments text into 3–7 minute episodes with mood, atmosphere prompt, characters, and must-read tags
- Claude writes 60–120 second guided commentary per episode
- Claude generates Standard / Essentials / Highlights abridgment versions per episode
- ElevenLabs generates narration audio (chunked for long episodes)
- ElevenLabs Sound Effects API generates ambient audio per episode
- FFmpeg mixes narration + ambient into a single `full.mp3`
- Audio files saved to `/public/audio/book-{id}/episode-{id}/`
- All metadata persisted to the database
- Admin UI at `/admin/pipeline` with live status polling every 5s
- `maxChars` option limits processing to a subset of the book (default 50K chars ≈ 2 chapters)

## Key implementation details
- **Segmentation:** Claude returns only metadata + `startMarker` (first 60 chars), not the full transcript — avoids 8K token output limit
- **Transcripts:** Extracted from source text using `startMarker` positions after Claude returns metadata
- **TTS chunking:** Texts > 9,500 chars are split at sentence boundaries and audio buffers concatenated
- **ElevenLabs SFX:** Max 22 seconds per clip
- **Pipeline execution:** `setImmediate()` fire-and-forget — HTTP response returns immediately

## Out of scope
- User-facing Book Request Queue (Phase 2)
- Multi-voice character rendering (player task)
- YouTube/podcast distribution automation

## Tasks
1. **Gutenberg ingest** — Fetch, parse, strip boilerplate (`src/lib/pipeline/gutenberg.ts`)
2. **Claude segmentation & tagging** — Metadata-only approach (`src/lib/pipeline/claude.ts`)
3. **Claude commentary generation** — Per-segment literary commentary
4. **Abridgment profiles** — Standard / Essentials / Highlights per segment
5. **ElevenLabs narration** — TTS with automatic chunking (`src/lib/pipeline/elevenlabs.ts`)
6. **ElevenLabs atmosphere** — SFX generation per segment
7. **FFmpeg assembly** — Mix narration + ambient (`src/lib/pipeline/audio.ts`)
8. **Admin pipeline UI** — URL input, scope selector, trigger, live status polling

## Relevant files
- `src/lib/pipeline/gutenberg.ts`
- `src/lib/pipeline/claude.ts`
- `src/lib/pipeline/elevenlabs.ts`
- `src/lib/pipeline/audio.ts`
- `src/lib/pipeline/runner.ts`
- `src/app/api/pipeline/trigger/route.ts`
- `src/app/api/pipeline/jobs/route.ts`
- `src/app/api/pipeline/jobs/[bookId]/route.ts`
- `src/app/admin/pipeline/page.tsx`
- `shared/schema.ts`
