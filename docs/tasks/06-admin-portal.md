# Task 06 — Admin Processing Portal

**Status:** ⏳ Pending (partially superseded by Tasks #11–#14)

## What & Why
Build the central admin hub where books are ingested, processed, reviewed, and published across all channels. This supersedes Task #7 (YouTube & Podcast RSS Distribution) and the simple admin UI stub in Task #2.

## Done looks like

### Book Intake & Pipeline Trigger
- Admin pastes any URL and submits for processing
- Pipeline kicks off with real-time per-stage progress
- Pipeline errors surface with retry option per failed stage

### Book Request Queue
- Pro user book requests appear in a queue
- Admin can Approve (triggers pipeline), Reject, or mark Pending Review

### Content Library
- Full list of processed books and episodes with status
- Per-episode metadata editor, audio preview player, publish controls

### Media Asset Studio
- Episode thumbnails: auto-generated branded still per episode
- Social video clips: 30–60 second vertical video for TikTok/Reels

### Publishing Hub
- Podcast RSS at `/feed.xml`
- YouTube upload via YouTube Data API v3
- TikTok via TikTok Content Posting API
- Scheduling per episode per channel

### Dashboard
- Summary stats: books processed, episodes published per channel, pipeline queue depth

## Out of scope
- Public-facing user book request UI (Phase 2)
- Transistor.fm integration
- Full YouTube Studio analytics
- Facebook/Twitter publishing

## Tasks
1. Admin auth & layout
2. Book intake form & pipeline monitor
3. Book request queue
4. Content library & metadata editor
5. Media Asset Studio — stills & thumbnails
6. Media Asset Studio — social video clips
7. Podcast RSS publishing
8. YouTube publishing
9. TikTok / Reels publishing
10. Scheduling & dashboard

## Relevant files
- `src/app/admin/` (directory)
- `src/app/admin/layout.tsx`
- `src/app/admin/pipeline/page.tsx`
