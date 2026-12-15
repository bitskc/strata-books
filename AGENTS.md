# AGENTS.md — working in this repo

Strata turns public-domain books into guided, multi-layer audio experiences
(narration + scene atmosphere + grounded commentary), gated behind a real
server-side paywall. This file is the fast orientation for any coding agent;
the authoritative, continuously-updated work order lives in
[`docs/NEXT_AGENT_PRD.md`](docs/NEXT_AGENT_PRD.md) — **read it before starting.**

## Stack

- **Next.js 15 (App Router, React 19) + TypeScript**, Tailwind with the Stratum design
  tokens (no raw hex classes; one stroke-icon set in `src/components/icons.tsx`;
  no emoji). Fonts are self-hosted (`next/font/local`) — Google Fonts is blocked.
- **Drizzle ORM** over node-postgres; schema in `shared/schema.ts` (import as
  `@shared/schema`). Migrations in `supabase/migrations/`.
- **Custom JWT auth** (`jose` + `bcrypt`) in `src/lib/auth.ts`. The only profile
  path is `getProfileFromSession()` / `getProfileIdFromSession()`
  (`src/lib/user-profile.ts`), keyed on `users.id`. Entitlement (tier) is read
  from the DB, never the JWT.
- **Inngest** orchestrates the generation pipeline (`src/lib/inngest/`).
- **Storage driver abstraction** (`src/lib/storage/`): `local | supabase | r2`,
  chosen by `STORAGE_DRIVER`. Audio is stored as object KEYS and served ONLY via
  the tier-checked stream endpoint `GET /api/episodes/[id]/audio?variant=…`
  (free preview = first `FREE_PREVIEW_COUNT` episodes, `src/lib/episode-access.ts`).
- **Stripe** billing (webhook is idempotent; tier lives in the DB).
- **Multi-provider LLM** with an allowlist (`PIPELINE_APPROVED_PROVIDERS`,
  default `anthropic,gemini`).

## Key directories

- `src/app/` — App Router pages + API routes (`src/app/api/**`).
- `src/lib/` — auth, billing, storage, commentary trust layer, pipeline helpers.
- `src/lib/inngest/pipeline.ts` — the generation pipeline (segment → commentary
  → abridgments → audio → mix).
- `shared/schema.ts` — single source of truth for the DB schema.
- `docs/` — PRD, README, integration contracts, and `NEXT_AGENT_PRD.md`.

## Process (non-negotiable — see NEXT_AGENT_PRD §1)

1. One PR per workstream, branched off latest `origin/main`.
2. Local gate before every push: `npx tsc --noEmit` (0 errors),
   `npx next lint` (0 errors), `npm test` (all pass), and `next build` for
   product-code changes.
3. CI (`.github/workflows/ci.yml`) runs `tsc --noEmit` → `next lint` →
   `vitest run` and **must be green before merge**. Squash-merge.
4. Never commit `.env*`, generated audio/images under `public/`, or test
   harness scratch files.
5. Keep docs truthful: if a PR changes architecture/env, update `README.md`,
   `PRD.md`, and `.env.example` in the same PR.

## Environment gotchas (the expensive-to-rediscover ones)

- Install with `npm install --ignore-scripts` (the `supabase` postinstall
  binary download fails through the proxy).
- Google Fonts / `fonts.gstatic.com` are blocked — that's why fonts are
  self-hosted. Don't switch back to `next/font/google`.
- Long-running background servers get SIGKILLed by the harness; to verify
  against a live server, boot `next start` as a child process inside one
  foreground command. Full Playwright/Postgres recipes are in
  `docs/NEXT_AGENT_PRD.md` §1.1.
