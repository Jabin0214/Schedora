# Releasing the property hub

The steps to put the `property-hub` branch on the live site, and to go back. Do them in order, on the Mac that serves Schedora.

| Part | Steps | How long | Can the site be used? |
| --- | --- | --- | --- |
| Before, on any earlier day | 1 to 3 | about 30 minutes | Yes |
| **The pause** | 4 to 6 | **about 10 minutes** | No. Nobody enters or changes anything |
| After | 7 and 8 | about 15 minutes | Yes |

During the pause the Mac's site is really off for a minute or two, while step 5 restarts it. The rest is for a last backup that misses nothing, and for comparing the numbers. Going back takes about 10 minutes more.

**Merging into `main` updates the live site by itself.** The owner says when to start, and nobody merges before step 4 has passed.

## What changes in the database

At startup the new version adds five tables, `Buildings`, `PropertyDetails`, `Tenancies`, `Records` and `Documents`, and three columns to `TenantContacts`: `TenantName`, `TenancyId` and `IsTenantChosen`. It changes no saved values. The previous version ignores all of this, so going back does not need a restored database.

## Settle first

These cannot be read from the code:

1. Do Azure and the Mac use the same database? If so, the first of the two to start the new version adds the tables for both. That is safe: an old and a new version can run on it side by side. If not, do steps 2 to 4, 6 and 7 for each database.
2. Is the Azure site still in use? If not, its update can fail without anyone noticing.
3. Which folder and branch does the Mac serve, and is it started by `launchd` or by `scripts/schedora.sh`? It runs `dotnet watch`, so **changing files in that folder restarts the live backend at once**. Do not switch branches or pull there before step 5.
4. Who holds the import file, and where? It contains tenant details, so it must not be inside this repository.

## Before: the site stays in use

### 1. Ready to go? (10 minutes)

- All property hub pull requests are merged into `property-hub`, and its last Check run is green.
- The trial site (`./scripts/demo.sh`, from a **separate** clone) looks right to the owner.
- `main` has no commits that `property-hub` lacks:

  ```bash
  git fetch origin
  git log --oneline origin/property-hub..origin/main
  ```

**Stop if** this prints anything. Bring those commits into `property-hub` first and wait for the checks.

Open the pull request from `property-hub` to `main` now, so that only the button is left for later. **Do not merge it yet.**

Get the new scripts without touching the folder that serves the site. Use this separate clone for steps 2, 3, 4, 6 and 7:

```bash
git clone --branch property-hub https://github.com/Jabin0214/Schedora.git ~/schedora-release
cd ~/schedora-release
(cd Frontend && npm ci)
export SCHEDORA_CONFIG="/path/to/the/live/folder/Backend/appsettings.local.json"
```

`npm ci` here downloads the packages, which makes it quick during the pause. Never copy that settings file into the new clone.

### 2. A first backup (5 minutes)

Both commands only read from the database.

```bash
./scripts/backup-db.sh backup
./scripts/count-records.sh
```

**Stop if** either command reports an error, or a number is clearly wrong, such as 0 properties.

### 3. Prove that a backup can be restored (10 minutes)

Use a new, empty database, **never the live one**. With PostgreSQL on the Mac:

```bash
createdb schedora_check
SCHEDORA_RESTORE_CONNECTION="Host=127.0.0.1;Port=5432;Database=schedora_check;Username=$(whoami)" \
  ./scripts/backup-db.sh restore ~/SchedoraBackups/schedora-YYYY-MM-DD_HHMMSS.dump
```

Compare the numbers it prints with those of step 2. If someone used the site between the two commands of step 2, a number can be off by what they entered. Then remove the copy with `dropdb schedora_check`.

**Stop if** the restore fails or a number differs for another reason.

This proves the method, so it does not have to be repeated during the pause. Do it again when more than a week passes before the update.

## The pause: nobody uses the site

Tell everyone, and close Schedora on the phones and other computers. AI assistants must not use it either.

### 4. The last backup (2 minutes)

```bash
cd ~/schedora-release
export SCHEDORA_CONFIG="/path/to/the/live/folder/Backend/appsettings.local.json"
./scripts/backup-db.sh backup
./scripts/count-records.sh > ~/before.txt
cat ~/before.txt
```

The script reads the whole new file to check it. **Stop if** either command reports an error. Nothing has changed yet, so the site can simply be used again.

### 5. Update (5 minutes)

1. Merge the pull request with a merge commit, not a squash. Going back relies on that one commit.
2. Azure: the "Deploy to Azure App Service" run takes about 2 minutes. Go on with the Mac meanwhile, then open the Azure site once the run is green. The first page can take a minute.
3. Mac: in the folder that serves the site,

   ```bash
   ./scripts/schedora.sh stop
   pgrep -fl "run --project $PWD/Backend"
   ```

   The second command must print nothing. The `stop` of the version before this release can leave `dotnet watch` running, and `start` then says "already running" without starting anything. If it prints something, end it:

   ```bash
   pkill -9 -f "run --project $PWD/Backend"; pkill -f "$PWD/Backend/bin"
   ```

   Then look for changed files:

   ```bash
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

### 6. Compare (1 minute)

```bash
cd ~/schedora-release
./scripts/count-records.sh > ~/after.txt
diff ~/before.txt ~/after.txt
```

The only differences should be five new lines, `Buildings`, `Documents`, `PropertyDetails`, `Records` and `Tenancies`, each 0. **Go back if** any other number went down. A number that went up means someone used the site.

**The pause ends here.** The site can be used again.

## After: the site is in use

### 7. Import (10 minutes)

On the site itself: Config, "Import file", and choose the file. This shows a preview and saves nothing yet.

- "In file" has to match the number of records in the file.
- Open "could not be matched or read". Those rows are left out. **Stop if** there are more than a few, or a reason is unclear. The site works without the import, so this can wait for a corrected file.
- "Different from what is saved" should be empty the first time.

Press Import and wait for "Imported". Then count again:

```bash
./scripts/count-records.sh | diff ~/after.txt -
```

The new tables should have grown by the "New" numbers of the preview. Other tables only differ by what people have entered since. An import is saved completely or not at all, and importing the same file again changes nothing. If the page says it is not certain whether the import was saved, choose the file again: the preview then shows what is still missing.

To show whose phone number each one is, import the usual contacts file once more on the Contacts page. It has to be after this import, because the names are compared with the tenancies.

### 8. Check the site (5 minutes)

On the computer and on a phone:

- Sign in. Tasks, Calendar, History and Contacts show what they did before.
- Open a property: its tenancy, keys, building, notes and files are there.
- Today opens. Lease expiry lists the tenancies that end soon. Buildings and Rules open.
- Move one real task to another time and back.

Then run `./scripts/backup-db.sh backup` once more, so that the newest backup holds the new tables. Delete `~/schedora-release`, `~/before.txt` and `~/after.txt`.

## Going back (about 10 minutes)

Use this when a step above says so, or when daily work is blocked. A cosmetic fault can wait for a fix.

1. On GitHub, open the merged pull request, press **Revert**, and merge the pull request that this makes. Azure updates itself.
2. Mac: repeat part 3 of step 5. It fetches the reverted `main`.
3. Run `count-records.sh` again and compare with `~/after.txt`. The new tables stay, with everything in them. The log has no line about the property hub this time, only "Row level security ready".

Leave the new tables where they are: the previous version does not use them, and they are ready for the next try. While the previous version runs:

- Deleting a property that has a tenancy, a note or a file shows a server error. Nothing is deleted.
- Importing contacts there drops the saved tenant of each contact it replaces. After the next update, import the contacts file again. Tenants that a person had set by hand have to be set again.

To release again later, first revert the revert. Merging `property-hub` again on its own brings back nothing, because Git considers those commits merged.

**Restore the backup only if existing data is damaged or gone.** Everything entered after step 4 would be lost, so the owner decides. Follow `docs/BACKUP.md`: restore into a new, empty database, check it, then point the site at it. Do not restore over the live database.

## Rehearsed

On 3 January 2027, on a temporary PostgreSQL 16 database with made-up data of about the real size: 230 properties, 230 contacts, 58 tasks and 600 past inspections, then an import of 75 buildings, 230 room details, 250 tenancies, 530 notes and 410 files (3.5 MB).

| Step | Result | Time |
| --- | --- | --- |
| Backup, check and count | Passed | 1 second |
| Restore into an empty database | Same numbers as the original | 1 second |
| Start the new version while `main` was running | Five empty tables added, existing rows identical, `main` still answered | 2 seconds |
| Import on the Config page, in a browser | All 1,495 new, nothing left out, existing rows identical | 1 second each for preview and import |
| The same file again, and an export of the new data | "Nothing to import" both times | 1 second each |
| Back to `main` on the same database | Its own 16 browser tests passed; new tables identical | 2 seconds |
| The new version again | New tables identical; 63 of 64 browser tests passed, the other one on every repeat | 2 seconds |
| Step 5 on a copy of the Mac's folder, from `stop` to a working site | `stop` had to be helped with `pkill -9` | 20 seconds |
| Going back in the same way | Worked | 19 seconds |

The times in the steps are longer because they allow for the network, a slower computer and reading the results. Not rehearsed: Azure, the Mac itself, `launchd`, and a hosted database.
