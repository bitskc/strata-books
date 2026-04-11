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
      library/page.tsx      - Library (authenticated, /app/library)
      account/page.tsx      - Account settings (/app/account)
    api/auth/
      signup/route.ts       - POST /api/auth/signup
      signin/route.ts       - POST /api/auth/signin
      signout/route.ts      - POST /api/auth/signout
      me/route.ts           - GET /api/auth/me
  components/
    ui/auth-form.tsx        - Reusable sign in / sign up form
  lib/
    auth.ts                 - JWT creation/verification, cookie options
    db.ts                   - Drizzle + pg pool singleton
    session-context.tsx     - React SessionProvider + useSession hook
  middleware.ts             - Subdomain routing + auth + tier enforcement
shared/
  schema.ts                 - Drizzle schema: users, books, episodes, user_progress, notes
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

## Design Language

- Dark, rich aesthetic: near-black background (`#0F0B08`), parchment text (`#F5F0E8`), gold accents (`#C9A84C`)
- Serif typography (Georgia) for headings and brand
- Warm browns and muted golds for UI depth

## Task Status

- **Task #1 (DB & Auth)**: Complete
- **Task #2 (Content Pipeline)**: Pending
- **Task #3 (Episode Player)**: Pending
- **Task #4 (Stripe)**: Deferred (user decision)
- **Task #5 (AI Book Chat)**: Pending
- **Task #6 (Notes/Highlights)**: Pending
- **Task #8 (Admin Portal)**: Pending
