# Database backup and restore

`scripts/backup-db.sh` saves the PostgreSQL database that `Backend/appsettings.local.json` points to. It only reads from that database. Nothing runs on a schedule until the steps under "Daily schedule" are done.

Backup files hold tenant contact details. They are readable only by the user who made them. Never commit them or attach them to an issue, and keep any second copy somewhere private.

## Set up once (macOS)

```bash
brew install libpq
./scripts/backup-db.sh backup
./scripts/backup-db.sh list
```

The PostgreSQL client tools must be at least as new as the server. If `pg_dump` reports a "server version mismatch", run `brew upgrade libpq`.

Each backup is checked right after it is made: the file has to be complete and hold every Schedora table. If the dump or the check fails, nothing is saved and older backups stay. After a good backup, the 30 newest files are kept, plus the first one of each of the last 12 months. Run the script without arguments to see the settings.

## Daily schedule (macOS)

Save this as `~/Library/LaunchAgents/com.schedora.backup.plist`, with the two paths changed to this computer's:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.schedora.backup</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>/Users/NAME/path/to/Schedora/scripts/backup-db.sh</string>
    <string>backup</string>
  </array>
  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>12</integer><key>Minute</key><integer>30</integer></dict>
  <key>StandardOutPath</key><string>/Users/NAME/Library/Logs/schedora-backup.log</string>
  <key>StandardErrorPath</key><string>/Users/NAME/Library/Logs/schedora-backup.log</string>
</dict>
</plist>
```

Then load it, run it once, and look at the result:

```bash
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.schedora.backup.plist
launchctl kickstart gui/$(id -u)/com.schedora.backup
tail ~/Library/Logs/schedora-backup.log
```

If the Mac is asleep at that time, launchd runs the job when it wakes; if it is switched off, that day is skipped. macOS can stop background jobs from reading `~/Desktop` and `~/Documents`. If the log says "Operation not permitted", allow `/bin/bash` under System Settings > Privacy & Security > Full Disk Access, or keep the project outside those folders.

To stop it: `launchctl bootout gui/$(id -u)/com.schedora.backup`.

A backup on the same Mac does not help if the Mac is lost. Keep a second copy, for example with an encrypted Time Machine disk.

## Restore

A restore only goes into an empty database, so it cannot overwrite the live one.

1. Create an empty PostgreSQL database, for example a new Supabase project.
2. Restore the chosen file. The script prints the number of rows in each table.

   ```bash
   read -rs SCHEDORA_RESTORE_CONNECTION   # paste the target's connection string, then press Enter
   export SCHEDORA_RESTORE_CONNECTION
   ./scripts/backup-db.sh restore ~/SchedoraBackups/schedora-YYYY-MM-DD_HHMMSS.dump
   ```

3. Put the new connection string in `Backend/appsettings.local.json` (and in the hosting settings), restart Schedora, and compare the newest tasks and history with what you expect.

Try a restore into a spare database every few months. The Google Sheet holds only open tasks, so it is not a backup.
