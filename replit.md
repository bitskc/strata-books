# Strata

An AI-guided audiobook platform that transforms public domain classics into immersive, narrated experiences.

## Overview

Strata turns the world's greatest public domain books into guided, immersive audio experiences with AI-powered commentary, ambient atmospheres, and interactive Q&A. The MVP flagship title is *The Brothers Karamazov* by Fyodor Dostoevsky.

## Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Styling**: Tailwind CSS
- **Language**: TypeScript
- **Runtime**: Node.js 20
- **Package Manager**: npm
- **Database**: Replit PostgreSQL via Drizzle ORM (`pg` pool)
- **Auth**: Custom JWT (jose) + bcrypt — no third-party auth provider

## Integrations (Planned for future tasks)

- **Claude API (Anthropic)**: Text segmentation, tagging, commentary generation
- **ElevenLabs API**: Narration, multi-voice character generation, sound effects
- **Stripe**: Payments and subscriptions (deferred from MVP)
- **n8n**: Pipeline orchestration automation

## Project Structure

```
src/
  app/
    layout.tsx              - Root layout with SessionProvider
    page.tsx                - Landing page (session-aware CTA)
    app/
      signin/page.tsx       - Sign in page (/app/signin)
      signup/page.tsx       - Sign up page (/app/signup)
      library/page.tsx      - Library (authenticated, /app/library) — shows all ready books
      account/page.tsx      - Account settings (/app/account)
      books/[slug]/page.tsx - Book detail with episode list, Must Read badges, paywall
      listen/[bookSlug]/[episodeSlug]/page.tsx - Episode player (full feature set)
    api/
      auth/
        signup/route.ts     - POST /api/auth/signup
        signin/route.ts     - POST /api/auth/signin
        signout/route.ts    - POST /api/auth/signout
        me/route.ts         - GET /api/auth/me
      books/
        route.ts            - GET /api/books (all ready books)
        [slug]/route.ts     - GET /api/books/[slug] (book + episodes)
      progress/
        [episodeId]/route.ts - GET/POST /api/progress/[episodeId] (playback position)
      pipeline/
        trigger/route.ts    - POST /api/pipeline/trigger
        jobs/route.ts       - GET /api/pipeline/jobs
        jobs/[bookId]/route.ts - GET /api/pipeline/jobs/[bookId]
    admin/
      pipeline/page.tsx     - Admin pipeline UI with scope selector and live polling
  components/
    ui/auth-form.tsx        - Reusable sign in / sign up form
  lib/
    auth.ts                 - JWT creation/verification, cookie options
    db.ts                   - Drizzle + pg pool singleton
    session-context.tsx     - React SessionProvider + useSession hook
    pipeline/               - Pipeline: gutenberg, claude, elevenlabs, audio, runner
  middleware.ts             - Subdomain routing + auth + tier enforcement
shared/
  schema.ts                 - Drizzle schema: users, books, episodes, user_progress, notes, pipeline_jobs
docs/
  tasks/                    - Task plan files (01–16), README.md index
```

## Auth Architecture

- **Tokens**: JWT signed with HS256, 30-day expiry. Secret stored in Replit Secrets (`JWT_SECRET`).
- **Sessions**: HTTP-only `strata_session` cookie. In production, cookie domain is set to `.rootdomain` for cross-subdomain sharing (`www.` ↔ `app.`).
- **Routing** (dev): Path-based — `/app/*` serves the app, `/` serves marketing.
- **Routing** (prod): Subdomain-based — `www.` = marketing, `app.` = authenticated app. Middleware rewrites `app.domain/library` → internal `/app/library` route.
- **Tier enforcement**: Middleware blocks `/chat`, `/notes`, `/highlights` for free-tier users, redirecting to library with `?upgrade=1`.

## Environment Variables / Secrets

- `DATABASE_URL` — Replit PostgreSQL connection string (runtime-managed)
- `JWT_SECRET` — Replit Secret (not in .replit file)
- `NEXT_PUBLIC_ROOT_DOMAIN` — Set in production to enable cross-subdomain cookie domain (e.g. `strata.com`)

## Running Locally

```bash
npm run dev    # Starts on port 5000
npm run db:push  # Push Drizzle schema to DB
npm run db:studio  # Open Drizzle Studio
```

## Key Features (MVP)

1. Guided narration with embedded AI commentary
2. Ambient soundscapes per scene
3. Multi-voice character narration
4. AI Book Chat (RAG-based Q&A)
5. Sleep Mode and Focus Mode
6. Dynamic abridgment levels (Full / Standard / Essentials / Highlights)
7. Notes & highlights synced to audio positions
8. Subscription tiers: Free / Pro ($9/mo) / Annual ($79/yr)

## Design Language — "Direction B: Stratum"

- **Backgrounds**: obsidian `#111010` (base), surface `#1C1917`, elevated `#252220`, border `#2F2B27`
- **Accent**: amber `#D4933A` (primary), `#F0B86A` (hover/light), `#B87A2A` (dim)
- **Text**: stone `#EDE8E0` (primary), `#9E968C` (muted)
- **Status / progress**: sage `#7A9E8A` — non-amber hue chosen for colorblind accessibility
- **Typography**: DM Serif Display (headings + brand), DM Sans (body), loaded via Google Fonts `@import` in `globals.css`
- **Base font size**: 18px root for readability (ADHD / dyslexic-friendly), amber focus rings + range sliders
- Legacy color aliases retained in `tailwind.config.ts` to avoid breakage

## Task Status

- **Task #1 (DB & Auth)**: ✅ Complete
- **Task #2 (Content Pipeline)**: ✅ Complete
- **Task #3 (Episode Player)**: ✅ Complete — library, book detail, full player with all modes
- **Task #4 (Stripe)**: Deferred (user decision)
- **Task #5 (AI Book Chat)**: Pending
- **Task #7 (Notes/Highlights)**: Pending
- **Task #6 (Admin Portal)**: Pending
- **Task #9 (Admin Settings & API Keys)**: Pending
- **Task #11 (Staged Pipeline Architecture)**: Pending
- **Task #12 (Book Library & Metadata)**: Pending
- **Task #13 (Episode Content Editor)**: Pending
- **Task #14 (Multi-Source Ingest)**: Pending
- **Task #15 (Routing Fixes)**: Pending
- **Task #16 (Distribution & Publishing)**: Pending

See `docs/tasks/README.md` for full task index and build order.

## Episode Player Features (Task #3)

- `GET /api/books` — lists all ready books
- `GET /api/books/[slug]` — book detail with episode list
- `GET/POST /api/progress/[episodeId]` — saves/restores playback position
- `/app/library` — book grid with cover images, Must Read badges
- `/app/books/[slug]` — episode list with mood icons, Must Read badges, free-tier paywall
- `/app/listen/[bookSlug]/[episodeSlug]` — full episode player:
  - Play/pause, skip ±10s, scrubable progress bar
  - Speed control (0.65x – 2x; Focus Mode restricts to 1.25x/1.5x/1.75x)
  - Abridgment selector (Full / Standard / Essentials / Highlights)
  - Commentary toggle (shows AI commentary text panel)
  - Voice picker (3 presets, saved to localStorage per book)
  - Focus Mode — minimal UI, auto-advances to next episode on completion
  - Sleep Mode — configurable timer (15/30/45/60 min), black-screen overlay after 5s, saves sleep position, resume prompt on next visit
  - Pro: dual-track atmosphere control (independent narration/atmosphere sliders, 8 atmosphere presets)
  - Free: single pre-mixed track
  - Progress auto-saved to DB every 5s while playing, immediately on pause
  - Episode navigation (prev/next), Up Next card
