# Strata

An AI-guided audiobook platform that turns public-domain classics into
immersive, narrated experiences — guided commentary, ambient atmospheres,
dynamic abridgment, and grounded book chat.

This repository is the Strata application **and** its product docs. For the
full product spec see [`PRD.md`](./PRD.md); for the July 2026 architecture audit
and roadmap see [`docs/REVIEW_2026-07.md`](./docs/REVIEW_2026-07.md).

## Architecture (what's actually built)

- **App** — Next.js 14 (App Router), TypeScript, Tailwind CSS.
- **Auth** — custom JWT (`jose`) + `bcrypt`; one `getProfileFromSession()` path
  keyed on `users.id`. No third-party auth provider.
- **Database** — PostgreSQL via Drizzle ORM (`pg` pool). `shared/schema.ts` is
  the source of truth (`drizzle-kit push`); Supabase Postgres in production.
- **Audio storage** — a storage-agnostic driver (`src/lib/storage/`): Supabase
  Storage or Cloudflare R2 in production (private bucket + signed URLs), local
  disk in dev. Audio is served only through a **tier-checked stream endpoint**,
  so the paywall holds on every byte.
- **Pipeline** — Inngest orchestrates per-episode steps (segment → commentary →
  verify → abridge → narrate → mix), with pause/resume/extend/retry. Audio
  assembly uses FFmpeg. LLM work goes through a multi-provider abstraction
  (Anthropic / Gemini approved for flagship content).
- **AI — Narration** — ElevenLabs or Microsoft Edge neural voices (free) behind
  a TTS driver (`src/lib/pipeline/tts.ts`); SFX/atmosphere always ElevenLabs.
  Set `TTS_PROVIDER` to `"edge"` for free narration with automatic ElevenLabs
  fallback.
- **Commentary trust layer** — full-text grounding, an automated verification
  pass, an admin review gate (`/admin/commentary`), and an interpretive
  disclaimer. Only approved commentary reaches users.
- **Billing** — Stripe, webhook-idempotent; entitlement read from the DB.
- **Public catalog** — `/api/haven/catalog` (CORS-friendly JSON) for the Haven
  "Audiobooks — brought to you by Strata" integration; see
  [`docs/haven-integration.md`](./docs/haven-integration.md).

## Getting started

```bash
cp .env.example .env.local   # fill in DATABASE_URL, JWT_SECRET, provider keys
npm install
npm run db:push              # sync shared/schema.ts to your database
npm run dev                  # http://localhost:5000
```

`scripts/setup.sh` runs install + `db:push` in one step.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Next dev server |
| `npm run build` / `npm start` | Production build / serve |
| `npm test` | Vitest unit/integration tests |
| `npm run lint` | ESLint (`next lint`) |
| `npm run db:push` | Push `shared/schema.ts` to the DB (Drizzle) |

CI (`.github/workflows/ci.yml`) runs typecheck + lint + tests on every PR and
must be green before merge.

## Deployment

Standard Next.js — deploys to **Vercel** or **Netlify** with no adapter.
**Cloudflare Pages** needs `@cloudflare/next-on-pages`. Set `STORAGE_DRIVER`
(`supabase` or `r2`) and the matching credentials, plus `JWT_SECRET`,
`DATABASE_URL`, `SETTINGS_ENCRYPTION_KEY`, and the LLM/Stripe keys documented in
[`.env.example`](./.env.example).

FFmpeg is bundled via `ffmpeg-static`/`ffprobe-static` (wired up in
`src/lib/pipeline/ffmpeg-paths.ts`), so audio mixing works on serverless hosts
with no system ffmpeg. Local installs run with `--ignore-scripts` skip the
ffmpeg-static binary download and fall back to `ffmpeg` on PATH. The Inngest
route sets `maxDuration = 300` (Vercel Hobby's ceiling) for long TTS/mix steps.

## Repository layout

```
src/app/            Next.js routes (app UI, /admin, /api/*)
src/lib/            auth, db, storage driver, pipeline, commentary, billing
shared/schema.ts    Drizzle schema — the database source of truth
supabase/migrations Squashed baseline + incremental SQL migrations
docs/               PRD, architecture review, Haven integration contract
```
