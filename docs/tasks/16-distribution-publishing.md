# Task 16 — Distribution & Publishing Controls

**Status:** ⏳ Pending
**Depends on:** Task #12 (Book Library), Task #13 (Episode Editor)

## What & Why
Get Strata content live on podcast apps (Spotify, Apple Podcasts, Amazon Music), YouTube, and TikTok/Reels from the admin interface. All distribution controls live within the admin Library — accessible from each episode's detail view.

## Done looks like

### Podcast RSS
- Valid podcast RSS feed at `https://stratabooks.app/feed.xml` (RSS 2.0 with iTunes namespace)
- Each episode in admin Library detail has a "Podcast" section: publish status badge, Publish/Unpublish toggle
- Published episodes in feed: title, description, audio URL, duration, artwork, chapter markers
- Scheduling: set future publish date per episode per channel; cron API route auto-publishes

### YouTube
- Each episode's admin view has a "YouTube" section with Upload button
- Upload auto-populates title, description, tags, thumbnail from episode metadata
- Upload progress shown inline; direct link to live video stored and displayed
- Episodes can be re-uploaded or unpublished (set to private)

### Social Clips (TikTok / Reels)
- "Social Clip" section in episode admin: Generate Clip button produces 30–60 second vertical MP4 (waveform animation or book cover still + narration snippet + burned-in captions + CTA end card) via FFmpeg
- Preview in-browser before publishing
- TikTok Content Posting API integration for direct upload
- Instagram Reels: formatted MP4 one-click download (direct API posting out of scope)

### Episode Thumbnails
- Every episode auto-gets a branded still image at pipeline completion (book cover + episode title + Strata branding) via Sharp
- Admin can preview thumbnail, regenerate it, or replace with custom URL

### Publishing Dashboard
- Summary panel on admin Library book page: per-book distribution status (Podcast, YouTube, TikTok episode counts)
- Stuck/failed distribution jobs surface with error details and retry option

## Out of scope
- Public-facing user book request UI (Phase 2)
- Transistor.fm or third-party podcast hosting
- Full YouTube Studio analytics
- Facebook/Twitter publishing
- Instagram Reels direct API posting
- Voice clone management

## Tasks
1. **Podcast RSS feed** — `/feed.xml` route generating RSS 2.0 with iTunes namespace from all episodes where `publishedAt IS NOT NULL`
2. **Episode publish controls UI** — Distribution section in episode admin view: per-channel status badges, Publish/Unpublish/Schedule actions. `episode_distributions` table with `scheduledPublishAt` per episode per channel
3. **Scheduling cron** — `/api/cron/publish` route: check for `scheduledPublishAt <= now`, fire publish action. Protected route (cron-only)
4. **YouTube integration** — YouTube Data API v3: upload audio/video from storage with auto-populated metadata. Store YouTube video ID and URL on episode record. Progress feedback and error handling
5. **Social clip generation** — FFmpeg endpoint: 30–60 second audio excerpt + waveform animation/book cover + burned-in captions + CTA end card → vertical 9:16 MP4. Store clip URL on episode record. Preview player and download button
6. **TikTok publishing** — TikTok Content Posting API: upload generated clip with title/tags. Fall back gracefully if no TikTok credentials configured
7. **Episode thumbnails** — Sharp: composite book cover + episode title + Strata branding → 1400×1400 (podcast) and 1280×720 (YouTube) thumbnails. Auto-generate at pipeline completion. Store URL on episode. Regenerate button and custom URL override in admin
8. **Distribution dashboard panel** — Per-book distribution summary on admin Library page: episode counts per channel, failed job links, retry actions

## Relevant files
- `shared/schema.ts`
- `src/app/admin/layout.tsx`
- `src/app/api/feed.xml/route.ts` (to be created)
- `src/app/api/cron/publish/route.ts` (to be created)
- `src/lib/pipeline/runner.ts`
- `src/lib/pipeline/audio.ts`
