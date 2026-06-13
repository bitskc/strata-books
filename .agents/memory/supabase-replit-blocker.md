---
name: Supabase packages blocked on Replit
description: @supabase/ssr and @supabase/supabase-js cannot be npm-installed on Replit due to protobufjs security policy block.
---

## Rule
Never attempt to install `@supabase/ssr` or `@supabase/supabase-js` on this Replit environment.

**Why:** Replit's package firewall blocks `protobufjs` (a transitive dependency). `npm install` will always fail with a 403 error.

**How to apply:**
- If GitHub collaborators push Supabase-auth code, restore custom JWT auth (bcrypt + jose) instead.
- Stub `src/lib/supabase/server.ts` and `src/lib/supabase/client.ts` so they don't import from `@supabase/*` — callers check `isSupabaseConfigured()` (returns false) and skip Supabase logic.
- Auth layer: bcryptjs (password hashing) + jose (JWT) + `strata_session` HTTP-only cookie.
- DB still uses Drizzle ORM against Replit's built-in PostgreSQL (`DATABASE_URL`), NOT Supabase.
- `password_hash` column exists on the `users` table in the DB even if removed from the Drizzle schema — add it back to `shared/schema.ts` as `passwordHash: text("password_hash")`.
