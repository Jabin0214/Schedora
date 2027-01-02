#!/usr/bin/env bash
# Prints how many rows each table has, to compare before and after an update:
#
#   ./scripts/count-records.sh > before.txt
#   ./scripts/count-records.sh > after.txt && diff before.txt after.txt
#
# Shows table names and numbers only, never what is in them. It only reads: PostgreSQL itself is told
# to refuse any change. It uses the same connection as scripts/backup-db.sh, and needs the same programs.
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/backup-db.sh"

need node psql
use_live_database
echo "Counting $PGDATABASE on $PGHOST at $(date '+%Y-%m-%d %H:%M:%S')" >&2

# One statement, so that all numbers are from the same moment. With row security off, a user who is not
# allowed to see every row gets an error instead of a number that is too low.
psql -XqAt -F ' ' -v ON_ERROR_STOP=1 <<'SQL'
begin transaction read only;
set local row_security = off;
select rpad(relname, 26),
       (xpath('/row/rows/text()', query_to_xml(format('select count(*) as rows from public.%I', relname), false, true, '')))[1]
from pg_class
where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relispartition
order by relname collate "C";
commit;
SQL
