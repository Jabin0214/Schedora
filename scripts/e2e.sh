#!/usr/bin/env bash
#
# Runs the browser tests in Frontend/e2e against a real backend and a real PostgreSQL database.
# Both are started here just for the tests and removed afterwards. The live database, Google and
# the AI provider are never contacted, so this is safe to run on the computer that serves Schedora.
#
#   ./scripts/e2e.sh                 run everything
#   ./scripts/e2e.sh -g "tenant"     run matching tests (arguments go to Playwright)
#   E2E_SERVE=1 ./scripts/e2e.sh     only start the test server and keep it open

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/schedora-e2e.XXXXXX")"
APP_DIR="$WORK_DIR/app"
DB_DIR="$WORK_DIR/db"
APP_PID=""
AI_PID=""

fail() { echo "$1" >&2; exit 1; }

# initdb and pg_ctl refuse to run as root, which is the user in most containers.
as_db_user() {
  if [[ "$(id -u)" == 0 ]]; then
    (cd / && runuser -u postgres -- "$@")
  else
    "$@"
  fi
}

cleanup() {
  [[ -n "$APP_PID" ]] && kill "$APP_PID" 2>/dev/null || true
  [[ -n "$AI_PID" ]] && kill "$AI_PID" 2>/dev/null || true
  [[ -f "$DB_DIR/postmaster.pid" ]] && as_db_user "$PG_BIN/pg_ctl" -D "$DB_DIR" -m immediate stop >/dev/null || true
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT
trap 'exit 130' INT TERM HUP

free_port() {
  node -e 'const s = require("net").createServer().listen(0, "127.0.0.1", () => { console.log(s.address().port); s.close(); })'
}

PG_BIN=""
for candidate in \
  "$(dirname "$(command -v initdb || echo /none/initdb)")" \
  /usr/lib/postgresql/*/bin \
  /opt/homebrew/opt/postgresql*/bin \
  /usr/local/opt/postgresql*/bin \
  /Applications/Postgres.app/Contents/Versions/latest/bin; do
  [[ -x "$candidate/initdb" ]] && PG_BIN="$candidate"
done
[[ -n "$PG_BIN" ]] || fail "PostgreSQL is not installed (macOS: brew install postgresql@16)."
[[ -d "$ROOT_DIR/Frontend/node_modules/@playwright/test" ]] || fail "Run 'npm ci' in Frontend first."

echo "Building..."
dotnet publish "$ROOT_DIR/Backend/InspectionApi.csproj" -c Release -o "$APP_DIR" --nologo -v quiet
# The committed build in Backend/wwwroot can be older than the sources.
rm -rf "$APP_DIR/wwwroot"
(cd "$ROOT_DIR/Frontend" && npx tsc -b && npx vite build --outDir "$APP_DIR/wwwroot" --emptyOutDir --logLevel warn)

# appsettings.local.json overrides everything set below, and on the live computer it names the
# real database. Publishing leaves it out; stop if that ever changes.
[[ ! -e "$APP_DIR/appsettings.local.json" ]] || fail "Refusing to run: the build contains appsettings.local.json."

echo "Starting the test database..."
DB_PORT="$(free_port)"
mkdir "$DB_DIR"
if [[ "$(id -u)" == 0 ]]; then
  chmod 755 "$WORK_DIR"
  chown postgres "$DB_DIR"
fi
as_db_user "$PG_BIN/initdb" -D "$DB_DIR" -U schedora_e2e --auth=trust -E UTF8 --locale=C >/dev/null
as_db_user "$PG_BIN/pg_ctl" -D "$DB_DIR" -l "$DB_DIR/server.log" -w \
  -o "-p $DB_PORT -c listen_addresses=127.0.0.1 -c unix_socket_directories='' -c fsync=off" start >/dev/null
DB_URL="postgresql://schedora_e2e@127.0.0.1:$DB_PORT"
"$PG_BIN/psql" -q "$DB_URL/postgres" -c 'CREATE DATABASE schedora_e2e'
"$PG_BIN/psql" -q -v ON_ERROR_STOP=1 "$DB_URL/schedora_e2e" -f "$ROOT_DIR/Frontend/e2e/base-schema.sql"

echo "Starting the backend..."
AI_PORT="$(free_port)"
node "$ROOT_DIR/Frontend/e2e/fake-ai.mjs" "$AI_PORT" &
AI_PID=$!

APP_PORT="$(free_port)"
export E2E_BASE_URL="http://127.0.0.1:$APP_PORT"
export E2E_USERNAME="${E2E_USERNAME:-e2e}" E2E_PASSWORD="${E2E_PASSWORD:-e2e-password}"
export E2E_MCP_KEY="only-for-the-end-to-end-tests-0123456789"
cd "$APP_DIR"
# Started from the published folder, where there are no local settings and no Google credentials.
env \
  ASPNETCORE_ENVIRONMENT=E2E \
  ASPNETCORE_URLS="$E2E_BASE_URL" \
  DOTNET_ROLL_FORWARD="${DOTNET_ROLL_FORWARD:-Major}" \
  ConnectionStrings__DefaultConnection="Host=127.0.0.1;Port=$DB_PORT;Database=schedora_e2e;Username=schedora_e2e" \
  Jwt__Secret="only-for-the-end-to-end-tests-0123456789" \
  Auth__Credentials__Username="$E2E_USERNAME" \
  Auth__Credentials__Password="$E2E_PASSWORD" \
  Google__CredentialsJson= Google__CredentialsPath=none Google__CalendarId= Google__SheetId= \
  Mcp__ApiKey="$E2E_MCP_KEY" \
  Ai__BaseUrl="http://127.0.0.1:$AI_PORT" Ai__ApiKey=e2e NO_PROXY=127.0.0.1 \
  dotnet InspectionApi.dll >"$WORK_DIR/backend.log" 2>&1 &
APP_PID=$!

for _ in {1..60}; do
  curl -fsS --noproxy '*' "$E2E_BASE_URL/api/health" >/dev/null 2>&1 && break
  kill -0 "$APP_PID" 2>/dev/null || { cat "$WORK_DIR/backend.log"; fail "The backend did not start."; }
  sleep 0.5
done
if grep -q "Database connection failed" "$WORK_DIR/backend.log"; then
  cat "$WORK_DIR/backend.log"
  fail "The database setup at startup failed."
fi

if [[ -n "${E2E_SERVE:-}" ]]; then
  # scripts/demo.sh fills the database first.
  [[ -z "${E2E_SEED:-}" ]] || node "$E2E_SEED"
  echo "Test server: $E2E_BASE_URL (user $E2E_USERNAME, password $E2E_PASSWORD). Ctrl+C stops it."
  echo "Database: $DB_URL/schedora_e2e    Backend log: $WORK_DIR/backend.log"
  wait "$APP_PID"
  exit
fi

cd "$ROOT_DIR/Frontend"
STATUS=0
npx playwright test --config e2e/playwright.config.ts "$@" || STATUS=$?

# A request the browser shrugged off can still have failed in the backend.
if grep -E "未处理的异常|失败, ID|failed executing" -i "$WORK_DIR/backend.log" | grep -v Calendar | tail -20 | grep .; then
  echo "The backend logged the errors above."
  [[ "$STATUS" != 0 ]] || STATUS=1
fi
exit "$STATUS"
