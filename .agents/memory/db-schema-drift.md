---
name: Live DB drifts behind shared/schema.ts
description: Runtime "column X does not exist" 500s (e.g. signin/signup) come from the live Postgres lagging the Drizzle schema; sync the DB.
---

## Symptom
Auth (or other) endpoints 500 with Postgres `42703 column "<x>" does not exist`. The failing query is a Drizzle `select()` / `.returning()` that lists every column in `shared/schema.ts`, so a single missing column breaks the whole route (signin AND signup both do full-column selects).

## Root cause
The live Replit Postgres can lag `shared/schema.ts`. New columns/tables get added to the schema (often via GitHub-collaborator pushes) without anyone running a migration, so the DB never gets them.

**Why it recurs:** `shared/schema.ts` is the source of truth, but there is no automatic apply step in dev — you must run it by hand.

## How to apply / fix
- Diagnose: `psql "$DATABASE_URL" -c "\d users"` (or the relevant table) and diff against `shared/schema.ts`.
- Conventional fix: `npm run db:push` (drizzle-kit). Note drizzle.config reads `DATABASE_DIRECT_URL ?? DATABASE_URL` — push/migrate want the direct (non-pooler) URL.
- Surgical / coordination-safe fix (preferred when another agent is actively building tables you'd otherwise create): idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS ...` for just the missing columns. Match schema types/defaults exactly, and name unique constraints `<table>_<col>_unique` so a later `db:push` sees no diff.
- Always verify end-to-end (signup -> signin -> wrong-password 401) after, not just that the column exists.
- Post-merge context (no TTY): `drizzle-kit push --force` (0.31.x) can STILL hit an interactive data-loss prompt (e.g. "add unique constraint to table with rows… truncate?") and then crash with "Interactive prompts require a TTY". Keep the schema in sync so push is a no-op; when a pending constraint exists but data doesn't violate it, add it with a non-destructive `ALTER TABLE ... ADD CONSTRAINT` (don't let `--force` truncate seeded data). In `scripts/post-merge.sh` db:push is wrapped in `if ! ...; then exit 1` because the script uses `set -uo pipefail` (no `-e`).
