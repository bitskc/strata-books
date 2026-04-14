# Task 11 — Staged Manual Pipeline Architecture

**Status:** ⏳ Pending
**Depends on:** None (foundation for Tasks #09, #12, #13, #14)
**Absorbs:** Task #10 (Commentary Guidance & Review Before Audio)

## What & Why
Refactor the pipeline from a fire-and-forget automated process into a manually staged, creator-controlled workflow. The admin initiates each stage (segmentation, commentary, audio) independently, can review and edit between stages, and can select individual episodes or multi-select groups for processing.

## Done looks like
- Submitting a book URL triggers only ingest and segmentation — stops there and waits
- During segmentation, a clear "Segmenting…" in-progress state with polling; episode table not shown until complete
- After segmentation, admin sees all generated episodes in a reviewable state before any AI commentary runs
- Admin can select any subset of episodes (checkboxes) and trigger commentary for just those, or "Select All"
- Commentary guidance field on the job form passes creative direction to the AI for every episode in that book
- After commentary generates, episodes sit in "Commentary Draft" state — no audio runs until admin approves
- Admin approves individual episodes or bulk-approves selected episodes, triggering audio for those
- Running job can be cancelled at any time — `cancelled` flag in DB; runner checks between each episode and stops cleanly
- Failed job shows which step failed; "Retry from here" option
- Individual episodes in error state have their own retry button
- Stage progress indicator: Segmentation → Commentary → Audio → Ready
- "View in Library →" link on completed job headers

## Out of scope
- Automatic scheduling or queuing of stages (always manual)
- Per-episode commentary guidance (per book/job)
- Changes to ElevenLabs or audio mixing logic itself

## Tasks
1. **Episode status schema expansion** — New statuses: `segmentation_review`, `commentary_queued`, `commentary_draft`, `commentary_approved`, `audio_queued`, `audio_error`, `ready`. Add `commentary_guidance` (text), `auto_approve_commentary` (boolean), `cancelled` (boolean, default false) to `pipeline_jobs`
2. **Staged pipeline runner** — Each stage (segmentation, commentary, audio) independently callable. Segmentation stops after writing episodes with `segmentation_review` status. Commentary and audio accept a list of episode IDs. Runner checks `cancelled` flag between each episode. Respects `auto_approve_commentary`. All stage functions use fire-and-forget pattern
3. **Stage control API endpoints** — Admin-only: trigger commentary for episode IDs (with optional guidance), approve one or many episodes, trigger audio for episode IDs, cancel a job, retry from last failed step. All return immediately after enqueueing background work
4. **Admin UI: staged controls and multi-select** — Stage progress indicator at top. "Segmenting…" state while segmenting (hides episode table). Checkboxes on episode rows, "Select All" toggle, floating bulk action bar (smart about mixed states with tooltip explanation). Commentary guidance textarea on form and editable on job detail. Cancel and Retry controls. "View in Library →" link on completed jobs

## Relevant files
- `shared/schema.ts`
- `src/lib/pipeline/runner.ts`
- `src/lib/pipeline/claude.ts`
- `src/lib/pipeline/elevenlabs.ts`
- `src/app/api/pipeline/trigger/route.ts`
- `src/app/api/pipeline/jobs/route.ts`
- `src/app/api/pipeline/jobs/[bookId]/route.ts`
- `src/app/admin/pipeline/page.tsx`
- `src/app/admin/layout.tsx`
