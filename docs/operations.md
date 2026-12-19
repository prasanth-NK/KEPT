# Operations

## Backups

The database and the pass certificates live on the Fly volume at `/data`.
There are two independent copies:

1. **Daily file copy.** `scripts/backup-volume.sh` packs `/data/pg` and
   `/data/certs`, downloads the archive, checks `pg/PG_VERSION`, writes a
   `.sha256` and removes files older than 30 days. Run it from a computer with
   `flyctl auth login`:

   ```cron
   10 3 * * * cd /path/to/kept && PATH="$HOME/.fly/bin:$PATH" ./scripts/backup-volume.sh >> backups/backup.log 2>&1
   ```

   Copy `backups/` to a second disk or a cloud drive once a week. A copy on the
   same machine is not a backup.

2. **Fly volume snapshots.** Fly takes one snapshot a day and keeps five by
   default. Raise the retention to 30 days:

   ```bash
   fly volumes update <volume-id> --snapshot-retention 30
   ```

Restore with `scripts/restore-volume.sh`. It makes a safety copy, unpacks into
`/data/restore.new`, swaps the folders and checks `/api/health` before the old
data is removed. Test a restore into a new app at least once a quarter; an
untested backup is only a hope.

The archive holds customer names and emails. `backups/` is ignored by git. Keep
the pass certificates and other secrets in a password manager, not only on the
volume.

## Error tracking

Set `ERROR_WEBHOOK_URL` to a Slack or Discord incoming webhook. Next calls
`onRequestError` in `src/instrumentation.ts` for every server render, route
handler and server action error, and `src/lib/report-error.ts` posts a short
message with the path, route and stack.

- Make a private `#kept-errors` channel.
- Add the webhook URL as a Fly secret, then redeploy.
- Trigger one controlled error after setup and confirm the message arrives.
- A webhook failure never changes the response: the error still goes to the
  normal server log.

Without a webhook, errors are only in `flyctl logs`. That is not an alert.

## Uptime

`/api/health` checks the database and the pass signer. The check script also
loads the home page and the demo join page:

```bash
UPTIME_URL=https://again-loyalty.fly.dev npm run check:uptime
```

Use a scheduler outside Fly, so a Fly outage can still send the alert:

- UptimeRobot, Better Stack or a small cron host can GET
  `https://your.site/api/health` every minute.
- Alert to email and to the same chat channel as errors.
- Treat a non-200 response, `ok: false`, or a timeout over 10 seconds as down.
- Add a second check for `/join/marlow-coffee`, so a database-only failure is
  caught even if the health route is cached or broken.

The repository has the check, not an account. Someone must create the monitor
and confirm that a stopped app sends an alert.

## A short daily check

1. `flyctl status -a again-loyalty` shows one healthy machine.
2. `flyctl logs -a again-loyalty` has no repeating errors.
3. The uptime dashboard is green for the last 24 hours.
4. `backups/backup.log` ends with a completed copy and a matching `.sha256`.
5. The Resend domain still shows **Verified**.
