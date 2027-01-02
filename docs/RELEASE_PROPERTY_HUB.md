# Releasing the property hub

The steps to put the `property-hub` branch on the live site, and to go back. Do them in order, on the Mac that serves Schedora, at a quiet moment: about 45 minutes, and nobody should use the site from step 2 to step 5.

**Merging into `main` updates the live site by itself.** The owner says when to start, and nobody merges before step 3 has passed.

## What changes in the database

The new version adds three tables at startup: `Buildings`, `PropertyDetails` and `Tenancies`. It changes nothing in the tables that exist. The previous version ignores the new tables, so going back does not need a restored database.

## Settle first

These cannot be read from the code:

1. Do Azure and the Mac use the same database? If so, the first of the two to start the new version adds the tables for both. That is safe: an old and a new version can run on it side by side. If not, do steps 2, 3, 5 and 6 for each database.
2. Is the Azure site still in use? If not, its update can fail without anyone noticing.
3. Which folder and branch does the Mac serve, and is it started by `launchd` or by `scripts/schedora.sh`? It runs `dotnet watch`, so **changing files in that folder restarts the live backend at once**. Do not switch branches or pull there before step 4.
4. Who holds the import file, and where? It contains tenant details, so it must not be inside this repository.

## Steps

### 1. Ready to go? (5 minutes)

- All property hub pull requests are merged into `property-hub`, and its last Check run is green.
- The trial site (`./scripts/demo.sh`, from a **separate** clone) looks right to the owner.
- `main` has no commits that `property-hub` lacks:

  ```bash
  git fetch origin
  git log --oneline origin/property-hub..origin/main
  ```

**Stop if** this prints anything. Bring those commits into `property-hub` first and wait for the checks.

Get the new scripts without touching the folder that serves the site. Use this separate clone for steps 2, 3 and 5:

```bash
git clone --branch property-hub https://github.com/Jabin0214/Schedora.git ~/schedora-release
cd ~/schedora-release
export SCHEDORA_CONFIG="/path/to/the/live/folder/Backend/appsettings.local.json"
```

Never copy that settings file into the new clone.

### 2. Back up and count (5 minutes)

```bash
./scripts/backup-db.sh backup
./scripts/count-records.sh > ~/before.txt
cat ~/before.txt
```

**Stop if** either command reports an error, or a number is clearly wrong, such as 0 properties.

### 3. Prove that the backup works (10 minutes)

A backup counts only once it has been restored. Use a new, empty database, **never the live one**. With PostgreSQL on the Mac:

```bash
createdb schedora_check
SCHEDORA_RESTORE_CONNECTION="Host=127.0.0.1;Port=5432;Database=schedora_check;Username=$(whoami)" \
  ./scripts/backup-db.sh restore ~/SchedoraBackups/schedora-YYYY-MM-DD_HHMMSS.dump
```

Compare the numbers it prints with `~/before.txt`, then remove the copy with `dropdb schedora_check`.

**Stop if** the restore fails or a number differs.

### 4. Update (10 to 15 minutes)

1. Open a pull request from `property-hub` to `main`, and merge it with a merge commit, not a squash. Going back relies on that one commit.
2. Azure: watch the "Deploy to Azure App Service" run until it is green, about 3 minutes. Then open the site. The first page can take a minute.
3. Mac: in the folder that serves the site,

   ```bash
   ./scripts/schedora.sh stop
   git status --short
   ```

   Changes under `Backend/wwwroot` are the built pages, which the next commands make again. **Stop if** it lists anything else.

   ```bash
   git restore Backend/wwwroot && git clean -fdq Backend/wwwroot
   git checkout main && git pull --ff-only
   (cd Frontend && npm ci)
   ./scripts/schedora.sh start
   grep -E "Property hub tables ready|Row level security ready|Database connection failed" ~/Library/Logs/schedora-backend.log | tail -3
   ```

   If `launchd` starts the site, use `launchctl bootout gui/$(id -u)/com.schedora.backend` in place of `stop` and `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.schedora.backend.plist` in place of `start`, and the same for `com.schedora.frontend`.

**Go back if** the log has "Database connection failed", or does not have both "ready" lines within 2 minutes. The site keeps running after a failed database setup, so a page that opens does not prove anything.

### 5. Compare, then import (5 minutes)

```bash
./scripts/count-records.sh > ~/after.txt
diff ~/before.txt ~/after.txt
```

The only differences should be three new lines, `Buildings`, `PropertyDetails` and `Tenancies`, each 0. **Go back if** any other number went down. A number that went up means someone used the site.

Preview the import. This saves nothing:

```bash
SITE=http://127.0.0.1:5097
FILE=/path/to/the/import/file.json
printf 'Username: '; read -r NAME
printf 'Password: '; read -rs PASS; echo
TOKEN="$(NAME="$NAME" PASS="$PASS" node -e 'console.log(JSON.stringify({ username: process.env.NAME, password: process.env.PASS }))' \
  | curl -fsS -H 'Content-Type: application/json' --data-binary @- "$SITE/api/auth/login" \
  | node -pe 'JSON.parse(require("fs").readFileSync(0, "utf8")).token')"
send() { curl -sS -H @<(printf 'Authorization: Bearer %s' "$TOKEN") -F "file=@$FILE" "$SITE/api/property-hub/$1"; }

send preview > ~/preview.json
node -e 'const r = JSON.parse(require("fs").readFileSync(0, "utf8")); console.log(r.message ?? r.title ?? ""); console.table({ buildings: r.buildings, propertyDetails: r.propertyDetails, tenancies: r.tenancies }); console.log("Problems:", r.problems?.length, " Conflicts:", r.conflicts?.length)' < ~/preview.json
```

Each `total` has to match the number of records in the file. Read the `problems` in `~/preview.json`: those rows are left out. **Stop if** there are more than a few, or a reason is unclear. The site works without the import, so this can wait for a corrected file.

Then import, and count again:

```bash
send import > ~/import.json
./scripts/count-records.sh | diff ~/after.txt -
rm ~/preview.json
```

Both result files name tenants and addresses, so remove `~/import.json` too once it has been checked.

Only the three new tables should have grown, by the `new` numbers of the preview. An import is saved completely or not at all, and importing the same file again changes nothing.

### 6. Check the site (5 minutes)

On the computer and on a phone:

- Sign in. Tasks, Calendar, History and Contacts show what they did before.
- Open a property: its tenancy, keys and building are there.
- Lease expiry lists the tenancies that end soon. Buildings opens.
- Move one real task to another time and back.

Then run `./scripts/backup-db.sh backup` once more, so that the newest backup holds the new tables. Delete `~/schedora-release`, `~/before.txt` and `~/after.txt`.

## Going back (about 10 minutes)

Use this when a step above says so, or when daily work is blocked. A cosmetic fault can wait for a fix.

1. On GitHub, open the merged pull request, press **Revert**, and merge the pull request that this makes. Azure updates itself.
2. Mac: repeat part 3 of step 4. It fetches the reverted `main`.
3. Run `count-records.sh` again and compare with `~/after.txt`. The new tables stay, with everything in them.

Leave the new tables where they are: the previous version does not use them, and they are ready for the next try. While the previous version runs, deleting a property that has a tenancy shows a server error. Nothing is deleted.

To release again later, first revert the revert. Merging `property-hub` again on its own brings back nothing, because Git considers those commits merged.

**Restore the backup only if existing data is damaged or gone.** Everything entered after step 2 would be lost, so the owner decides. Follow `docs/BACKUP.md`: restore into a new, empty database, check it, then point the site at it. Do not restore over the live database.

## Rehearsed

On 3 January 2027, on a temporary PostgreSQL 16 database with made-up data (230 properties, 220 contacts, 40 records, 20 tasks):

| Step | Result | Time |
| --- | --- | --- |
| Backup, check and count | Passed | 1 second |
| Restore into an empty database | Same rows as the original | 1 second |
| Start the new version while the old one was running | Three empty tables added, existing rows identical, old version still worked | 2 seconds |
| Preview and import 58 buildings, 230 room details, 225 tenancies | Nothing else changed; a second import changed nothing | 1 second each |
| Start the previous version on the same database | List, add, move, complete, history, due list, edit, contact import and delete worked; new tables untouched | 2 seconds |
| Start the new version again | Everything still there | 2 seconds |

The times in the steps are longer because they allow for the network, the builds and reading the results. Not rehearsed: Azure, the Mac itself, `launchd`, and a hosted database.
