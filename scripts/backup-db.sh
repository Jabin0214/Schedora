#!/usr/bin/env bash
# Backs up the Schedora database to files on this computer, and restores one into an empty database.
# Works with the bash 3.2 that comes with macOS. Needs node, and PostgreSQL client tools that are
# at least as new as the server (macOS: brew install libpq).
set -euo pipefail
umask 077

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONFIG_FILE="${SCHEDORA_CONFIG:-$ROOT_DIR/Backend/appsettings.local.json}"
BACKUP_DIR="${SCHEDORA_BACKUP_DIR:-$HOME/SchedoraBackups}"
KEEP_DAILY="${SCHEDORA_KEEP_DAILY:-30}"
KEEP_MONTHLY="${SCHEDORA_KEEP_MONTHLY:-12}"
# launchd starts jobs with a short PATH.
export PATH="/opt/homebrew/opt/libpq/bin:/usr/local/opt/libpq/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

REQUIRED_TABLES="Properties TenantContacts InspectionTasks InspectionRecords Workflows WorkflowChecklistItems TaskTypes TemplateInspectionTypes GeneralTemplates SystemSettings"
# Databases last started by an older version do not have these yet. In the order they were added, those added
# together joined by a comma: once one exists, the others of its group and all earlier groups have to be there.
NEWER_TABLES="Buildings,PropertyDetails,Tenancies Records Documents"

usage() {
  cat <<'EOF'
Usage: ./scripts/backup-db.sh <command>

Commands:
  backup          Save the live database to a new file, check it, and remove old files
  list            Show the saved backups
  check <file>    Check that a backup file is readable and holds every table
  restore <file>  Restore a backup into an EMPTY database. Set the target first:
                  SCHEDORA_RESTORE_CONNECTION='Host=...;Port=5432;Database=...;Username=...;Password=...'

Settings (environment variables):
  SCHEDORA_BACKUP_DIR    Where backups are kept (default ~/SchedoraBackups)
  SCHEDORA_KEEP_DAILY    How many recent backups to keep (default 30)
  SCHEDORA_KEEP_MONTHLY  How many first-of-the-month backups to keep (default 12)
EOF
}

fail() { echo "Error: $*" >&2; exit 1; }

need() {
  local tool
  for tool in "$@"; do
    command -v "$tool" >/dev/null 2>&1 || fail "$tool was not found. For the PostgreSQL tools run: brew install libpq"
  done
}

# Turns the app's .NET connection string (read from stdin) into PG* variables. They go through the
# environment, so the password never shows in the process list.
use_connection() {
  local settings
  settings="$(node -e '
    const text = require("fs").readFileSync(0, "utf8").trim();
    const values = {};
    for (const m of text.matchAll(/([^=;]+)=("(?:[^"]|"")*"|\x27(?:[^\x27]|\x27\x27)*\x27|[^;]*)/g)) {
      let v = m[2].trim();
      if (/^".*"$/s.test(v)) v = v.slice(1, -1).replace(/""/g, "\"");
      else if (/^\x27.*\x27$/s.test(v)) v = v.slice(1, -1).replace(/\x27\x27/g, "\x27");
      values[m[1].trim().toLowerCase().replace(/\s/g, "")] = v;
    }
    const pick = (...names) => names.map(n => values[n]).find(v => v) || "";
    const host = pick("host", "server");
    let port = pick("port") || "5432";
    // Supabase serves pg_dump on the session port, not on the transaction pooler port.
    if (host.endsWith(".pooler.supabase.com") && port === "6543") port = "5432";
    const mode = pick("sslmode").toLowerCase().replace("verifyca", "verify-ca").replace("verifyfull", "verify-full");
    const out = {
      PGHOST: host, PGPORT: port, PGDATABASE: pick("database"),
      PGUSER: pick("username", "userid", "user"), PGPASSWORD: pick("password"),
      PGSSLMODE: mode || "prefer", PGSSLROOTCERT: pick("rootcertificate"),
    };
    if (!out.PGHOST || !out.PGDATABASE || !out.PGUSER) process.exit(1);
    for (const [k, v] of Object.entries(out))
      if (v) console.log(`export ${k}=\x27${v.replace(/\x27/g, "\x27\\\x27\x27")}\x27`);
  ')" || fail "The connection string has no host, database or username."
  eval "$settings"
  export PGCONNECT_TIMEOUT=20
}

use_live_database() {
  [[ -f "$CONFIG_FILE" ]] || fail "$CONFIG_FILE was not found."
  local connection
  connection="$(node -e '
    const text = require("fs").readFileSync(process.argv[1], "utf8").replace(/^\uFEFF/, "");
    process.stdout.write((JSON.parse(text).ConnectionStrings || {}).DefaultConnection || "");
  ' "$CONFIG_FILE")" || fail "Could not read $CONFIG_FILE."
  [[ -n "$connection" ]] || fail "$CONFIG_FILE has no ConnectionStrings:DefaultConnection."
  use_connection <<<"$connection"
}

check_file() {
  local file="$1" contents group table tables="$REQUIRED_TABLES" newer=""
  [[ -s "$file" ]] || { echo "Error: $file is missing or empty." >&2; return 1; }
  contents="$(pg_restore --list "$file")" || return 1
  for group in $NEWER_TABLES; do
    newer="$newer ${group//,/ }"
    for table in ${group//,/ }; do
      if grep -q " TABLE public $table " <<<"$contents"; then tables="$REQUIRED_TABLES$newer"; fi
    done
  done
  for table in $tables; do
    grep -q "TABLE DATA public $table " <<<"$contents" \
      || { echo "Error: $file has no data for table $table." >&2; return 1; }
  done
  # Reads every row of the file, so a cut-off file is found now and not when it is needed.
  pg_restore --file=/dev/null "$file" || return 1
}

# Newest first. File names start with the date, so name order is age order.
backup_files() {
  find "$BACKUP_DIR" -maxdepth 1 -type f -name 'schedora-*.dump' 2>/dev/null | sort -r
}

remove_old_backups() {
  local file month monthly=0 count=0 keep keepers=""
  # The first backup of each month is the one to keep for longer.
  for month in $(backup_files | sed -E 's/.*schedora-([0-9]{4}-[0-9]{2}).*/\1/' | sort -ru); do
    monthly=$((monthly + 1))
    [[ $monthly -le $KEEP_MONTHLY ]] || break
    keepers="$keepers $(backup_files | sort | grep "/schedora-$month" | head -n 1)"
  done
  while IFS= read -r file; do
    count=$((count + 1))
    [[ $count -gt $KEEP_DAILY ]] || continue
    keep=no
    case "$keepers " in *" $file "*) keep=yes ;; esac
    [[ $keep == yes ]] || { rm -f -- "$file"; echo "Removed old backup $(basename "$file")"; }
  done < <(backup_files)
}

run_backup() {
  need node pg_dump pg_restore
  [[ "$KEEP_DAILY" =~ ^[1-9][0-9]*$ && "$KEEP_MONTHLY" =~ ^[0-9]+$ ]] || fail "The keep settings must be whole numbers, and at least 1 daily backup."
  use_live_database
  mkdir -p "$BACKUP_DIR"
  chmod 700 "$BACKUP_DIR"

  local file
  file="$BACKUP_DIR/schedora-$(date +%Y-%m-%d_%H%M%S).dump"
  PARTIAL_FILE="$file.partial"
  trap 'rm -f -- "$PARTIAL_FILE"' EXIT
  pg_dump --format=custom --schema=public --no-owner --no-privileges --file="$PARTIAL_FILE" \
    || fail "pg_dump failed. No backup was saved, and older backups are untouched."
  check_file "$PARTIAL_FILE" || fail "The new backup did not pass its check and was removed. Older backups are untouched."
  mv "$PARTIAL_FILE" "$file"
  echo "$(date '+%Y-%m-%d %H:%M:%S') Saved and checked $file ($(du -h "$file" | cut -f1 | tr -d ' '))"
  # Only after a good backup, so failures can never use up the old files.
  remove_old_backups
}

run_restore() {
  local file="$1" existing table
  need node psql pg_restore
  check_file "$file" || fail "This backup cannot be restored."
  [[ -n "${SCHEDORA_RESTORE_CONNECTION:-}" ]] || fail "Set SCHEDORA_RESTORE_CONNECTION to an empty database first."
  use_connection <<<"$SCHEDORA_RESTORE_CONNECTION"

  existing="$(psql -XAtc "select count(*) from pg_tables where schemaname = 'public'")" || fail "Could not connect to the target database."
  [[ "$existing" == 0 ]] || fail "The target database already has $existing tables. Restore only into an empty database."

  RESTORE_LIST="$(mktemp)"
  trap 'rm -f -- "$RESTORE_LIST"' EXIT
  # A new database already has the public schema.
  pg_restore --list "$file" | grep -vE ' (SCHEMA - public|COMMENT - SCHEMA public) ' >"$RESTORE_LIST"
  pg_restore --dbname="$PGDATABASE" --use-list="$RESTORE_LIST" --no-owner --no-privileges \
    --single-transaction --exit-on-error "$file" || fail "The restore failed. Nothing was changed in the target database."

  echo "Restored $file into $PGDATABASE on $PGHOST. Rows:"
  for table in $REQUIRED_TABLES ${NEWER_TABLES//,/ }; do
    [[ -n "$(psql -XAtc "select to_regclass('public.\"$table\"')")" ]] || continue
    printf '  %-26s %s\n' "$table" "$(psql -XAtc "select count(*) from public.\"$table\"")"
  done
}

# scripts/count-records.sh reads this file for the connection functions only.
[[ "${BASH_SOURCE[0]}" == "$0" ]] || return 0

case "${1:-}" in
  backup) run_backup ;;
  list) backup_files ;;
  check)
    [[ $# -eq 2 ]] || { usage; exit 1; }
    need pg_restore
    check_file "$2" || exit 1
    echo "$2 is readable and holds every table."
    ;;
  restore)
    [[ $# -eq 2 ]] || { usage; exit 1; }
    run_restore "$2"
    ;;
  *) usage; exit 1 ;;
esac
