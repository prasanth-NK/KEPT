# AWS Amplify Gen 3 Deployment & Database Guide

Kept is configured for **AWS Amplify Gen 3** (`amplify.jsonc`) in **`us-east-2`** with a managed **PostgreSQL** backend (`@aws-amplifygen3/db-js` + `pg`) and **Next.js 15** via `@aws-amplifygen3/adapter-nextjs`.

---

## Branch & Environment Strategy

| Git Branch | Amplify Environment | Auto-Deploy Trigger | Purpose |
|---|---|---|---|
| `preview` | `preview` (`https://preview-cdjh--kept-sjonin.amplify.app`) | Push to non-`main` branches (`*, !main`) & same-repo PRs | Testing, staging, and database migration verification |
| `main` | `production` | Push to `main` | Reserved for production launch once a custom domain and secrets are configured |

> [!IMPORTANT]
> Never push experimental changes directly to `main` before adding your custom domain and production secrets — `production` builds and deploys automatically on every push to `main`.

---

## Database Architecture (`src/lib/db.ts`)

1. **Amplify Cloud / Local Stack (`@aws-amplifygen3/db-js` + `pg.Pool`)**:
   - Used automatically whenever `AMPLIFY_BACKEND_BRANCH_ARN`, `AMPLIFY_DATABASE_HOST`, or a loopback `AMPLIFY_BACKEND_URL` is present.
   - Connects as `amplify_admin` over TLS using short-lived IAM-minted tokens refreshed automatically by `connector.pgConfig()`.
2. **External Postgres (`DATABASE_URL`)**:
   - Supported when `DATABASE_URL` is set directly.
3. **Zero-Config Local Dev (`@electric-sql/pglite`)**:
   - Used automatically for `npm run dev` and `npm run check:*` offline suites (`DATABASE_DIR=./.data/pg`).

---

## Migrations & Row Level Security (`migrations/`)

- Schema changes belong in timestamped SQL files inside `migrations/` (for example `migrations/20261220001259_init_kept_schema.sql`).
- Amplify applies pending migrations automatically before building and deploying the frontend.
- All 27 Kept tables have `ENABLE ROW LEVEL SECURITY` set with **zero grants to `anon` or `authenticated`**. Direct public calls to `/rest/*` fail with `HTTP 401` (`42501: permission denied`), while Next.js server routes handle staff authentication and shop-tenant scoping.

---

## Required Production Checklist

Before merging `preview` → `main` (or running `aws amplifygen3 deploy -e production --profile kept --region us-east-2`):

1. **Custom Domain**: Attach your domain (`aws amplifygen3 domain add <domain> --env production --profile kept --region us-east-2`).
2. **Runtime Variables & Secrets** (`aws amplifygen3 var set <KEY> <VALUE> --env production`):
   - `PUBLIC_BASE_URL` = `https://<your-domain>` (required for Server Action origin checks in `next.config.ts`)
   - `DATABASE_DIR=/tmp/kept-pg` & `CERTS_DIR=/tmp/kept-certs` (writable `/tmp` fallback)
   - `DESIGN_INBOX_KEY` (`--secret`)
   - `RESEND_API_KEY` (`--secret`) & `EMAIL_FROM`
   - `SUPPORT_EMAIL` (required before launch, because the legal pages send people to support): the support address shown on the site, the poster and wallet passes. Until it is set, `/api/health` lists a warning, production shows no address, and test sites show `support@example.com`.
   - `COMPANY_LEGAL_NAME`, `COMPANY_NUMBER`, `COMPANY_REGISTERED_ADDRESS` (optional): shown in the footer and on the terms and privacy pages when set.
   - Apple Wallet (`APPLE_PASS_TYPE_ID`, `APPLE_TEAM_ID`, certs/APNs keys with `--secret`) & Google Wallet (`GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_WALLET_SA_JSON_BASE64` with `--secret`)
   - Billing (`BILLING_PROVIDER=dodo`, `DODO_*` keys with `--secret`)
3. **Verify Health**: Confirm `GET https://<your-domain>/api/health` returns `{"ok":true,"database":true,...}`.

These are plain environment variables for the app, read when a page is
requested, so a change shows after the next deploy of that branch. Set them
for each environment (`preview` and `production`) and redeploy the branch.
Do not commit them to `amplify.jsonc`.
