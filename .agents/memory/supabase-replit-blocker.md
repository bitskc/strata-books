---
name: Supabase packages install fine on Replit
description: Earlier belief that @supabase/ssr and @supabase/supabase-js are blocked by Replit's package firewall was WRONG — they install cleanly.
---

## Corrected fact (re-validated 2026-06-13)
`@supabase/ssr` and `@supabase/supabase-js` **install successfully on Replit** (~11 packages, a few seconds). `protobufjs` is **not** a dependency of `@supabase/supabase-js` v2, so the previously-feared firewall block does not occur.

**Why this note exists:** An earlier session recorded a hard rule "never install Supabase packages, the firewall blocks protobufjs." That claim was stale/incorrect. A clean ground-truth install in a temp dir contradicted it. Trust the live install over the old rule.

**How to apply:**
- The Supabase-based branch can run on Replit without stubbing `src/lib/supabase/*` or reverting to custom JWT auth.
- Supabase still needs its env vars configured (e.g. `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, service role key) — see `.env.local.example` on the branch.
- Supabase SQL under `supabase/migrations/` is applied to the Supabase project, not via Drizzle against Replit's built-in PostgreSQL.
