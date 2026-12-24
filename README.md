# Kept.

Stamp cards that live in Apple Wallet and Google Wallet. No customer app, no
account, no paper card.

Kept. is a self-serve loyalty card for small shops: seven card kinds, a tablet
counter, a rotating code, email verification and staff invites, a 100-visit free
allowance, a camera scanner with undo, customer cards with a QR and a delete
button, poster PDFs, and a dashboard for returning customers. The wallet pass
stays at the centre: one pass, signed and updated in place.

See [docs/README.md](docs/README.md) for the full documentation index, [docs/project-structure.md](docs/project-structure.md) for the folder map, [docs/amplify-deployment.md](docs/amplify-deployment.md) for the AWS Amplify Gen 3 Postgres deployment workflow, and [ROADMAP.md](ROADMAP.md) for how every feature maps to a phase.

---

## Folder Structure

```text
KEPT/
├── amplify.jsonc      # AWS Amplify Gen 3 hosting + backend config
├── next.config.ts     # Next.js headers, Server Action origins, external DB packages
├── migrations/        # PostgreSQL migrations with RLS enabled on all tables
├── docs/              # Setup, AWS Amplify, architecture, email & ops notes
├── scripts/           # End-to-end verification checks (npm run check:*)
└── src/
    ├── app/           # Marketing pages, /join, /card, /rate, /counter & API routes
    ├── components/    # Counter till UI, studio customizer, auth & marketing views
    └── lib/           # Postgres/PGlite db layer, pass signer, Wallet push, campaigns
```

---

## The stack, and why

| Piece | Choice | Why |
| --- | --- | --- |
| App | Next.js 15, TypeScript, React 19 | One deployable unit for pages and API. Route handlers are exactly what Wallet needs. |
| Style | Tailwind v4 | No runtime CSS-in-JS, so no flicker or layout shift on first paint. |
| Database | AWS Amplify Managed Postgres (`@aws-amplifygen3/db-js` + `pg`) / Local `PGlite` | Shared Postgres with RLS in the cloud (`migrations/`); zero-config embedded Postgres locally (`src/lib/db.ts`). |
| Hosting | AWS Amplify Gen 3 (`us-east-2`) | Git-connected `preview` (`*, !main`) and `production` (`main`) environments via `@aws-amplifygen3/adapter-nextjs`. |
| Pass signing | `node-forge` | PKCS#7 needs a real crypto library. Forge is pure JavaScript, so it cannot break on a server with a different libc. |
| Zip | `jszip` | Builds the .pkpass bundle in memory. |
| Push | Node `http2` + `jose` | APNs needs HTTP/2 and an ES256 token. Both are built in or tiny. No deprecated APNs package. |
| Images | `src/lib/png.ts` | Our own PNG writer on `node:zlib`. No `sharp`, no native binaries, no image service. |

The rule behind these choices: **fewer moving parts at runtime**. No native
modules, no external image service, no queue, no cron. Everything that runs on a
pass request runs in one Node process.

---

## GitHub Branches & Deployments

- **`preview` branch** → auto-deploys to the Amplify `preview` environment (`https://preview-cdjh--kept-sjonin.amplify.app`) with Managed PostgreSQL (`migrations/20261220001259_init_kept_schema.sql`).
- **`main` branch** → reserved for Amplify `production` (auto-deploys on push to `main` once your custom domain and production secrets are set; see [docs/amplify-deployment.md](docs/amplify-deployment.md)).

---

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
```

The first request creates the local database in `.data/pg`, makes dev signing
certificates in `.certs/`, and builds the demo card.

Check the engine:

```bash
npm run check                        # typecheck + production build
npm run check:schema                 # SCHEMA in src/lib/db.ts matches migrations/
npm run check:all                    # everything below, as CI runs it
npm run verify:pass                  # downloads the pass and checks hashes + signature
npm run check:counter                # 3-hour window, undo, scanned QR
npm run check:coupon                 # coupon joins, works once, expiry refused
npm run check:cards                  # stamp golden test and the shared card faces
npm run check:points                 # points join, visits, reward and remainder
npm run check:signup                 # a new shop of each kind, owner panel, first card
npm run check:billing                # free allowance, the pause, the plan page, prices, a comped demo shop
npm run check:design                 # the live card, colours, a logo and a shop photo
npm run check:limits                 # the 429, Retry-After and the slow note
npm run check:design-request         # the free design form, its inbox and private pictures
npm run check:card-kinds             # spin, levels, prepaid, membership and pack
npm run check:tenancy                # one shop cannot read or stamp another's cards
npm run check:allowance              # an undone visit does not use the free meter
npm run check:flow                   # signup, verify, join, 4 visits, reward, PDF
npm run check:emails                 # fake Resend: verify, reset and invite links
npm run check:marketing              # Wallet reach, an announced offer, came-back signals
npm run check:uptime                 # a deployed site answers and is healthy
npm run check:email-dns              # SPF, DKIM and DMARC for the sending domain
curl -s localhost:3000/api/health    # database, signer, Google, APNs
```

`verify:pass` does what Wallet does: it unzips the bundle, compares every SHA-1
hash in `manifest.json`, then verifies the PKCS#7 signature with `openssl`.

---

## Deploy

The app is one Node process with its database on disk, so the host needs an
always-on container and a persistent volume. `Dockerfile` and `fly.toml` do
that on Fly.io: the database and the pass certificates live on a 1 GB volume
at `/data`. The Fly app keeps the original infrastructure name `again-loyalty`;
the product name is Kept. A domain rename is a separate deploy.

1. Make the app and its volume:

   ```bash
   fly apps create again-loyalty
   fly volumes create data --size 1 --region sin
   ```

2. Set the private inbox key, then deploy:

   ```bash
   fly secrets set DESIGN_INBOX_KEY="$(openssl rand -hex 24)"
   fly deploy
   ```

3. Check `https://again-loyalty.fly.dev/api/health`.

`PUBLIC_BASE_URL` in `fly.toml` must be the app URL, and it is read at build
time, so change it before a deploy. Rename the app in `fly.toml` first if the
name is taken. A release keeps the volume, so cards, staff logins and designs
survive. One machine only: the message timer and the rate limits live in one
process.

## Backups

One file holds the database and the pass certificates. The scripts use
`flyctl` on your computer, so you need the Fly login there:

```bash
flyctl auth login
```

### Copy the volume off Fly

```bash
./scripts/backup-volume.sh
```

It packs `/data/pg` and `/data/certs` on the machine, downloads the file to
`backups/`, checks that `pg/PG_VERSION` is inside, writes a `.sha256` and
deletes copies older than 30 days. The output looks like
`backups/again-loyalty-20261213-031000.tgz`.

Options, put in front of the command: `APP` (default `again-loyalty`),
`BACKUP_DIR` (default `backups`), `KEEP_DAYS` (default 30).

Run it every day with cron. This line runs at 03:10:

```cron
10 3 * * * cd /path/to/kept && PATH="$HOME/.fly/bin:$PATH" ./scripts/backup-volume.sh >> backups/backup.log 2>&1
```

The app keeps serving during the copy, so a stamp that lands in the same
second can miss the file. Fly also keeps exact point-in-time snapshots (below)
for that reason. Copy the `backups/` folder to a second disk or a cloud drive
once a week. A backup on one disk is not a backup.

The `.tgz` holds customer names and emails. `backups/` is in `.gitignore`, so
never commit it. The file does not hold `DESIGN_INBOX_KEY` or the other
secrets: keep those in a password manager.

### Restore it

```bash
./scripts/restore-volume.sh backups/again-loyalty-20261213-031000.tgz
```

It does five steps:

1. Makes a safety copy of the live data first.
2. Uploads the file to the machine.
3. Unpacks it into `/data/restore.new`. The live data is not touched yet.
4. Moves `/data/pg` to `/data/pg.old`, then moves the restored `pg` in. The
   same happens for `certs`. A folder move on the same disk is instant.
5. Restarts the app and waits for `/api/health` to answer 200.

If the health check fails, the log shows why (`flyctl logs -a again-loyalty`)
and the old data is still in `/data/pg.old`. When the site looks right, remove
the old folders:

```bash
flyctl ssh console -a again-loyalty -C 'rm -rf /data/pg.old /data/certs.old'
```

A restore replaces every card, login, design and certificate with the state
at the time of the copy. Cards joined after that copy are gone.

### Fly's own snapshots

Fly takes one snapshot of the volume each day and keeps the last 5 days. A
snapshot is an exact point-in-time copy, so it does not care about a write in
the same second. It needs no computer of yours:

```bash
fly volumes snapshots list vol_4qoxg7lld8mj7xdr -a again-loyalty
```

`fly volumes show vol_4qoxg7lld8mj7xdr` prints `Snapshot retention: 5` and
`Scheduled snapshots: true`. To keep snapshots for 30 days:

```bash
fly volumes update vol_4qoxg7lld8mj7xdr --snapshot-retention 30
```

To restore from one, make a new volume from the snapshot, point `[[mounts]]
source` in `fly.toml` at the new name, and deploy:

```bash
fly volumes create data-restore --snapshot-id <snapshot-id> --size 1 --region sin -a again-loyalty
```

The `.tgz` copy is still needed: a snapshot lives inside Fly, so it does not
help if the account or the app is lost.

## Apple Wallet: going from dev to real

Dev certificates sign a valid bundle, but iPhone will not install it. Apple only
trusts certificates from its own account. Do this once:

1. Join the **Apple Developer Program** ($99/year).
2. In Certificates, Identifiers & Profiles, add a **Pass Type ID**, for example
   `pass.com.yourdomain.loyalty`. This string never changes.
3. Create a **Pass Type ID certificate** for it. Apple asks for a certificate
   signing request, which you make in Keychain Access on a Mac.
4. Download the **WWDR** intermediate. Pass Type ID certificates chain to
   **AppleWWDRCAG4**. G2, G3, G5 and G6 will fail even if the file looks fine.
5. Put the three PEM files somewhere safe and set the paths:
   `APPLE_PASS_CERT_PATH`, `APPLE_PASS_KEY_PATH`, `APPLE_WWDR_CERT_PATH`. Also
   set `APPLE_PASS_TYPE_ID` and `APPLE_TEAM_ID`.
6. For push updates, make an **APNs auth key (.p8)** and set
   `APPLE_APNS_KEY_PATH`, `APPLE_APNS_KEY_ID` and `APPLE_APNS_TEAM_ID`.

Two details that break most implementations:

- The manifest uses **SHA-1**. The PKCS#7 signature also uses **SHA-1**, with a
  `signing-time` attribute and the WWDR certificate in the bundle.
- The certificate expires. When it does, installed passes still open, but you
  cannot sign new ones or push updates. Put the renewal date in a calendar.

---

## Google Wallet

1. Create a **Google Wallet API Issuer** account in the Google Pay and Wallet
   console.
2. Create a **service account** in Google Cloud and enable the Google Wallet
   API.
3. Put the issuer id in `GOOGLE_WALLET_ISSUER_ID` and the service account JSON
   in `GOOGLE_WALLET_SA_PATH` (or base64 in `GOOGLE_WALLET_SA_JSON_BASE64`).
4. New issuers are in **Demo Mode**. Passes show `[TEST ONLY]` until you
   complete the business profile and request publishing access. Do that early,
   because Google reviews it.

The save link puts the class and the object in one signed JWT, so there is no
separate class creation call. In production, create the class once and reuse it.

Google fetches the program logo itself, so the logo must be a **public HTTPS URL
that returns a PNG of at least 660x660 px, with no redirect**. The app serves a
1024x1024 square PNG at `/api/wallet/logo/{serial}` and builds the URL from the
request host, then from `PUBLIC_BASE_URL`. If both are HTTP or local, it stops
with a clear message instead of sending Google a link that will fail. You can
set `GOOGLE_WALLET_LOGO_URL` to use your own image.

---

## The update path

```
 counter app  ──POST /api/demo/stamp──▶  database (version + 1)
                                              │
                                    rebuild + sign pass
                                              │
                                    ┌─────────┴──────────┐
                              APNs push (empty)    pass cached
                                    │
                        phone wakes, calls the pass web service
                                    │
                     GET /api/v1/passes/{type}/{serial}
                          If-Modified-Since → 304 or new bytes
```

A push carries no data. It only tells the phone to ask. The phone sends
`If-Modified-Since`, and we answer `304 Not Modified` when nothing changed, so
the common case is one cheap request.

### Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/passes/{serial}?token=…` | The download behind "Add to Apple Wallet". A real card needs its member token; the demo card is public. |
| GET | `/api/v1/passes/{passTypeId}/{serial}` | Latest version for an installed pass |
| POST | `/api/v1/devices/{deviceId}/registrations/{passTypeId}/{serial}` | Register a device for updates |
| DELETE | `/api/v1/devices/{deviceId}/registrations/{passTypeId}/{serial}` | Stop updates |
| GET | `/api/v1/devices/{deviceId}/registrations/{passTypeId}?passesUpdatedSince=` | Which passes changed |
| POST | `/api/v1/log` | Device logs |
| GET | `/api/wallet/google/{serial}?token=…` | Google Wallet save link. A real card needs its member token; the demo card is public. |
| GET | `/api/cards/{serial}/code?token=…` | Next 20-second code for the member page |
| POST | `/api/demo/stamp`, `/api/demo/reset` | Demo actions |
| GET | `/api/health` | Status probe |
| POST | `/api/demo/age` | Dev only: move a card's last visit back, to check win-back |
| GET/POST | `/api/demo/campaigns` | Dev only: inspect the queue, run the automations, or make one campaign due now |
| GET | `/api/demo/growth` | Dev only: cards, reviews, invites, referrals, offers and claims |
| POST | `/api/demo/join` | Dev only: make a card through the real join path. Send `shop` to pick a shop. |
| POST | `/api/demo/delete-card` | Dev only: delete a test card through the member path |
| POST | `/api/demo/signup` | Dev only: make a shop and its owner through the real signup path. |
| POST | `/api/demo/coupon-expire` | Dev only: move a coupon into the past |
| POST | `/api/demo/set-visits`, `/api/demo/set-stamps` | Dev only: set a counter for a test |
| POST | `/api/counter/redeem` | Staff: hand over a reward (JSON) |
| GET | `/api/counter/dashboard?days=30` | Staff: the dashboard numbers (JSON) |
| GET | `/api/counter/marketing` | Staff: reach, growth and promotion results (JSON) |
| GET | `/api/counter/campaigns/{id}` | Staff: live progress for one campaign (JSON) |
| POST | `/api/cards/{serial}/spin` | Member: one prize spin on a full spin card |
| POST | `/api/counter/wallet` | Staff: top up, charge, renew, sell a pack or use a visit |
| POST | `/api/design` | Anyone: send a free design request |
| POST | `/api/design/inbox` | Operator: mark a design request done |
| GET | `/api/design/inbox/asset` | Operator: one private request picture |

### Pages

| Page | Who | What |
| --- | --- | --- |
| `/staff/login` | staff | Email and password. A 30-day HttpOnly session. |
| `/counter` | staff | Tablet page: member code, 20-second code, big keypad, latest stamps. |
| `/counter/dashboard` | staff | New cards, visits, rewards, returning customers, join sources. |
| `/counter/marketing` | staff | Send a promotion, Wallet reach, growth and promotion results. |
| `/counter/shop` | staff | Shop name, reward, stamp count, colours, locations, messages. |
| `/counter/messages` | staff | Campaign to a group, quiet hours, birthday and win-back. |
| `/counter/team` | owner | Invite a staff or manager login. |
| `/counter/plan` | staff | Plan & billing: the free meter, the prices and the buttons. |
| `/counter/design` | staff | Card design: colours, a logo, a photo and the live card. |
| `/counter/customers` | staff | Every card, with search, stamps, join date and last visit. |
| `/counter/poster` | staff | Printable poster with the join QR. |
| `/counter/table-tent` | staff | Printable table card with the join QR. |
| `/counter/story` | staff | 9:16 story card and its tagged link. |
| `/signup` | new shop | Pick a card kind, make the shop and the owner login. |
| `/pricing` | anyone | The free plan with 100 visits, and Unlimited at both prices. |
| `/features` | anyone | Every feature, grouped for a shop owner. |
| `/cards` | anyone | All seven live card kinds, each with a join QR. Prepaid is off for the UK trial. |
| `/terms`, `/privacy`, `/refunds`, `/support` | anyone | Plain-English terms, privacy, refunds and help. |
| `/design` | anyone | Free design request: shop details, a logo and up to 3 photos. |
| `/design/inbox` | operator | Private list of design requests, with the pictures. |
| `/join/{slug}` | customer | Public join page behind the poster QR. |
| `/join/{slug}/joined/{serial}/{token}` | customer | Wallet buttons and the live code after joining. |
| `/card/{serial}/{token}` | member | Public page with the live code, the staff QR and delete. |

---

## How it stays fast

- **One build per version.** The signed bundle is cached in `rendered` and keyed
  by version and base URL. A repeat download reads one row.
- **304 before work.** The latest-pass endpoint checks `If-Modified-Since` first
  and returns before touching the signer.
- **No native code on the hot path.** Signing and images are pure JavaScript.
- **Images are drawn, not fetched.** No CDN call inside a pass request.

The card line under the preview shows the real numbers: bytes, build time, and
whether that render came from cache.

---

## Phase 2: the shop side

Seeded demo logins exist for local checks. They are not printed or filled in on
the login page. Set a different demo password before real use.

### The 20-second code

- Six digits from HMAC-SHA256 over the card secret, the serial and a 20-second
  step. It cannot be guessed from the member code.
- The current step and the one before it pass, so a code lives at most 40
  seconds. The card stores the last step it used, so one code stamps once.
- One visit per card every three hours, enforced in the same SQL update that
  adds the stamp. A second tap inside the window cannot land. A correct visit
  can be undone for ten minutes.
- The member page fetches the number from `/api/cards/{serial}/code?token=…`.
  The browser never sees the secret.
- The page keeps the old number on screen while it fetches the next one, then
  swaps without a gap.
- If the network drops, it waits 2, 4, 8, 15, then 30 seconds between tries. It
  retries at once when the phone reports it is online again.

### Limits in this phase

- One shop per team. There is no shop list or signup yet.
- Email verification, password reset and staff invites are built. Unverified
owners still get a counter with a resend banner.
- Roles are owner, manager and staff. Only the owner invites or changes billing;
- owner and manager can change shop settings.
- Staff can type the 6-character code or scan the member's QR with the camera.
- The login throttle lives in memory on one process. Move it to a shared store
  before running more than one instance.

## Phase 3: join and customers

A customer scans the poster, types a first name, and has a card. No account and
no app.

- `/join/{slug}` makes the card in one insert. It gets a random serial, a unique
  6-character code, its own code secret and the shop's welcome stamp (a setting
  on the Shop page).
- The welcome page offers Apple Wallet, Google Wallet and the live code.
- `/counter/poster` renders a printable poster with the join QR, and
  `/counter/poster.pdf` downloads an A4 PDF. The QR is made on the server with
  the `qrcode` package, so no image service is involved.
- `/counter/customers` lists every card with its name, code, stamps, join date
  and last visit. Search matches the name or the code.

The card exists before the pass is downloaded, so the first stamp works at once.
The pass is signed on the first download and cached after that.

Limits: one poster design; a card holds a first name only. The public join page
has a per-address rate limit and a hidden bot field.

## Phase 4: messages

A message goes on the back of the card as "From the shop" and the pass gets a
push, so the phone shows it without an app.

- `/counter/messages` sends now, in an hour, or tomorrow at 10:00 shop time, to
everyone, regulars (4+ visits), cards close to a reward, or cards not seen for
30 days.
- Quiet hours default to 22:00–08:00 in the shop timezone. A send inside the
window waits for the first allowed minute instead of being dropped.
- One card gets at most `messages_per_week` messages in seven days (default 2).
The cap covers campaigns, birthday and win-back.
- Birthday is optional at join. On the day, the card gets one gift stamp. The
year is stored, so it happens once.
- The halfway gift adds one free stamp when a card reaches its halfway mark,
once per cycle.
- Win-back sends once when a card with 2+ visits is late by 1.8x its usual visit
gap, with a floor of 14 days. It then waits 30 days before the next try.
- One in-process timer runs once a minute. `ensureSeed()` starts it. A send left
in `sending` by a crash returns to `scheduled` on the next tick.

Limits: one timezone per shop; no per-customer opt-out; the timer lives in one
process, so a second instance would need a shared queue; the weekly cap is a
plain count, not a calendar week.

## Phase 5: growth

Three loops, each in its own module.

- **Private rating, then Google.** A card with at least `review_after_visits`
  visits (default 5) gets one invite. The link uses a 32-byte token, works once
  and lasts 30 days. The rating is private. Every rating, whatever the
  score, then sees the same link to the shop's Google review page. A shop pastes that https link on the Shop page; there is no
  Google API. The ask is transactional, so it skips the weekly cap and quiet
  hours. One ask per card per 90 days.
- **Bring a friend.** Every card gets a share code. `/join/{shop}?ref=CODE`
  joins through the normal one-field form. The referral waits, then pays both
  cards `referral_stamps` bonus stamps on the friend's first staff stamp. The
  claim and both stamp updates run in one transaction. A full card waits for
  the reward, and the other card gets its own pass push.
- **Dated offer.** One live offer per shop. It has a last day in shop time and
  shows on the member page. Staff mark it used by member code on
  `/counter/offers`; one card can use it once. The optional "tell everyone"
  message uses the Phase 4 sender, so quiet hours and the weekly cap apply.

New pages: `/rate/{id}/{token}`, `/counter/reviews`, `/counter/offers`. The demo
uses `https://g.page/r/marlow-coffee/review` as its Google link.

Limits: the Google step is one link, not a review count; one offer at a time;
a referral pays on the first stamp only; a card needs a staff stamp to start a
referral, not a download.

## Phase 6: the dashboard

`/counter/dashboard` shows 7, 30 or 90 shop-local days.

- **New cards:** cards created in the range, with the total card count.
- **Visits:** staff stamps in the range. Gift and referral stamps do not count.
- **Rewards:** every reward handed over at the counter. A new `redemptions`
  table records each one inside the redeem flow.
- **Returning customers:** cards that got their 4th staff stamp in the range.
  Undone visits do not count.
- **Join sources:** poster QR, table tent, Instagram story, friend link, shared
  link or direct. Each printed QR carries `?src=poster`, `?src=tent` or
  `?src=story`. A friend link wins, so that card is tagged `friend`.
- **Visits a day:** one bar per shop-local day. The page also lists the newest
  cards and the newest rewards.

The poster, table tent (`/counter/table-tent`) and story card (`/counter/story`)
use the same shop colours and QR code. The table tent prints for a fold; the
story card is a 9:16 frame to screenshot, with the tagged link under it.

Limits: "money won back" needs the value of each sale, so the dashboard does
not show it. Reward counts start with the new `redemptions` table; rewards
handed over before this update are not backfilled. The page reads the live
tables on every load; a shop with very many visits would want a nightly rollup
later. A join source is fixed at join time.

## Phase 7 so far: the coupon and points

A shop has one kind, chosen when the shop is made; every card copies it at
join. The stamp shop is unchanged.

- Demo shop: Hearth Loaf at `/join/marlow-coupon`. The offer is "20% off your
  first loaf", valid 30 days. Its seeded login is for local checks only.
- The join page previews the offer. The joined page, member page and pass show
  the coupon, "Ready" or "Used", and the end date instead of stamp dots.
- The counter uses the same member code and 20-second code. A coupon use works
  once, before its end date. The use is one atomic update, records a visit and a
  redemption, and rebuilds the pass once. A second try is refused.
- The Shop page edits the offer, details, validity days and colours. New
  validity days apply to new coupons; issued cards keep their date. Referrals,
  birthday, halfway and win-back are off for this kind.
- A coupon shop can ask for a private rating after its one use. The old rule
  needed two visits, so a coupon never reached it.
- `npm run check:coupon` checks join, pass fields, one use, replay refusal,
  expiry, the rating ask and the dashboard counts against a running dev server.

### The points card

- Demo shop: Casa Verde at `/join/marlow-points`. One visit adds 25 points,
  and a reward costs 60. Its seeded login is for local checks only.
- The join page, joined page, member page and pass show points, a progress bar,
  the reward and the points to go. There are no stamp dots.
- The counter uses the same member code and 20-second code. One visit adds the
  shop's points in one atomic write and logs the visit. The pass rebuilds once.
- A reward takes 60 points and keeps the rest. A card with 75 points shows 15
  after the reward. A card below 60 points is refused.
- The Shop page edits points per visit, points for a reward, and colours. A save
  copies the new numbers to every points card. The card keeps its points.
- `npm run check:points` joins, reads the pass fields, makes three visits,
  redeems, checks the 15 points left and checks the dashboard counts.

Limits: birthday, halfway and referral gifts are off for a points card in this
slice. They need a unit-aware bonus helper. The points card has one reward tier.

### The card chooser

`/cards` is the card chooser. It shows the three built kinds as a swipeable
fan, with a live QR join code on each card. The arrows, the side cards, the
keyboard arrows and a swipe change the active card. "Choose this card" opens
that kind's live demo join page. The home page links to it as "Card kinds".
This is the demo chooser. The real signup page is `/signup`: a new shop picks
its kind there and gets its own join page. The demo buttons still open the
three Marlow joins.

### The shared card face

`src/lib/cards/engine.ts` holds `CardFace`: one display shape with a headline,
value, target, unit, reward, to-go line, status and action label. The stamp,
coupon and points builders live beside it. The counter, member page, join preview, joined
page, pass JSON, strip image and Google Wallet fields read the face, so copy
cannot split between screens.

`npm run check:cards` is the stamp golden test. It resets the demo card, reads
the pass and the face from `/api/demo/face`, and compares both to
`scripts/fixtures/cards.golden.json`. A coupon pass and face are compared too.
Dates, member codes, card tokens and the host are normalised.

Limits: spin, levels, pack and membership are still to come. The face layer is
shared; the visit steps still run in `counter.ts`. A coupon card cannot be
reissued with a fresh offer. A shop cannot change kind after its first card.

## Phase 8: signup

`/signup` makes a shop. A new owner picks a stamp, points or coupon card, names
the shop, and sets the reward or offer. One submit makes the shop, the owner
login and a signed-in session.

- The join link comes from the shop name: `/join/{slug}`. A name already in use
  gets `-2`, `-3`, and so on.
- The chosen kind is fixed after the first customer joins. Every card copies it.
- Stamps start at 8, with the first stamp on us and referrals on. Points start
  at 10 a visit and 60 for the reward. A coupon starts with one use, 30 days and
  the default details.
- The owner lands on the new join page with a `?new=1` setup panel that links
  to its counter and poster.
- `/cards` is still the demo chooser for the three Marlow demo shops.
- `npm run check:signup` makes a test shop of each kind, checks its join page,
  owner login, counter and first card, then checks `/cards` and the stamp demo.
  It also checks the owner's `?new=1` setup panel: shown to the owner, hidden
  from visitors and other shops, and both of its links work. It adds one test
  shop per kind on each run.

### Free allowance

- A new shop gets 100 free visits. One counter visit is one stamp on every
  card kind. Joins, rewards and gift stamps do not use it.
- The counter header shows `Free plan · 62 of 100 stamps`.
- At 100, the counter refuses visits and rewards, and the join page shows a
  paused card instead of the form. Cards already in a phone keep working, and
  the shop keeps its data.
- The visit gate and the card write share one transaction with the shop row
  locked, so two tablets cannot share the last free visit.
- `/counter/plan` shows the meter, the free visits left and the two prices:
  £19 + VAT a month or £190 + VAT a year. The owner turns on Unlimited with one button.
  Cancel keeps the plan to the end of the paid period.
- A quiet note appears from 80 visits, with the visits left and a link to the
  plan page. `/pricing` shows the free plan and both prices to anyone, and the
  signup page says `First 100 visits free. No card needed.`
- With Dodo keys the owner pays on Dodo's hosted checkout. Dodo sends a
  signed webhook, and only that webhook changes the plan. A webhook call with
  no valid signature gets 401.
- The local dev provider sets the plan with no payment and takes no money.
- Demo shops are comped, so their visits never hit the pause.
- `npm run check:billing` walks 98 → 99 → 100 with real visits, checks that the
  101st is refused and not logged, and checks the paused reward and join on a
  stamp, points and coupon shop. It then subscribes, cancels and expires the
  test shop and checks each plan state.

Limits: the Dodo checkout, the signed webhook and the customer portal are
built, but real payments need the Dodo key, the webhook secret, two product
ids and a public HTTPS URL. A login belongs to
one shop, so a second shop needs a second email. Rate limits cover signup,
join, login and the free design form, in one server process. The plan for the
rest of billing is in [docs/phase-8.2-plans-and-billing.md](docs/phase-8.2-plans-and-billing.md).

### Card design

- `/counter/design` shows the live card, three colour pickers, six presets, a
  logo and one photo of the shop. The owner saves; the counter nav and the Shop
  page link to it.
- The browser crops the upload to a 660x660 logo and a 750x246 photo, both PNG.
  The server checks the bytes and the size, so it never opens a 12 MB photo.
- The photo sits behind the stamps, the points bar or the coupon band, under a
  wash of the card colour. The logo goes on the Apple pass and the Google
  Wallet card, and it replaces the drawn mark.
- A save gives every card a new version, rebuilds the pass and sends a push.
  The pictures are public at `/api/shop-assets/{slug}/{kind}` with a version.
- `npm run check:design` makes a shop, saves colours, a photo and a logo, and
  checks each change in the pass. It also checks the 401, a broken image and a
  photo of the wrong size.

Limits: the photo is centre-cropped, the logo is contained, and there is one of
 each. The full plan is in [docs/phase-8.3-card-design.md](docs/phase-8.3-card-design.md).

### The free design service

- `/design` is the done-for-you service. A shop sends its details, a logo and up
to 3 photos. A person draws the card and replies by email in 1 working day.
- The browser crops the pictures again: a 660x660 PNG logo and up to three
1200x800 JPEG photos. The server checks the bytes and the size.
- The request and its pictures go into `design_requests`. Nothing is public: the
pictures are served only to the private inbox.
- `/design/inbox` lists the requests. The link needs `DESIGN_INBOX_KEY`; in
development `dev-inbox-key` works. The operator marks a request done after the
reply.
- The app does not send email. The operator replies from their own inbox, so the
service needs no third-party account.
- `npm run check:design-request` sends a request, checks the refusals, opens the
inbox with the dev key, checks both pictures byte for byte, marks it done and
checks the rate limit.

Limits: a person must answer each request, and nothing alerts them about a new
one. A daily cleanup deletes a request and its pictures 90 days after the last
contact. The inbox key is a link secret, not a login. The full plan is in
[docs/phase-8.4-design-service.md](docs/phase-8.4-design-service.md).

## Phase 7: all eight card kinds

Every kind lives in Apple Wallet, Google Wallet, the join page, the member page,
the counter, the customer list and the pass:

- **Stamps:** one stamp each visit. A full card earns the reward.
- **Spin to win:** like stamps, but a full card spins a weighted prize wheel on
the member page. Staff hand over the prize, then the card restarts.
- **Points:** a visit adds points; a reward takes its points and keeps the rest.
- **Levels:** every visit counts. The level climbs through the shop's list and
never moves down. Each level has its own perk.
- **Prepaid:** staff top up a balance at the counter, with the shop's bonus, and
charge a later visit. The balance never goes below zero.
- **Membership:** a set number of visits a month or week. Staff start or renew
it and use one visit. Unused visits carry over once.
- **Visit pack:** staff sell a pack of visits with an end date. Each visit uses
one.
- **Coupon:** one offer, used once, before its end date.

Settings: the Shop page edits the prizes, the level ladder, the top-up bonus,
the membership plan and the pack, and a save pushes every card. Signup offers
all eight kinds. Each kind has a seeded demo shop for local checks; the login
page does not print its address or password. `npm run check:card-kinds` runs
every path end to end.

Limits: a prepaid balance is stored value, so a lawyer must review it before a
real shop takes money. Points have one reward level. Membership and pack money
is recorded, not charged by the app. The kind is fixed after the first card.
The plan is in [docs/phase-7-wallet-kinds.md](docs/phase-7-wallet-kinds.md).

## Phase 9: rate limits

- `src/lib/rate-limit.ts` is a fixed-window counter. `src/middleware.ts`
  counts POSTs on the public writes: `/api/demo/*` 120 a minute, signup 20 and
  join 60 in ten minutes, login 40, the design save 60 and the free design form
  20 in ten minutes. Each rule counts per address and per path, so one shop
  cannot block another.
- An API call over the limit gets `429` with `Retry-After`. A form gets
  `?slow=1`, and the join, signup and login pages show a plain note.
- Only a POST counts. Reads, page loads and pass downloads do not.
- The counter and the Dodo webhook are not limited: a busy counter must work,
  and Dodo must be able to retry a real payment event.
- `npm run check:limits` fills a bucket with a test address, checks the 429 and
  the note, and checks that a second address and a page read still work.

Limits: the counts live in one process, so a second instance starts empty. The
proxy must replace `x-forwarded-for`; a client-supplied value would make a new
bucket for every request. Backups, monitoring and the legal review are next.

## Phase 10: the marketing view

`/counter/marketing` is the shop owner's view of the card as a marketing
channel.

- **Send a promotion.** The same sender as Messages, with three starting texts:
  new launch, 20% off, and we miss you. The 140-character limit, audience,
  timing, quiet hours and weekly cap still apply.
- **Send in the background.** A send now returns at once. A worker updates the
  cards one at a time, shows live progress on Messages and Marketing, and
  retries a failed card up to three times. Each card has one delivery row, so a
  crash or a retry cannot send twice.
- **Announce an offer.** "Tell everyone now" on the Offers page makes the offer
  and a campaign, then links them. The marketing view shows the offer uses next
  to the message that announced it.
- **See the reach.** Cards, iPhone Wallet cards, distinct devices, cards reached
  by a promotion in 30 days, and offer uses in 30 days.
- **See the growth.** New cards, visits and returning customers for 30 shop-local
  days, with a link to the full dashboard.
- **See each result.** Cards updated, cards that came back within 7 days, and
  offer uses from cards that got that message. A promotion with no linked offer
  shows visits after the send instead.

Limits: Wallet reach counts Apple Wallet device registrations. A card that
joined but was not added to a phone, and every Google Wallet card, is not in
that count. A card update is not a phone push: a background wake needs Apple
push, and `/api/health` says whether it is on. A visit after a message is a
signal, not proof that the message caused it. There is no sale value in the
data, so the page shows no revenue or money saved.

The worker runs in the same Node process as the site, because the database is
embedded. It starts on the first page or a health check, and wakes when a send
is queued. If the process stops, the next start picks up a send that was in
progress. A send to a very large list takes time, but it does not hold a
request open. A card that is still not updated after three tries stays in the
failed count.

`npm run check:marketing` joins a test card, registers a simulated iPhone,
announces an offer, queues the campaign, checks that the request returns before
the worker finishes, polls the live progress, checks that every card has one
send row, stamps the card, checks each number on the API and the page, and
deletes the test card to prove its delivery row is gone.

## Not the product yet

Done: signing, caching, push, device endpoints, locations, shops, staff logins,
the counter, the rotating code, rewards, joining, the welcome stamp, the poster,
the customer list, campaigns, quiet hours, win-back, birthday, the halfway gift,
private ratings, Google review links, referrals, dated offers, the dashboard,
join-source tracking, the table tent, the Instagram story card, the coupon card,
the points card, self-serve signup, plans and billing, the card design, the free
design service, all seven card kinds (prepaid is off for the UK trial), and the marketing view.

Still missing, in order:

1. Plans and billing: the live Dodo keys and one test-mode run (the allowance,
   the plan page, the Dodo adapter, the signed webhook and `/pricing` are built;
   the rest is planned in
   [docs/phase-8.2-plans-and-billing.md](docs/phase-8.2-plans-and-billing.md)).
2. The legal review for prepaid. The balance is built, but it holds customer
   money, which is regulated in many countries. Keep it off real shops until a
   lawyer signs off.
3. Monitoring and the legal review. Backups are built (see Deploy). Rate limits
   now cover signup, join, login, the design save and the demo endpoints.

Two risks to keep an eye on:

- **Prepaid balances** hold customer money. In many countries that is regulated.
  Leave it out until a lawyer signs off.
- **Rate limiting** covers signup, join, login, the design save and the demo
  endpoints. The counts live in one process; move them to a shared store before
  several instances run.
