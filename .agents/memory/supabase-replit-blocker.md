---
name: protobufjs firewall block breaks full npm installs (mis-blamed on Supabase)
description: Replit's package firewall 403-blocks protobufjs (Critical CVE), a transitive dep, so any full `npm install` on this project fails — but Supabase packages themselves are fine.
---

## The real constraint (re-validated 2026-06-13)
Replit's package firewall **blocks `protobufjs@7.5.4`** with HTTP 403 ("Blocked by Security Policy / Critical CVE", host `package-firewall.replit.local`). `protobufjs` is a **transitive** dependency in this project's lockfile (pulled via `inngest`/grpc-style deps, not by Supabase). Therefore **any full `npm install` that re-resolves the whole tree fails**, even when installing something unrelated like `jose`/`bcryptjs`.

Note: `npm ls protobufjs` shows empty because it is not materialized in `node_modules` — the running app never imports it, so dev works fine despite the broken install path.

## What was WRONG before (two stale extremes)
1. Old: "never install Supabase packages, the firewall blocks protobufjs." → wrong attribution: Supabase is not the cause.
2. Over-correction: "protobufjs is not a dependency, installs are clean." → also wrong: it IS a transitive dep and full installs DO 403.

**Truth:** `@supabase/ssr` + `@supabase/supabase-js` install fine *in isolation* (no protobufjs of their own). The block is a project-wide transitive-dep problem.

## How to apply
- **Do not run a full `npm install` / `installLanguagePackages` here expecting success** — it 403s on protobufjs. The skill rule applies: a 403 from `package-firewall.replit.local` is a security block; do not retry it.
- To add a package that is **already present in `node_modules`** (e.g. `jose`, `bcryptjs`), edit `package.json` manifest by hand at the installed version instead of running the installer.
- Supabase still needs its env vars (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, service role key); Supabase SQL under `supabase/migrations/` is applied Supabase-side, not via Drizzle on Replit Postgres.
- Real fix for installability would be removing/replacing whatever pulls protobufjs (inngest) or getting the CVE block lifted — out of scope for routine work.
- Post-merge setup (`scripts/post-merge.sh`, configured in `.replit [postMerge]`) tolerates ONLY this specific block: it greps the npm log for `package-firewall.replit.local` + `protobufjs` and continues; any other npm failure stays fatal. So merges no longer fail on this unavoidable 403.
