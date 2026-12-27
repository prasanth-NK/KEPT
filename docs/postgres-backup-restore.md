# Amplify Postgres Backup & Restore Guide

Kept stores all customer, loyalty card, campaign, review, billing, and webhook data in **AWS Amplify Gen 3 Managed PostgreSQL** (`us-east-2`). Local development uses embedded `@electric-sql/pglite`.

> [!IMPORTANT]
> Never back up or restore a database by archiving a live Postgres data directory (`tar` of `pg/`) while the engine is running — that risks torn pages and corrupt indexes. Use logical SQL backups (`aws amplifygen3 db dump` / `pg_dump`) and AWS-managed snapshots. (The older `scripts/backup-volume.sh` and `scripts/restore-volume.sh` Fly volume scripts are retired.)

---

## 1. Automated AWS Snapshots & Point-in-Time Recovery (Verify Before Launch)

Amplify Gen 3 manages the underlying RDS/Aurora Postgres infrastructure for each environment (`preview` and `production`):

1. Before onboarding live shops, verify in the **AWS Console (RDS → Databases / Snapshots)** in `us-east-2` that automated daily snapshots and backup retention are enabled on the production cluster and note the retention window.
2. Remember that each Amplify backend branch has isolated data (`production` in the `production` environment; `preview` in the `preview` environment). Deleting a branch (`aws amplifygen3 branch delete`) permanently deletes that branch's data.

---

## 2. Logical Backups (Downloadable Off-Site Copies)

Take regular logical backups using the Amplify Gen 3 CLI (`aws amplifygen3 db dump`). By default this excludes internal Amplify-managed schemas (`auth`, migration tracking, `storage`, `realtime`) and backend event triggers so your database user can restore cleanly without superuser privileges.

### Prerequisites
- Authenticated AWS CLI profile (`kept`) with access to `us-east-2`
- Either **Docker running locally** (uses the official container `pg_dump`), or local **`pg_dump` 17+** (`--pg-dump /path/to/pg_dump`)

### Take a backup
```bash
mkdir -p backups
STAMP=$(date -u +%Y%m%d-%H%M%S)
FILE="backups/kept-prod-${STAMP}.sql"

aws amplifygen3 db dump \
  --env production \
  --profile kept \
  --region us-east-2 \
  --output-file "$FILE"

shasum -a 256 "$FILE" > "${FILE}.sha256"
```

To back up `preview` instead, change `--env production` to `--env preview`.

### Verify and store safely
- Check the file is non-empty and ends with `-- PostgreSQL database dump complete`:
  ```bash
  ls -lh "$FILE"
  tail -n 5 "$FILE"
  ```
- **Encrypt before off-site storage** (for example with `age` or an encrypted S3 bucket with restricted IAM access). Customer names, card serials, reviews, and message history are personal data under UK GDPR.
- **Keep a copy outside the laptop** (encrypted private S3 bucket or password-protected vault) with a defined retention schedule matching your privacy notice.
- **Back up secrets separately**: SQL dumps do **not** include Amplify environment variables or secrets (`CRON_SECRET`, `DODO_*`, `APPLE_*`, `GOOGLE_WALLET_SA_JSON_BASE64`, `RESEND_API_KEY`, `DESIGN_INBOX_KEY`). Store those separately in a password manager.

---

## 3. Drill: Test Restore on a Clean Local Stack First

Never wait for an incident to discover a dump cannot restore. Periodically restore your latest production dump into a fresh local dev database (never over `production`):

1. Inspect connection info for local stack or start local stack:
   ```bash
   aws amplifygen3 local init   # once per machine
   aws amplifygen3 local up
   ```
2. Extract the local DB URI and restore in a single transaction (`ON_ERROR_STOP=1`):
   ```bash
   URI=$(aws amplifygen3 local db token --output text --query uri)
   psql "$URI" --set ON_ERROR_STOP=1 --single-transaction -f "$FILE"
   ```
3. Run a sanity query against restored tables:
   ```bash
   psql "$URI" -c "select count(*) as shops from shops; select count(*) as cards from cards; select count(*) as stamps from stamps;"
   ```
4. For CI/offline verification of logical SQL dump & restore integrity across Kept's relational schema without Docker/network, run:
   ```bash
   node scripts/check-backup-restore.mjs
   ```

---

## 4. Emergency Restore to `preview` or `production`

If you need to restore `production` (or stage a restore onto `preview` first — strongly recommended):

### Step 1: Take a safety dump of the current target database
Even if the target database is damaged, capture what exists first so a mistake never destroys recent rows:
```bash
aws amplifygen3 db dump \
  --env preview \
  --profile kept \
  --region us-east-2 \
  --output-file "backups/pre-restore-safety-$(date -u +%Y%m%d-%H%M%S).sql"
```

### Step 2: Put the app in maintenance / stop scheduled message triggers
- Pause any external EventBridge / cron trigger calling `POST /api/cron/messages` so background jobs do not write mid-restore.
- Verify backup integrity first:
  ```bash
  shasum -a 256 -c backups/kept-prod-YYYYMMDD-HHMMSS.sql.sha256
  ```

### Step 3: Get a short-lived connection string (requires `psql` 16+)
```bash
TARGET_URI=$(aws amplifygen3 db token \
  --env preview \
  --profile kept \
  --region us-east-2 \
  --output text \
  --query uri)
```
> [!NOTE]
> The URI ends with `sslrootcert=system` (verified against the OS trust store). Use `psql 16+` (`libpq 16+`), which supports `sslrootcert=system` natively. Tokens expire quickly; re-run `db token` if a session times out.

### Step 4: Restore cleanly into an empty `public` schema
Because `pg_dump` without `--clean` expects an empty target schema (and we must keep RLS permissions locked down):

1. Check current row counts first for audit logs.
2. When restoring over an existing schema that must be replaced:
   - Preferred with Amplify Gen 3: test restore first on a fresh environment/branch or clean `public` objects carefully inside a maintenance window, preserving Amplify-managed schemas (`auth`, storage/realtime, migrations). If restoring `--data-only` onto a schema that already ran initial migrations, exclude `app_migrations` (`--exclude-table=public.app_migrations`), because initial migrations pre-populate `message_sends_dedupe_v1`.
   - Run `psql` with `--set ON_ERROR_STOP=1 --single-transaction`:
     ```bash
     psql "$TARGET_URI" --set ON_ERROR_STOP=1 --single-transaction -f "$FILE"
     ```
3. Re-verify Row Level Security policies and grants using `aws amplifygen3 db inspect` / checking:
   ```bash
   aws amplifygen3 db query \
     --env preview \
     --profile kept \
     --region us-east-2 \
     "select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename;"
   ```
   Confirm `rowsecurity = t` on all application tables.

### Step 5: Verify application health & resume cron
1. Check `GET https://<site-url>/api/health` returns HTTP `200` and `"database": true`.
2. Sign in to `/counter`, verify sample customer lookup, stamp history, and recent CSV export.
3. Re-enable the scheduled `POST /api/cron/messages` trigger.
