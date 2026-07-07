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

## 2. Workstream A — Transport v2 (MERGED with this doc; needs visual verification)

`src/components/player/transport.tsx` was rewritten in the same PR that landed this document: previous-episode + next-episode controls flanking the row (wired to `track.previousEpisodeId/nextEpisodeId` via `router.push`, disabled at the ends) and bigger skip buttons (skip icons 30→38 in h-14 w-14; play stays 4.5rem). It typechecks, builds, and passes tests, but the session ended **before the visual pass**.

**Your job**: verify in the browser, fix anything cramped, in a small follow-up PR if needed.
1. Build + boot + Playwright per §1.1: screenshot the player desktop (1280px) & mobile (390px — five controls must fit on one row at `gap-4 sm:gap-6`; if cramped on mobile, drop prev/next to `size={22}` and gap to `gap-3`).
2. Click "Next episode" → URL/title change to ep 3; "Previous episode" → back; on ep 1 Previous is disabled (and on the last episode Next is disabled).
3. Optionally add Previous to the mini-player on `sm:`+ widths (it has Next/skip-30 already) — judgement call.

---

## 3. Workstream B — Microsoft Edge neural voices as a free TTS provider

**Goal**: use the free Microsoft Edge “Read Aloud” neural voices for pipeline **speech** (narration, commentary, intros) as a zero-cost alternative to ElevenLabs, selectable per deployment/book. **ElevenLabs remains** for: sound-effects/atmosphere generation (Edge cannot do SFX), any premium/multi-voice casting the admin explicitly wants, and as fallback.

**Caveat to encode in code comments + docs**: the Edge TTS endpoint is unofficial (it's what the `edge-tts`/`msedge-tts` libraries speak). Treat as best-effort: on any Edge failure, **fall back to ElevenLabs automatically** and log it.

### B1. Abstraction — `src/lib/pipeline/tts.ts`
```ts
export type TTSProvider = "elevenlabs" | "edge";
export interface SynthesisRequest {
  text: string;
  /** Strata voice key ("adam" | "rachel" | "bella") or a raw provider voice id. */
  voice: string;
  /** wpm-ish control; map to ElevenLabs stability/speed or Edge rate="-10%" etc. */
  pace?: "sleep" | "normal";
}
export interface TTSDriver {
  readonly name: TTSProvider;
  synthesize(req: SynthesisRequest): Promise<Buffer>; // MP3 bytes
}
export async function getTTS(): Promise<TTSDriver>;   // resolves provider
export async function synthesizeWithFallback(req: SynthesisRequest): Promise<{ buffer: Buffer; provider: TTSProvider }>;
```
Provider resolution order: `getSetting("TTS_PROVIDER")` (admin-settable, add to `SETTING_KEYS` in `src/lib/settings.ts`, category "Audio", not secret) → `process.env.TTS_PROVIDER` → default `"elevenlabs"`. `synthesizeWithFallback` tries the resolved provider, and if it is `edge` and throws, retries once with ElevenLabs.

### B2. Edge driver — `src/lib/pipeline/tts-edge.ts`
- `npm install msedge-tts` (registry works; the lib speaks the WebSocket protocol to `speech.platform.bing.com`). Use its `MsEdgeTTS` class: `setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3)` then `toStream`/collect to Buffer. If `msedge-tts`'s API differs at install time, read `node_modules/msedge-tts/README.md` and adapt — keep the driver <100 lines.
- **Voice map** (Strata key → Edge voice), export as `EDGE_VOICE_MAP`:
  - `adam` → `en-US-AndrewMultilingualNeural` (warm male)
  - `rachel` → `en-US-AvaMultilingualNeural` (clear female)
  - `bella` → `en-US-AriaNeural` (soft female)
  - unknown key → pass through as a literal Edge voice name if it matches `/^[a-z]{2}-[A-Z]{2}-\w+Neural$/`, else default to `adam`'s mapping.
- `pace: "sleep"` → SSML/prosody `rate="-15%"`; normal → default.
- **Chunking**: Edge rejects very long inputs. Split text into ≤3,000-char chunks on sentence boundaries (reuse the regex approach in `src/lib/pipeline/claude.ts`'s splitter or write a 10-line splitter), synthesize sequentially, `Buffer.concat`. MP3 frames concatenate fine at the same bitrate.
- No API key needed. Wrap every network call in try/catch → throw a descriptive Error (the fallback layer catches it).

### B3. ElevenLabs driver — `src/lib/pipeline/tts-elevenlabs.ts`
Thin adapter around the EXISTING synthesis code in `src/lib/pipeline/elevenlabs.ts` (find the function that turns narration text + voiceId into an MP3 buffer — it's the one calling the `/v1/text-to-speech/{voice}` REST endpoint). Do not duplicate logic; import and delegate. Map Strata voice keys via the existing `VOICE_OPTIONS`/`getVoiceByKey` in `src/lib/voice-options.ts` (each option already carries an ElevenLabs voice id).

### B4. Wiring
In `src/lib/pipeline/elevenlabs.ts`, `generateEpisodeNarration` (and the intro/commentary speech paths if separate) currently call ElevenLabs directly for **speech**. Replace those call sites with `synthesizeWithFallback(...)`. **Leave `generateEpisodeAtmosphere` / SFX calls untouched** (ElevenLabs-only). Persist which provider produced each episode's narration: add nullable `episodes.tts_provider varchar(20)` — migration `033_tts_provider.sql` (`alter table episodes add column if not exists tts_provider varchar(20);`) + the same column in `shared/schema.ts` + baseline. Set it from the `synthesizeWithFallback` result.

### B5. Admin + docs
- Admin settings page already renders anything in `SETTING_KEYS`; adding the key is enough. Add `TTS_PROVIDER=elevenlabs` (commented `# or "edge" — free Microsoft neural voices`) to `.env.example`.
- README “Architecture” bullet + PRD §5 row: “AI — Narration: ElevenLabs or Microsoft Edge neural voices (free) behind a TTS driver; SFX/atmosphere always ElevenLabs.”

### B6. Tests (CI-runnable, no network)
`src/lib/pipeline/__tests__/tts.test.ts`:
- voice mapping (all three keys → expected Edge names; raw Edge name passthrough; junk → default),
- chunker (splits on sentences, never mid-word, respects 3,000 cap, round-trips text),
- provider resolution (env/setting/default) with mocked `getSetting`,
- fallback: a fake edge driver that throws → elevenlabs driver called, provider reported `"elevenlabs"` (inject drivers via a test-only factory parameter rather than network mocks).
Live synthesis can't run in CI or this sandbox (WebSocket egress blocked) — say so in the PR body; the fallback path is the safety net in production.

**PR title**: `feat(tts): Microsoft Edge neural voices as free narration provider (ElevenLabs fallback + SFX)`.

---

## 4. Workstream C — remaining review items, in order

Each = one PR, same process. Specs are terse but complete; reread `docs/REVIEW_2026-07.md` for rationale.

1. **Interactive transcript** (review item 9): store per-paragraph offsets when narration is synthesized (the TTS chunker from B2 gives you text chunks; estimate offsets by cumulative chunk duration — `estimateMp3DurationSecs` exists in `elevenlabs.ts`). Schema: `episodes.transcript_cues jsonb` (`[{startSec, text}]`), migration 034. Player: render transcript as `<p data-start>` blocks; highlight the block where `currentTime` falls (context already exposes it); click → `player.seek(startSec)`. Fallback (no cues): current static rendering.
2. **“Today’s episode” hero + streaks in nav** (item 11): library page hero card = most-recent in-progress episode (`/api/library` already returns per-book progress) with artwork + “Continue · Ep N — 12 min left”; streak flame + count in `AppNav` from `/api/account/summary`.
3. **Landing: real audio sample** (item 12): a small inline player on the landing using ep 1’s public stream URL (`/api/episodes/{id}/audio` is public for free-preview) with the stroke Play icon; waitlist form must actually POST somewhere or be removed — check `src/components/ui/waitlist-form.tsx` for the silent-discard bug and fix or delete.
4. **R2 driver** (finish `src/lib/storage/r2.ts`): implement per the header comment with `@aws-sdk/client-s3` + presigner; env `R2_ACCOUNT_ID/ACCESS_KEY_ID/SECRET_ACCESS_KEY/BUCKET`; unit-test key→command mapping with mocked client.
5. **Pipeline audible defects** (item 14): abridgment as sentence-range cut-lists (LLM returns `[{startSentence, endSentence}]` indices against a numbered sentence list; slice locally — kills the mid-sentence prefix fallback in `generateAbridgments`); more than one atmosphere loop per episode (loop with crossfade in `mixEpisodeAudio`’s filtergraph); per-job cost capture columns on `pipeline_jobs` + quota stop.
6. **Commentary as a time-synced layer** (item 10): commentary markers on the scrubber (episode has `durationNarrationSecs`/`durationCommentarySecs`; commentary starts at narration end in the mix) + a narration-only vs guided toggle in the options sheet (dual-track users already have narration-only implicitly).
7. **Imagen house style** (item 6): constrain the image prompt in `src/lib/pipeline/imagen.ts` with a fixed palette/texture directive per book (seed a `books.art_style` text column) so shelves cohere; make images durable via the storage driver (currently still `public/`).

---

## 5. Definition of done, per PR

- CI green; squash-merged; branch reset for the next PR.
- Runtime behavior demonstrated (Playwright walkthrough for UI, curl for APIs) — screenshots attached for UI PRs.
- `.env.example` / README / PRD updated when config or architecture changed.
- No emoji, no raw hex, no second icon set, no `public/` audio, no `users.authId`, no JWT-derived entitlement — these are regressions and will be caught in review.
