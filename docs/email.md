# Email from your own domain

Kept sends verification links, password resets and staff invites. The app writes
every message to the `email_outbox` table first, then sends it through Resend
when `RESEND_API_KEY` and `EMAIL_FROM` are set. Without keys, messages stay in
the outbox and the app still works.

## Test locally without Resend

Run:

```bash
npm run check:emails
```

The check starts a fake email provider and a clean dev server on free local
ports. It uses the real signup, forgot-password and team forms. It checks the
verification, reset and invite emails, opens every link, submits every form,
and proves each link works once. It also checks that all three messages reached
the fake provider and have `sent_ms` set in the outbox. It removes its test
database when the checks pass.

Stop any running `npm run dev` first: both processes use `.next`. For a manual
look, start `node scripts/fake-email-provider.mjs`, then run the app with
`RESEND_API_KEY=fake`, `EMAIL_FROM='Kept <hello@kept.test>'` and
`RESEND_API_URL=http://127.0.0.1:4010/emails`. Open `http://127.0.0.1:4010` to
see the messages. Leave `RESEND_API_URL` empty in production.

## 1. Pick the address

Use a domain you own. The examples below use `example.com`, a reserved name:

- `EMAIL_FROM="Kept <hello@example.com>"`
- `SUPPORT_EMAIL="hello@example.com"`

Both values are environment variables. Do not put keys or addresses in the
repository. On Amplify, set them as environment variables for the branch (see
[the deployment guide](amplify-deployment.md)); on Fly, use secrets.

`SUPPORT_EMAIL` is the one support address, used on the site, in the footer,
on the terms, privacy, refunds and support pages, on the counter poster and on
the back of wallet passes. It is optional. While it is empty, those places show
no address and point to the support page instead, and `/api/health` lists
`SUPPORT_EMAIL is not set` under `warnings`. The warning does not change the
health result.

Test sites on Amplify (any environment not named `production`) show the demo
address `support@example.com` while `SUPPORT_EMAIL` is empty. Nobody receives
mail sent to it. Production never shows it, so set a real address before
launch.

## 2. Add the domain in Resend

1. Make a Resend account and open **Domains → Add domain**.
2. Enter the domain, not a full email address.
3. Choose the region closest to most of your customers.
4. Copy the records from the **Records** tab exactly as Resend shows them.

Resend normally asks for these records. The DKIM value is unique to your
domain; copy the real value from the dashboard.

| Purpose | Type | Host | Value |
| --- | --- | --- | --- |
| DKIM | TXT | `resend._domainkey` | `p=...` from Resend |
| Bounce return path | MX | `send` | `10 feedback-smtp.<region>.amazonses.com` |
| SPF for the return path | TXT | `send` | `v=spf1 include:amazonses.com ~all` |
| DMARC | TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:dmarc@yourdomain.com` |

Some new domains get CNAME records instead of the MX and TXT pair. Use exactly
what the Resend Records tab shows. On Cloudflare, set those CNAMEs to **DNS
only** (grey cloud); a proxied record will not verify.

Do not put the Resend SPF include on your root domain. It belongs on the
`send` return-path subdomain.

## 3. DMARC

Start at `p=none` so reports arrive without blocking mail. Once the reports
show that only your own mail passes, move to `p=quarantine`, then `p=reject`.
Keep one `_dmarc` record per domain and merge any report address that already
exists.

## 4. Verify

Run the DNS check against the real domain:

```bash
EMAIL_DOMAIN=example.com npm run check:email-dns
```

Then press **Verify DNS** in Resend. Verification can take minutes or up to 72
hours. After it passes, send a test from `/staff/forgot` and look at
`/staff/outbox` in development, or at the `email_outbox` row in production.

Check that:

- `sent_ms` is set,
- `error` is empty,
- the message arrives in the inbox, not only spam,
- the headers show `spf=pass`, `dkim=pass` and `dmarc=pass`.

## 5. If a message fails

The outbox keeps the provider error. Common causes:

- the domain is not verified in Resend,
- `EMAIL_FROM` uses a different domain from the verified one,
- a DNS record was removed or is proxied,
- the API key is a test key with no verified domain.

The app never retries a failed message by itself. The owner can request a new
verification or reset link.
