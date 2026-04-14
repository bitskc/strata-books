# Task 12 — Book Library & Metadata Editor

**Status:** ⏳ Pending
**Depends on:** Task #11 (Staged Pipeline), Task #09 (Admin Settings)

## What & Why
Give the admin a full library management view and the ability to edit every piece of book-level information after Gutenberg import — including metadata, publishing state, and per-book audio configuration. Right now books are locked into whatever Gutenberg provides with no way to control user-facing visibility or audio config.

## Done looks like
- "Library" link in admin nav leads to `/admin/library` — searchable, filterable book list (search by title/author, filter by All/Draft/Published)
- Pipeline completed job entries link to the corresponding book in Library at `/admin/library/[bookId]`
- Each book has a publish/unpublish toggle controlling user-facing visibility (`publishedAt IS NOT NULL`)
- All consumer-facing queries filter by `publishedAt IS NOT NULL` (not just `status = 'ready'`)
- Clicking a book opens `/admin/library/[bookId]` — metadata editing: title, author, description, cover image URL, sleep rating flag
- Changes save immediately with inline success/error feedback
- Voice & Audio settings section: narrator voice dropdown (from ElevenLabs voices API, cached in `settings` table with 24h TTL), atmosphere volume slider (0–100%, default 15%), voice stability and expressiveness controls
- Voice/audio settings show persistent notice: "These settings apply to newly generated audio only. Re-generate episode audio from the Episode Editor to apply changes."
- Individual episodes can be published/unpublished independently
- Books can be deleted (with confirmation); cascades to episodes and pipeline job records

## Out of scope
- Custom cover image uploads (URL input only)
- Reordering books in user-facing catalog
- Bulk publish/unpublish across multiple books

## Tasks
1. **Schema additions** — Add `publishedAt` (timestamp, nullable) to `books`. Add `narratorVoiceId`, `atmosphereVolume` (0–100, default 15), `voiceStability`, `voiceSimilarityBoost` to `books`
2. **Consumer query updates** — Audit all queries surfacing books/episodes to non-admin users; filter by `publishedAt IS NOT NULL`
3. **ElevenLabs voices API endpoint** — Admin-only endpoint fetching ElevenLabs voice list; cache in `settings` table with timestamp-based TTL (24h)
4. **Book management API routes** — Update metadata, toggle book publish state, toggle individual episode publish state, update voice/audio settings, delete book (cascading)
5. **Admin Library pages** — `/admin/library` (searchable/filterable list) and `/admin/library/[bookId]` (detail/edit page). Pipeline job detail links to Library for completed books

## Relevant files
- `shared/schema.ts`
- `src/app/admin/layout.tsx`
- `src/app/admin/library/page.tsx` (to be created)
- `src/app/admin/library/[bookId]/page.tsx` (to be created)
- `src/app/admin/pipeline/page.tsx`
- `src/lib/pipeline/elevenlabs.ts`
- `src/app/api/pipeline/jobs/[bookId]/route.ts`
