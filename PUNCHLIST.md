# Strata Punchlist

Ordered by deployment risk. Each item is a discrete, committable fix.

---

## P0 — Fix before any deployment

- [ ] **SEC-1: Remove `user_metadata.isAdmin` trust from middleware**
  - File: `src/middleware.ts`
  - Only trust `app_metadata.isAdmin`. Remove the `userIsAdmin` fallback.
  - File: `src/lib/user-profile.ts`
  - Hardcode `isAdmin: false` and `tier: "free"` regardless of auth metadata values.

- [ ] **SEC-2: Configure Inngest signing key**
  - File: `src/app/api/inngest/route.ts`
  - Set `INNGEST_SIGNING_KEY` env var and pass it to `serve()` config.
  - Without this, anyone can trigger unlimited pipeline jobs and burn API credits.

- [ ] **SEC-3: Sync tier to Supabase auth metadata in Stripe webhook**
  - File: `src/app/api/billing/webhook/route.ts`
  - After `updateUserFromSubscription` updates the DB, use Supabase admin SDK to call `auth.admin.updateUserById()` to set `user_metadata.tier`.
  - Without this, cancelled subscribers keep Pro access forever.

- [ ] **SEC-4: Replace NODE_ENV gate on dev-role endpoint**
  - File: `src/app/api/account/dev-role/route.ts`
  - Gate behind an explicit `ENABLE_DEV_CONTROLS` env var instead of `NODE_ENV !== "production"`.

- [ ] **SEC-5: Add rate limiting + prompt length cap on chat**
  - File: `src/app/api/chat/messages/route.ts`
  - Add `MAX_PROMPT_LENGTH` (e.g. 5000 chars), reject longer inputs.
  - Add per-user rate limiting (e.g. 20 messages/minute).
  - File: `src/app/api/auth/signin/route.ts`, `src/app/api/auth/signup/route.ts`
  - Add IP-based rate limiting (e.g. 10 requests/minute).

---

## P1 — Fix before beta users

- [ ] **ARCH-1: Move `ensureUserProfileFromAuthUser` out of `getSession()`**
  - File: `src/lib/auth.ts`
  - Remove the `ensureUserProfileFromAuthUser` call from `getSession()`.
  - Keep it only in `src/app/api/auth/signup/route.ts`.
  - Eliminates a DB write on every authenticated request.

- [ ] **ARCH-2: Add unique constraint on `user_progress(user_id, book_id, episode_id)`**
  - New migration file.
  - File: `src/app/api/progress/route.ts`
  - Switch to `INSERT ... ON CONFLICT DO UPDATE` (Drizzle `onConflictDoUpdate`).

- [ ] **ARCH-3: Add unique constraint on `episodes(book_id, episode_number)`**
  - New migration file.
  - File: `src/lib/inngest/pipeline.ts`
  - Use `onConflictDoUpdate` or `onConflictDoNothing` for episode inserts.

- [ ] **SEC-6: Enable RLS on all Supabase tables**
  - New migration file.
  - Enable RLS on `users`, `books`, `episodes`, `user_progress`, `notes`, `highlights`, `chat_threads`, `chat_messages`, `pipeline_jobs`.
  - Add policies that restrict direct PostgREST access (app uses server-side connection only).

- [ ] **SEC-7: Validate episode-book relationships and tier on write endpoints**
  - Files: `src/app/api/progress/route.ts`, `src/app/api/notes/route.ts`, `src/app/api/highlights/route.ts`
  - Verify `episodeId` belongs to `bookId`.
  - Enforce tier-based access: free users cannot write to Pro-only episodes.

- [ ] **ARCH-4: Add pagination to list endpoints**
  - Files: `src/app/api/library/route.ts`, `src/app/api/notes/route.ts`, `src/app/api/highlights/route.ts`, `src/app/api/chat/threads/route.ts`, `src/app/api/chat/messages/route.ts`, `src/app/api/pipeline/jobs/route.ts`
  - Add `?limit=N&cursor=X` query params with defaults.

- [ ] **ARCH-5: Fix library route to not load all episodes**
  - File: `src/app/api/library/route.ts`
  - Use aggregation or subquery per book instead of loading every episode row into memory.

- [ ] **ARCH-6: Delete dead `runner.ts` and unused dependencies**
  - Delete: `src/lib/pipeline/runner.ts`
  - Move `StepLog` type to a shared file if still referenced.
  - Remove `bcryptjs`, `jose`, `@types/bcryptjs` from `package.json`.
  - New migration: drop `password_hash` column from `users`.

---

## P2 — Fix before public launch

- [ ] **PLAYER-1: Build custom player controls**
  - File: `src/app/app/library/[bookId]/episodes/[episodeId]/page.tsx`
  - Add ±15s skip buttons.
  - Add playback speed selector (0.5x – 2x).
  - Add sleep timer (15m / 30m / 45m / end of episode).
  - Replace bare `<audio controls>` with custom UI shell.

- [ ] **UI-1: Add responsive mobile nav**
  - File: `src/components/app/app-nav.tsx`
  - Add hamburger menu toggle with `md:hidden`.
  - Hide inline links behind `hidden md:flex`.

- [ ] **A11Y-1: Add label/input associations**
  - Files: `src/components/ui/auth-form.tsx`, `src/app/app/chat/page.tsx`, `src/app/admin/pipeline/page.tsx`
  - Add `id` to every `<input>` and matching `htmlFor` to every `<label>`.
  - Add `aria-label` to inputs without visible labels.

- [ ] **A11Y-2: Fix color contrast**
  - File: `src/app/globals.css` or all pages
  - Change muted text from `#8B7D6B` to at least `#A69A8A` (4.5:1 ratio on dark backgrounds).

- [ ] **A11Y-3: Restore focus indicators**
  - All files with `focus:outline-none`
  - Replace with `focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A84C]`.

- [ ] **UI-2: Add error boundaries**
  - Create `src/app/error.tsx` and `src/app/app/error.tsx` with retry button and user-friendly messaging.

- [ ] **UI-3: Fix landing page dead button**
  - File: `src/app/page.tsx`
  - Wire "See How It Works" to scroll to `#features` or remove it.

- [ ] **UI-4: Chat auto-scroll and failure rollback**
  - File: `src/app/app/chat/page.tsx`
  - Auto-scroll to bottom on new messages.
  - Remove optimistic message on POST failure.
  - Disable send button while request is in flight.

- [ ] **UI-5: Stop pipeline polling when idle**
  - File: `src/app/admin/pipeline/page.tsx`
  - Clear interval when no active/pending jobs remain.
  - Pause polling when tab is backgrounded (`visibilitychange`).

---

## P3 — Polish

- [ ] **ARCH-7: Extract shared `requireAuthProfile()` helper**
  - Deduplicate the auth-guard + profile-lookup pattern across 6+ API routes.

- [ ] **ARCH-8: Fix SSL cert validation for remote DB**
  - File: `src/lib/db.ts`
  - Set `rejectUnauthorized: true` and supply Supabase root CA, or use connection pooler.

- [ ] **ARCH-9: Configure connection pool sizing**
  - File: `src/lib/db.ts`
  - Set `max`, `idleTimeoutMillis`, `connectionTimeoutMillis` on `pg.Pool`.

- [ ] **ARCH-10: Improve pipeline Claude JSON parsing**
  - File: `src/lib/pipeline/claude.ts`
  - Strip markdown code fences before regex. Use full 60-char `startMarker` match.

- [ ] **ARCH-11: Add pipeline failure cleanup**
  - File: `src/lib/inngest/pipeline.ts`
  - On error, delete partial episodes for the book or support resume from last step.

- [ ] **SEC-8: Add Stripe webhook idempotency**
  - File: `src/app/api/billing/webhook/route.ts`
  - Store processed `event.id` values; skip duplicates.

- [ ] **SEC-9: Exclude `rawText` from admin pipeline detail query**
  - File: `src/app/api/pipeline/jobs/[bookId]/route.ts`
  - Use explicit column selection instead of `select()`.

- [ ] **UI-6: Extract shared `formatTime` utility**
  - Deduplicate across 4 files into `src/lib/format.ts`.

- [ ] **UI-7: Add `loading.tsx` route-level skeletons**
  - Create for `src/app/app/library/`, `src/app/app/chat/`, etc.

- [ ] **UI-8: Add `<meta name="theme-color">` and body class**
  - File: `src/app/layout.tsx`
  - Add `className="bg-[#0F0B08] text-[#F5F0E8] antialiased"` to `<body>`.
  - Export `viewport` with `themeColor: '#0F0B08'`.

- [ ] **UI-9: Fix `useSearchParams` Suspense boundary**
  - File: `src/app/app/library/page.tsx`
  - Wrap in `<Suspense>` or extract to a child component.

- [ ] **UI-10: Replace `<a>` with `<Link>` in auth pages**
  - Files: `src/app/app/signin/page.tsx`, `src/app/app/signup/page.tsx`

- [ ] **MISC-1: Stop `TOKEN_REFRESHED` from triggering `/api/auth/me`**
  - File: `src/lib/session-context.tsx`
  - Only call `refresh()` on `SIGNED_IN`, not `TOKEN_REFRESHED`.

- [ ] **MISC-2: Fix ElevenLabs `[pause]` text marker**
  - File: `src/lib/pipeline/elevenlabs.ts`
  - Generate narration and commentary as separate files; concatenate with silence in FFmpeg.
