# Strata — Implementation PRD for the Next Agent

*Written 2026-07-07 at the end of the Fable session that landed PRs #13–#23.
This document is a **complete, self-sufficient work order**: state of the world,
exact process, verified recipes for this environment's gotchas, and precisely
specified workstreams in priority order. Follow it top to bottom.*

---

## 0. State of the world (already merged — do not redo)

`main` (through PR #23) has:

- **CI** (`.github/workflows/ci.yml`): `npm ci --ignore-scripts` → `tsc --noEmit` → `next lint` → `vitest run`. **Every PR must be green before merge.** 110 tests currently pass.
- **Auth**: custom JWT; the ONLY profile path is `getProfileFromSession()` / `getProfileIdFromSession()` (`src/lib/user-profile.ts`), keyed on `users.id`. Entitlement is read from the DB tier, never the JWT.
- **Storage**: driver abstraction `src/lib/storage/` (`local` | `supabase` | `r2`-stub, chosen by `STORAGE_DRIVER`). Audio = object KEYS in the DB, served ONLY via `GET /api/episodes/[id]/audio?variant=…` (tier-checked; free preview = first 3 episodes of a book, `FREE_PREVIEW_COUNT` in `src/lib/episode-access.ts`).
- **Commentary trust layer**: full-transcript grounding, `verifyCommentary()` machine check, `episodes.commentary_status` gate (`pending_review`→`approved`), admin queue at `/admin/commentary`, disclaimer via `shouldServeCommentary`/`COMMENTARY_DISCLAIMER` (`src/lib/commentary.ts`).
- **Security**: rate-limited signin/signup, `requireAdmin` everywhere under `/api/admin`, AES-encrypted secret settings (`src/lib/crypto.ts`, `SETTINGS_ENCRYPTION_KEY`), LLM provider allowlist (`PIPELINE_APPROVED_PROVIDERS`, default `anthropic,gemini`).
- **Haven catalog**: `GET /api/haven/catalog[/[slug][/text]]` — public, CORS-open, versioned. Contract in `docs/haven-integration.md`. Haven consumes it (their issue #217).
- **Design system**: Stratum tokens only (no raw hex classes anywhere), one stroke-icon set (`src/components/icons.tsx` — 24-grid, 1.75 stroke; **never** add emoji or a second icon system), self-hosted DM Sans/DM Serif via `next/font/local` (`src/fonts/*.woff2`).
- **Player**: global audio in `src/lib/player-context.tsx` (mounted by `src/app/app/layout.tsx`), persistent mini-player (`src/components/player/mini-player.tsx`), focal player page (`src/app/app/library/[bookId]/episodes/[episodeId]/page.tsx`) with `Transport`, `OptionsSheet` (depth/voice/sleep/speed/mix), `Artwork` (typographic fallback), `CapturePanels`. Media Session with artwork. Progress sync, sleep timer + fell-asleep bookmark, dual-track atmosphere, Focus/Sleep modes all live in the context/page.
- **Docs**: PRD.md/README.md reflect reality; `replit.md` deleted. Deploy target: Vercel/Netlify (no adapter) or Cloudflare Pages (`@cloudflare/next-on-pages`); Supabase = Postgres + Storage. Pro = $5.99/mo, $39.99/yr; `STRIPE_PRO_PRICE_ID` authoritative.

**Unmerged branches to be aware of** (do NOT blindly merge): `copilot/*` carry pipeline features (hosts/intros/atmosphere, migrations 031–033 numbering now COLLIDES with merged 031/032 — renumber if ever revived) that predate all of the above.

---

## 1. Process (non-negotiable)

1. Work on branch `claude/strata-e2e-audit-impl-d2xgqs`. One PR per workstream.
2. Cycle: `git fetch origin main && git checkout -B claude/strata-e2e-audit-impl-d2xgqs origin/main` → implement → verify → commit → `git push -u origin claude/strata-e2e-audit-impl-d2xgqs --force-with-lease` → open PR → wait for the **“Typecheck, lint & test”** check to pass → **squash-merge** → repeat.
3. Local gate before every push: `npx tsc --noEmit` (0 errors), `npx next lint` (0 errors; warnings OK), `npm test` (all pass), and for anything touching product code, `next build` compiles.
4. Never commit: `.env*`, `public/test-*.png`, `.storage/`, `.shot*.mjs` harness files.
5. Keep the docs truthful: if a PR changes architecture/env, update `README.md`, `PRD.md` §4/§5, and `.env.example` in the same PR.

### 1.1 Environment recipes (hard-won — trust these)

- **Install**: `npm install --ignore-scripts` (the `supabase` postinstall binary download fails via the proxy).
- **Local Postgres**: `service postgresql start` (sandbox-disabled shell), then
  `sed 's/--> statement-breakpoint//' supabase/migrations/000_baseline.sql > /tmp/bl.sql && su -s /bin/bash postgres -c "psql -c 'DROP DATABASE IF EXISTS strata_e2e;' -c 'CREATE DATABASE strata_e2e;'" && su -s /bin/bash postgres -c "psql -d strata_e2e -f /tmp/bl.sql"` then apply migrations `031_audio_storage_bucket.sql` is Supabase-only (skip locally) and `032_commentary_trust_layer.sql` is already IN the baseline. Seed books/episodes with plain SQL (see git history of this session for a working seed).
- **Google Fonts & fonts.gstatic.com are BLOCKED** by the proxy → that's why fonts are self-hosted. Don't switch back to `next/font/google`.
- **Long-running background servers get SIGKILLed** by the harness. To verify against a live server, spawn `next start` as a **child process inside one foreground command** (Node script that boots, polls `/api/auth/me`, does its work, then kills the child).
- **THE STALE-SERVER TRAP**: if port 3001 is already held, your spawned server dies with `EADDRINUSE` but your boot-poll will happily talk to the OLD server and serve stale chunks (white pages, chunk 404s that curl 200s). ALWAYS `fuser -k 3001/tcp` first AND fail the harness if the child's stderr contains `EADDRINUSE`.
- **Playwright**: use `executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome"`, `args: ["--no-proxy-server", "--autoplay-policy=no-user-gesture-required"]`, `newContext({ serviceWorkers: "block" })` (the app's SW caches stale chunks). Run scripts from the repo root (module resolution). Auth via `page.request.post("/api/auth/signup", …)` sets context cookies.
- **Client-side vs hard nav**: `page.goto()` unmounts React (kills the player context). To test the mini-player / audio persistence, click a `<Link>` (e.g. `getByRole("link", { name: "Library", exact: true })`).
- **Test art**: generate throwaway PNGs with the pure-python writer in this session's history; seed `books.cover_image_url` / `episodes.image_url` to `/test-art-N.png`; **delete before committing**.

---

## 2. Execution status (updated 2026-07-07)

**Workstreams A, B, and all of C were executed and merged as PRs #25–#32**, then
independently reviewed (probes + browser walkthrough) with two findings fixed in
**#33**: the `/api/images/[...key]` route proxied ANY storage key (a Pro-audio
paywall bypass — now locked to the `images/` namespace) and `/api/waitlist` had
no rate limit (now 10/IP/hour). 178 tests green. Verified working in-browser:
prev/next transport, time-synced transcript highlight + tap-to-seek, commentary
marker on the scrubber, Continue-Listening hero + nav streak, landing sample
player, waitlist 429s.

## 3. World-class backlog (next, in order)

1. **Live-fire the pipeline on a real deploy** — Edge TTS and Imagen cannot be
   network-tested from this sandbox. On the first deployed run: confirm Edge
   synthesis quality per voice, the ElevenLabs fallback path (log line), cue
   timing accuracy against real audio, and the Imagen house style across a
   whole shelf. Tune `EDGE_VOICE_MAP` and per-book `books.art_style` from what
   you hear/see.
2. **Reconcile the `copilot/*` branches** (hosts, episode intros, atmosphere
   controls): they predate auth/storage/commentary/TTS rework and their
   migrations 031–033 numbering collides with merged ones. Cherry-pick the
   product ideas, re-implement against current `main`, renumber migrations
   (next free: 038).
3. **Durable video shorts** — `uploadVideoBuffer` still writes `public/`;
   move to the storage driver + a public `/api/video/[...key]` (mirror the
   images route, INCLUDING its `video/` namespace prefix check).
4. **Offline listening (Pro)** — service worker caches free+owned episode
   audio via the stream endpoint; then the pricing bullet can honestly return.
5. **Privacy & Terms pages** + footer links (legal blocker for launch).
6. **Refresh `scripts/e2e-test.mjs`** against the new UI (it predates the
   redesign) and consider a CI job that runs it against a seeded Postgres
   service container.
7. **Day-N-of-M journey framing** — "Day 3 of 24" on the hero and episode
   pages; auto-advance end-of-episode interstitial (gentle 10s card).
8. **Paragraph-level read-along for Haven** — extend `/text` chapters with
   the cue offsets now stored in `transcript_cues` so Haven can highlight
   paragraphs in sync (their v2 ask).

Everything in §1 (process) and §1.1 (environment recipes) still applies verbatim.
