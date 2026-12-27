# Operations

## Backups

Kept runs on **AWS Amplify Gen 3 Managed PostgreSQL**. Follow the dedicated
[Amplify Postgres Backup & Restore Guide](postgres-backup-restore.md) for
taking logical backups (`aws amplifygen3 db dump`), running restore drills, and
performing emergency restores. Never archive a live Postgres data directory with
`tar` while the database is running. (The older `scripts/backup-volume.sh` and
`scripts/restore-volume.sh` Fly volume scripts are retired.)

Key habits:
- Keep backups encrypted off-laptop and include SHA-256 checksums.
- Store Amplify secrets (`CRON_SECRET`, billing, Apple/Google Wallet keys, Resend) separately in a password manager.
- Periodically verify a restore drill (`node scripts/check-backup-restore.mjs` offline, plus `psql` against `aws amplifygen3 local up`).

## Error tracking

Set `ERROR_WEBHOOK_URL` to a Slack or Discord incoming webhook. Next calls
`onRequestError` in `src/instrumentation.ts` for every server render, route
handler and server action error, and `src/lib/report-error.ts` posts a short
message with the path, route and stack.

- Make a private `#kept-errors` channel.
- Add the webhook URL as an Amplify secret (`aws amplifygen3 var set ERROR_WEBHOOK_URL <url> --secret --env production --profile kept --region us-east-2`), then redeploy.
- Trigger one controlled error after setup and confirm the message arrives.
- A webhook failure never changes the response: the error still goes to the
  normal server log.

Without a webhook, errors are only in Amplify server logs (`aws amplifygen3 logs --env production`). That is not an alert.

## Uptime

`/api/health` checks the database and the pass signer. The check script also
loads the home page and a customer join page:

```bash
UPTIME_URL=https://preview-cdjh--kept-sjonin.amplify.app npm run check:uptime
```

Use a scheduler outside AWS Amplify, so an infrastructure outage can still send the alert:

- UptimeRobot, Better Stack or a small external monitor can GET
  `https://your.site/api/health` every minute.
- Alert to email and to the same chat channel as errors.
- Treat a non-200 response, `ok: false`, or a timeout over 10 seconds as down.
- Add a second check for a public page or join route, so a database-only failure
  is caught even if a route is cached.

The repository has the check, not an account. Someone must create the monitor
and confirm that a stopped app sends an alert.

## A short daily check

1. `GET https://your.site/api/health` returns `200` and `"ok": true`.
2. `aws amplifygen3 logs --env production --profile kept --region us-east-2` shows no repeating errors.
3. The uptime dashboard is green for the last 24 hours.
4. Latest logical backup (`backups/`) completed with a matching `.sha256` and off-site encrypted copy.
5. The Resend domain still shows **Verified**.
