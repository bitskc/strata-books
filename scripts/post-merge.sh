#!/bin/bash
set -uo pipefail

# Post-merge setup for Strata.
# Idempotent and non-interactive: installs deps and syncs the DB schema.

echo "[post-merge] Installing dependencies…"
install_log="$(mktemp)"
if npm install --no-audit --no-fund --prefer-offline > "$install_log" 2>&1; then
  echo "[post-merge] Dependencies installed."
else
  # The package firewall blocks protobufjs (Critical CVE) for ALL versions.
  # protobufjs is a transitive dep of inngest (via @grpc/grpc-js and the
  # OpenTelemetry exporters), so a clean `npm install` cannot complete in this
  # environment. This is a known, unavoidable constraint — tolerate ONLY this
  # specific firewall block and continue. Any other npm failure is fatal.
  if grep -q "package-firewall.replit.local" "$install_log" \
     && grep -qi "protobufjs" "$install_log"; then
    echo "[post-merge] WARNING: npm install blocked by the package firewall on" \
         "protobufjs (Critical CVE). This is a known environment constraint;" \
         "continuing without it."
  else
    echo "[post-merge] ERROR: npm install failed for an unexpected reason:" >&2
    cat "$install_log" >&2
    rm -f "$install_log"
    exit 1
  fi
fi
rm -f "$install_log"

echo "[post-merge] Pushing Drizzle schema to the database…"
if ! npm run db:push -- --force; then
  echo "[post-merge] ERROR: drizzle db:push failed." >&2
  exit 1
fi

echo "[post-merge] Done."
