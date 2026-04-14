# Task 01 — Database & Authentication

**Status:** ✅ Complete

## What & Why
Set up user authentication and the database schema so every other feature has a stable foundation — user accounts, session management, shared data schema, and subdomain routing architecture.

**Implementation note:** Originally planned with Supabase, but switched to custom JWT + bcrypt + Drizzle ORM + Replit PostgreSQL after task started. No Supabase anywhere in the codebase.

## Done looks like
- Users can sign up, sign in, and sign out
- Auth state is reflected in the nav (signed-in name vs. "Sign In" button)
- Database tables exist for: `users`, `books`, `episodes`, `user_progress`, `notes`, `pipeline_jobs`
- Protected routes redirect unauthenticated users to sign-in
- Free vs. Pro tier is stored on the user record and enforced at the route level
- `www.` (or root `/`) serves the marketing landing page
- `app.` serves the authenticated app (library, player, account)
- Cross-subdomain JWT cookies work in production
- Signed-in users visiting the marketing page see "Go to App" instead of the sign-up CTA

## Out of scope
- Stripe payment flow (subscriptions task)
- Social/OAuth login beyond email
- Admin dashboard

## Tasks
1. **Database schema** — Tables for `users` (with `tier` field), `books`, `episodes`, `user_progress`, `notes`, `pipeline_jobs` via Drizzle ORM
2. **JWT auth** — `bcrypt` password hashing, JWT tokens, `httpOnly` cookies with cross-subdomain domain scoping
3. **Subdomain routing middleware** — Next.js middleware routes `www.*` / root to marketing, `app.*` to app shell; in dev uses `/app/*` path prefix
4. **Auth UI** — Sign-up and sign-in pages with form validation and error feedback
5. **Session-aware landing page** — Detect signed-in state on marketing page; swap hero CTA
6. **Admin flag** — `isAdmin` boolean on users; middleware enforces admin-only routes

## Relevant files
- `src/middleware.ts`
- `src/lib/auth.ts`
- `shared/schema.ts`
- `src/app/api/auth/signin/route.ts`
- `src/app/api/auth/signup/route.ts`
- `src/app/api/auth/signout/route.ts`
- `src/app/api/auth/me/route.ts`
- `src/app/app/signin/page.tsx`
- `src/app/app/signup/page.tsx`
