# Task 10 — Commentary Guidance & Review Before Audio

**Status:** ⏳ Pending (absorbed into Task #11 — Staged Pipeline Architecture)

## What & Why
Give the admin control over episode commentary before it's locked into audio. The pipeline currently runs end-to-end automatically — this adds: (1) per-book commentary guidance to the AI, and (2) a pause after commentary generation for review and approval before audio is produced.

**Note:** This task's scope is fully absorbed by Task #11 (Staged Manual Pipeline Architecture). Do not implement this separately.

## Done looks like
- When submitting a book, the admin can optionally enter a commentary guidance note passed to the AI for every episode
- After AI generates commentary, the pipeline pauses — no audio generated yet
- Each episode row shows generated commentary with an editable text area
- Each episode has an "Approve" button; approved episodes trigger audio generation
- "Approve All & Generate Audio" bulk action available
- Episodes move through: commentary draft → approved → audio generating → ready
- "Auto-approve commentary" option skips the review step if preferred

## Out of scope
- Per-episode guidance (per book/job only)
- Version history of commentary edits
- Listener-facing visibility of whether commentary was edited

## Tasks
(Absorbed into Task #11 — implement there)

1. Schema: `commentary_guidance` on `pipeline_jobs`, `commentary_approved` on `episodes`, `commentary_draft` status
2. Pipeline runner: pass guidance into AI prompt, pause after commentary, check `auto_approve_commentary`
3. Per-episode approval API routes: update commentary, approve single, bulk-approve
4. Admin UI: guidance textarea in form, commentary editable in episode rows, Approve button, bulk approve
