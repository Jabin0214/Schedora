#!/usr/bin/env bash
#
# Starts a trial Schedora on this computer, filled with made-up properties, to look around and try things.
#
#   ./scripts/demo.sh
#
# Open the address it prints and sign in with demo / demo. Ctrl+C, or closing the window, stops it and
# deletes everything that was entered. It is the test server of scripts/e2e.sh: it has a temporary
# database of its own and never reads appsettings.local.json or contacts the live database, Google or
# the AI provider.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[[ -d "$ROOT_DIR/Frontend/node_modules/@playwright/test" ]] || (cd "$ROOT_DIR/Frontend" && npm ci)

export E2E_SERVE=1
export E2E_SEED="$ROOT_DIR/Frontend/e2e/demo-data.mjs"
export E2E_USERNAME=demo E2E_PASSWORD=demo
# Puts a bar on every page that says this is not the real site.
export VITE_DEMO=1
exec "$ROOT_DIR/scripts/e2e.sh"
