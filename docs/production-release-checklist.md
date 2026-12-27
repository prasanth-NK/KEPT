# Production Release Checklist (UK Launch)

> [!CAUTION]
> **Do NOT release or merge `preview` into `main` until all sign-off items below are confirmed and the project owner gives explicit approval.** Pushing to `main` deploys the live `production` environment on AWS Amplify Gen 3.

---

## 1. Business, Legal & External Account Prerequisites

Confirm all items are ready before provisioning production:

- [ ] **Brand & Domain**: UK trade mark check complete (final name **Lovely Visit**); production domain registered and attached in Amplify (`aws amplifygen3 domain add <domain> --env production --profile kept --region us-east-2`).
- [ ] **Email Deliverability**: Transactional sender domain verified on Resend with SPF, DKIM, and DMARC records (`npm run check:email-dns`). See [Email Setup](email.md).
- [ ] **Support & Company Details**: Real `SUPPORT_EMAIL` ready, plus `COMPANY_LEGAL_NAME`, `COMPANY_NUMBER`, and `COMPANY_REGISTERED_ADDRESS`.
- [ ] **Solicitor Review**: Approved wording for `/privacy`, `/terms`, customer marketing opt-in (`uk-pilot-1`), and Google review gating compliance.
- [ ] **Apple Developer & Wallet**: Production Pass Type ID registered (**keep the identifier brand-neutral because it is permanent in issued passes**), `.p12`/PEM signing certificates + Apple WWDR cert + APNs `.p8` key ready.
- [ ] **Google Wallet**: Production `GOOGLE_WALLET_ISSUER_ID` and service account credentials (`GOOGLE_WALLET_SA_JSON_BASE64`) approved and publishing access enabled in Google Pay & Wallet Console.
- [ ] **Dodo Payments**: Live `GBP 19.00` monthly and `GBP 190.00` yearly tax-exclusive products configured so checkout calculates 20% UK VAT (`£22.80` / `£228.00`), plus live API key and webhook signing secret pointed at `https://<domain>/api/billing/webhook`.

---

## 2. Final Code & Staging Sign-Off (`preview`)

- [ ] Final brand rename & logo applied across app copy, emails, card passes, and designs (keep `APPLE_PASS_TYPE_ID` brand-neutral).
- [ ] All pending PRs merged into `preview` with no conflicts.
- [ ] Full check suite green on final `preview` commit:
  - `npm ci`
  - `npm run typecheck`
  - `npm run build`
  - `npm run check:schema`
  - `npm run check:all`
- [ ] Real-device staging tests completed on `preview`:
  - Shop signup, login, team invite, password reset
  - Customer join (marketing checkbox unticked by default; birthday optional)
  - Counter scanning & stamping across card kinds on iOS Safari (iPhone/iPad) and Android
  - Apple Wallet pass install + APNs lock-screen update alert
  - Google Wallet pass save + card field/message sync + 3-per-24h alert cap
  - Dodo test checkout totals (`£22.80` / `£228.00`) and webhook activation

---

## 3. Production Runtime Secrets & Variables

Set runtime configuration on the `production` environment **before** deploying `main` (`aws amplifygen3 var set <KEY> <VALUE> --env production --profile kept --region us-east-2`; pass `--secret` for all keys and PEMs):

### Required Core & Routing
- `PUBLIC_BASE_URL` = `https://<your-domain>` (required for Server Action origin checks in `next.config.ts`, emails, and pass webServiceURL)
- `CERTS_DIR` = `/tmp/kept-certs` (writable directory fallback if path-based certs are written)
- `CRON_SECRET` (`--secret`) = strong random 32+ byte secret for `POST /api/cron/messages`
- `DESIGN_INBOX_KEY` (`--secret`) = strong random key for `/design/inbox`
- `ERROR_WEBHOOK_URL` (`--secret`) = Slack/Discord webhook URL for server error reporting

### Support, Legal & Email
- `SUPPORT_EMAIL` = verified support email address
- `EMAIL_FROM` = `Lovely Visit <noreply@<your-domain>>`
- `RESEND_API_KEY` (`--secret`) = live Resend API key
- `COMPANY_LEGAL_NAME`, `COMPANY_NUMBER`, `COMPANY_REGISTERED_ADDRESS`
- Leave `RESEND_API_URL` and `DEMO_STAFF_PASSWORD` **unset** in production

### Wallet Credentials
- `APPLE_PASS_TYPE_ID`, `APPLE_TEAM_ID`
- `APPLE_PASS_CERT`, `APPLE_PASS_KEY`, `APPLE_WWDR_CERT` (`--secret`)
- `APPLE_APNS_KEY`, `APPLE_APNS_KEY_ID`, `APPLE_APNS_TEAM_ID` (`--secret`)
- `GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_WALLET_SA_JSON_BASE64` (`--secret`)
- Optional `GOOGLE_WALLET_LOGO_URL` (leave empty to serve `/api/wallet/logo/{serial}`)

### Billing & Feature Flags
- `BILLING_PROVIDER` = `dodo`
- `DODO_PAYMENTS_API_KEY` (`--secret`) = live Dodo API key
- `DODO_PAYMENTS_WEBHOOK_KEY` (`--secret`) = live Dodo webhook signing secret
- `DODO_PRODUCT_MONTHLY`, `DODO_PRODUCT_YEARLY`
- Leave `DODO_API_BASE` empty (uses live host by default)
- Leave `KEPT_PREPAID_ENABLED` unset (prepaid stays disabled for the UK trial)
- Set `TRUSTED_PROXY_HOPS` only if deployed behind extra reverse proxies beyond CloudFront/Amplify default

---

## 4. First Production Database Setup & Verification

1. Trigger initial `production` deployment only when ready to bootstrap the `production` Amplify Postgres backend (or pre-provision via Amplify Console).
2. Confirm Amplify applied all `migrations/*.sql` cleanly in chronological order:
   ```bash
   aws amplifygen3 migration list --env production --profile kept --region us-east-2
   ```
3. Verify schema & Row Level Security (`rowsecurity = t`, zero direct `anon`/`authenticated` access):
   ```bash
   aws amplifygen3 db query \
     --env production \
     --profile kept \
     --region us-east-2 \
     "select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename;"
   ```
4. Confirm zero demo shops exist on `production`:
   ```bash
   aws amplifygen3 db query \
     --env production \
     --profile kept \
     --region us-east-2 \
     "select count(*) as shops from shops;"
   ```
   Expected result on a brand-new production database: `0`.
5. Verify AWS RDS automated daily backups/snapshots are enabled on the `production` Postgres cluster in `us-east-2`, and record the initial empty baseline dump using [the Backup & Restore Guide](postgres-backup-restore.md).

---

## 5. Scheduled Background Runner Setup

Scheduled messages, automations (birthdays, win-backs, second-visit nudges), Google Wallet retries, and queued webhook retries are driven by `POST /api/cron/messages` rather than an in-process timer:

1. Create an **AWS EventBridge Scheduler** schedule (for example every `5` minutes: `rate(5 minutes)`) or external HTTPS scheduler calling:
   - Method: `POST`
   - URL: `https://<your-domain>/api/cron/messages`
   - Header: `Authorization: Bearer <CRON_SECRET>`
2. Trigger once manually after release and verify HTTP `200` and clean response JSON.

---

## 6. Release Steps (When Approved)

1. Confirm backups of `preview` and any pre-existing production data are complete.
2. Fast-forward or merge approved `preview` into `main` (never force-push).
3. Monitor build, migration, and deployment status:
   ```bash
   aws amplifygen3 deployment list --env production --profile kept --region us-east-2
   aws amplifygen3 logs --env production --profile kept --region us-east-2
   ```
4. Run post-deploy health & uptime verification:
   ```bash
   curl -i https://<your-domain>/api/health
   UPTIME_URL=https://<your-domain> npm run check:uptime
   ```
   Verify `/api/health` returns `200` with `"ok": true`, `"database": true`, and empty `warnings`.
5. Run final live smoke tests on production (one real test shop):
   - Sign up -> verify email delivery -> open `/counter`
   - Issue a customer card -> add to iPhone Apple Wallet & Android Google Wallet -> stamp -> verify wallet card updates and alerts -> redeem reward -> export CSV -> delete test customer -> clean up or archive test shop before opening to external shops.
6. Enable external uptime alerting (`/api/health` every 1 minute to ops email/chat) as described in [Operations](operations.md).

---

## 7. Rollback Procedure

### Scenario A — Application Regression (No Incompatible Schema Change)

Amplify switches traffic between completed deployments without rebuilding in roughly 5–10 seconds:

1. Check recent deployments and verify no canary rollout is mid-flight:
   ```bash
   aws amplifygen3 deployment list --env production --profile kept --region us-east-2
   ```
2. Roll back immediately to the previous successful deployment:
   ```bash
   aws amplifygen3 rollback --env production --profile kept --region us-east-2
   ```
   *(If a gradual rollout is active, run `aws amplifygen3 deployment abort --env production` first, or promote a specific known-good deployment with `aws amplifygen3 deployment promote --id <deployment-id> --env production`.)*
3. Verify `GET https://<your-domain>/api/health` returns `200`.
4. Revert the offending commit on git (`git revert`) before fixing forward so the next push to `main` does not re-introduce the bug.

### Scenario B — Bad Migration or Data Corruption

1. **Pause writes immediately**: disable the EventBridge / cron trigger calling `POST /api/cron/messages`.
2. **Roll back the application deployment** (`aws amplifygen3 rollback --env production --profile kept --region us-east-2`) to the prior compatible build.
3. **Take a forensic safety dump** of the current damaged database first (`aws amplifygen3 db dump --env production ...`).
4. **Restore the pre-release Postgres backup** (via AWS RDS point-in-time recovery / snapshot restore or `psql` from the pre-deploy logical dump following [Amplify Postgres Backup & Restore Guide](postgres-backup-restore.md)).
5. Verify `/api/health`, key shop counts, and RLS policies (`rowsecurity = t`) before re-enabling the scheduled cron trigger.
