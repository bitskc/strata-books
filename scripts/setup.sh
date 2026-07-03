#!/bin/bash
set -euo pipefail

# Generic local setup for Strata — install dependencies and sync the database
# schema. Idempotent and non-interactive. (Replaces the old Replit post-merge
# hook; deploy platforms run their own install/build, so this is for local dev.)

echo "[setup] Installing dependencies…"
npm install --no-audit --no-fund

echo "[setup] Pushing the Drizzle schema (shared/schema.ts) to \$DATABASE_URL…"
if [ -z "${DATABASE_URL:-}" ]; then
  echo "[setup] ERROR: DATABASE_URL is not set. Copy .env.example to .env.local" >&2
  echo "        and set DATABASE_URL before running setup." >&2
  exit 1
fi
npm run db:push -- --force

echo "[setup] Done."
