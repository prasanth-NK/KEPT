# Roadmap

Kept. is the product. This file records what is built, what is checked and what
is still waiting on infrastructure.

Status: the card engine, counter, join, growth and dashboard are built. Signup,
email verification and reset, staff roles and invites, billing, the card design
and the free design service are built. The live payment and email keys, the
domain DNS records and external monitoring accounts are still pending.

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Pass engine: sign, zip, cache, push, device endpoints, locations | done |
| 2 | Shops, staff logins, the counter, the 20-second code, visit window, rewards | done |
| 3 | Join page, welcome stamp, poster QR, customer list | done |
| 4 | Messages: campaigns, quiet hours, win-back, birthday, halfway gift | done |
| 5 | Google reviews, private rating, referrals, dated offers | done |
| 6 | Dashboard: returning customers, visits, rewards, join source | done |
| 7 | The other seven card types | done · all eight kinds built and checked |
| 8 | Signup, card designer, plans and billing | in progress · signup, billing, card design and the free design service built |
| 9 | Hardening: rate limits, backups, monitoring, legal | in progress · rate limits built |

## The site, feature by feature

| Feature | Phase |
| --- | --- |
| Card in Apple Wallet and Google Wallet | 1 |
| A lock screen note on every stamp | 1 |
| Nearby reminder from a shop location | 1 |
| Shop name, reward, colours, stamp count | 2 |
| A login for every staff member | 2 |
| Counter station on any old tablet | 2 |
| Code that changes every 20 seconds, one stamp per visit | 2 |
| Join by scanning the poster QR, first name only | 3 |
| Welcome stamp on join | 3 |
| Counter poster with a QR | 3 |
| Customer list per shop, kept separate | 3 |
| Table tent, Instagram story | 6 |
| Campaigns to everyone, regulars, near a reward, lapsed | 4 |
| Quiet hours and a weekly message cap | 4 |
| Win-back when a regular is late | 4 |
| Birthday bonus | 4 |
| A gift at halfway | 4 |
| Google review ask after N visits, private rating first | 5 |
| Bring a friend, bonus stamp for both | 5 |
| Offer with an end date, staff marks it used | 5 |
| Returning customers, visits, rewards | 6 |
| Which poster or story brought people in | 6 |
| Eight card types: stamps, spin, points, levels, prepaid, membership, pack, coupon | 7 |
| Logo and photo design, done for the shop | 8 |
| Self-serve signup and the owner setup panel | 8 |
| First 100 stamps free, then a plan at $29 a month or $290 a year | 8 |
| India: Starter at ₹199 a month for 1,000 stamps, Unlimited at ₹999 a month | 8 |
| Tap stand hardware | outside software |

## Phase 3, as built

- `/join/{shop}` takes a first name and makes a card in one insert.
- The card gets a random serial, a unique 6-character code, its own code
  secret and the shop's welcome stamp.
- The welcome page offers Apple Wallet, Google Wallet and the live code.
- `/counter/poster` prints a poster with a QR for the join link.
- `/counter/customers` lists every card, with search, stamps, join date and
  last visit.

## Phase 4, as built

- `/counter/messages` sends a campaign now, in an hour, or tomorrow at
  10:00 shop time. The groups are everyone, regulars (4+ visits), cards close
  to a reward, and cards not seen for 30 days.
- Quiet hours default to 22:00–08:00 in the shop timezone. A send inside the
  window waits for the first allowed minute.
- One card gets at most `messages_per_week` messages in seven days. The cap
  covers campaigns, birthday gifts and win-back.
- Birthday is optional at join. A card with a month and day gets one gift stamp
  on the day; the year is stored so it happens once.
- The halfway gift adds one free stamp when a card reaches its halfway mark,
  once per cycle.
- Win-back sends once when a regular is late by 1.8x their usual gap (at least
  14 days), then waits 30 days.
- One in-process timer runs once a minute and is started by `ensureSeed()`.
  A send left in `sending` by a crash goes back to `scheduled`.

## Phase 5, as built

- After `review_after_visits` visits (default 5), a card gets one private
  rating invite. The token works once and lasts 30 days. Every rating, whatever the
  score, then sees the same link to the shop's Google review page. The ask skips the weekly cap and quiet hours, and
  repeats at most every 90 days.
- `/join/{shop}?ref=CODE` links a friend to a card. The referral waits, then
  pays both cards `referral_stamps` bonus stamps on the friend's first staff
  stamp, in one transaction. A full card waits for the reward.
- One dated offer per shop, with a last day in shop time. It shows on the member
  page. Staff mark it used by member code on `/counter/offers`. One card can use
  it once. The optional message uses the Phase 4 sender and its quiet hours.
- New staff pages: `/counter/reviews` and `/counter/offers`. The rating page is
  `/rate/{id}/{token}`.
- `npm run check:growth` checks the three loops against a running dev server.

The architecture plan is in [docs/phase-5-architecture.md](docs/phase-5-architecture.md).

## Phase 6, as built

- `/counter/dashboard` shows 7, 30 or 90 shop-local days: new cards, visits,
  rewards, returning customers and a visits-a-day chart. The page also lists the
  newest cards and rewards.
- A returning customer is a card that got its 4th staff stamp in the range.
  Gift, referral and undone visits do not count as visits.
- `redemptions` records every reward handed over. The redeem flow writes one
  row; a count failure cannot block the reward.
- `cards.join_source` records where a card came from. The printed QR codes use
  `?src=poster`, `?src=tent` and `?src=story`. A share link tags the card as
  `friend` and wins over the printed source.
- `/counter/table-tent` prints a fold card. `/counter/story` shows a 9:16 card
  to screenshot, with its tagged link. Both live under the Poster page links.
- `npm run check:dashboard` checks the tags, the reward count and the chart
  totals against a running dev server.

Money won back is not built: it needs the value of each sale. The dashboard
shows rewards handed over, not revenue. Reward counts start with the new
`redemptions` table; older redeems are not backfilled.

## Phase 7 all eight card kinds, as built

- Spin to win, levels, prepaid, membership and pack join stamps, points and
  coupon. The shared `CardFace` layer drives every screen.
- Spin: a full stamp card spins a weighted wheel on the member page. The server
  picks the prize; staff hand it over and the card restarts.
- Levels: visits climb a shop ladder with a perk at each level, and never move
  down.
- Prepaid: staff top up and charge a balance at the counter. The bonus comes
  from the shop settings. **Stored value needs a legal review before real use.**
- Membership: a set number of visits a month or week, sold at the counter, with
  unused visits carried over once on renewal.
- Visit pack: visits sold upfront with an end date.
- `/cards` shows a join QR for all eight. `/signup` starts any kind. The Shop
  page edits every kind's numbers.
- The demo shops cover every kind. `npm run check:card-kinds` runs every path.
- The plan is in [docs/phase-7-wallet-kinds.md](docs/phase-7-wallet-kinds.md).

## Phase 8.5 public pages, as built

- `/features`, `/terms`, `/privacy`, `/refunds` and `/support` are built, with
  the new footer on the home page and links from `/pricing`, `/design` and
  `/cards`.
- `/pricing` keeps the free plan and both prices, with an original FAQ.

## Phase 7 architecture, for reference

The older plan is in [docs/phase-7-architecture.md](docs/phase-7-architecture.md).
It describes the per-kind engine, the data model and the build order. The five
remaining kinds used it, with the changes written in the Phase 7 doc above.

## Phase 7.2 coupon, as built

- `shops.card_type`, `shops.card_config`, `cards.card_type` and
  `redemptions.detail` are in the schema. Old rows read as stamp cards.
- The coupon demo shop is Hearth Loaf at `/join/marlow-coupon`, with the
  offer "20% off your first loaf". Its seeded login is for local checks only.
- Join copies the shop kind onto the card. The joined page, member page and
  pass show the offer, "Ready" or "Used", and the end date. No stamp dots.
- The counter uses the shared member code and 20-second code. One atomic write
  marks the coupon used, logs the visit, records the redemption and rebuilds
  the pass once. A replay, a used card and an expired card are refused.
- The Shop page edits the offer, details, validity days and colours. Validity
  applies to new coupons; issued cards keep their date. Referrals, birthday,
  halfway and win-back are off for this kind.
- `POST /api/demo/join` takes a `shop` slug. `POST /api/demo/coupon-expire`
  moves a test coupon into the past.
- `npm run check:coupon` joins, reads the pass fields, uses the coupon once,
  refuses a replay and an expired coupon, checks the rating ask and checks the
  dashboard counts.
- A coupon shop asks for a private rating after its one use. A coupon card has
  no second visit, so the old two-visit rule never fired.

## Phase 7.1 shared card face, as built

- `src/lib/cards/engine.ts` defines `CardFace` and the builder registry.
  `src/lib/cards/stamps.ts` and `src/lib/cards/coupon.ts` fill it in.
- The counter, member page, join preview, joined page, pass JSON, strip image
  and Google Wallet fields read the face. Stamp copy does not change.
- `npm run check:cards` is the stamp golden test. It pins the full stamp pass
  fields and both faces in `scripts/fixtures/cards.golden.json`.
- The stamp visit and redeem steps stay in `counter.ts` for now; the face layer
  covers display and the coupon effect.

The stamp shop and every earlier check are unchanged.

## Phase 7.3 points, as built

- The demo shop is Casa Verde at `/join/marlow-points`. One visit adds 25
  points; a reward costs 60. Its seeded login is for local checks only.
- `shops.card_config` holds `{ pointsPerVisit, rewardPoints }`. Each card copies
  `points`, `pointsNeeded` and `pointsPerVisit` at join.
- The join, joined, member and pass views read the points face. The pass says
  POINTS instead of STAMPS, and the strip is a progress bar.
- One visit adds the shop's points in one atomic write and logs the visit. A
  reward subtracts 60 points and keeps the rest. A second redeem below 60 is
  refused.
- The Shop page edits points per visit and points for a reward. A save copies
  the new numbers to every points card and keeps each card's points.
- `npm run check:points` joins, checks the pass, makes three visits, redeems,
  checks the 15 points left and checks the dashboard counts.
- `POST /api/demo/cooldown` clears the three-hour visit window for a fast check.
  It also steps the code window back by one, so older codes stay refused.

Limits: birthday, halfway and referral gifts are off for a points card in this
slice. They need a unit-aware bonus helper. Prepaid is still out of Phase 7.

## Phase 8.1 signup, as built

- `/signup` makes a shop and an owner login in one transaction. The owner picks
  stamps, points, a coupon or any of the five wallet kinds.
- The join link comes from the shop name: `/join/{slug}`. A used name gets `-2`,
  `-3`, and so on.
- Stamps get 8 stamps, a welcome stamp and referrals. Points get 10 a visit and
  a reward at 60. A coupon gets one use and 30 days. The owner can change the
  reward, settings and colours on the Shop page later.
- The owner is signed in and lands on the new join page with a setup panel:
  "Your shop is live", a link to the counter and a link to the poster. The
  panel shows only with `?new=1`, and only when the session belongs to that shop.
- One login belongs to one shop. The kind cannot change after the first
  customer. `/cards` remains the demo chooser.
- `npm run check:signup` makes a test shop of each kind, then checks the join
  page, owner login, the `?new=1` setup panel (shown to the owner, hidden from
  visitors and other shops, both links work), the counter, the first card,
  `/cards` and the stamp demo.
- Not built yet: the India prices and the other card kinds.

## Phase 8.2.1 free allowance, as built

- `shop_billing` holds the plan, status, period end and a comped flag. A shop
  with no row is on the free plan.
- The allowance counts staff visits: one row in `stamps`. Joins, rewards and
  gift stamps do not use it.
- A free shop gets 100 visits. Visit 101 is refused before any card changes.
  The gate and the card write share one transaction with the shop row locked,
  so two tablets cannot share the last free visit.
- When the allowance is used, the counter refuses visits and rewards, and the
  join page shows a paused card instead of the form.
- The counter header shows `Free plan · 62 of 100 stamps`. A paused shop shows
  a banner on every counter page.
- Demo shops are comped (Unlimited, no provider) in the seed, so their visits
  never hit the pause.
- `npm run check:billing` makes a shop of each kind, walks 98 → 99 → 100 with
  real visits, checks the 101st is refused and not logged, checks the paused
  reward and join, and checks a comped demo shop still stamps.
- The plan page, the dev checkout and cancel are slice 8.2.2. The real
  payment provider and its signed webhook are 8.2.3.

## Phase 8.2.2 plan page, as built

- `/counter/plan` shows the free meter, the visits left and the two prices:
  $29 a month or $290 a year. A paused shop links here from the banner on
  every counter page, and the owner's `?new=1` panel links here too.
- The owner turns on Unlimited with one button. The dev provider sets a
  30-day or 365-day period end and takes no payment. Cancel sets
  `cancel_at_period_end` and keeps the plan to the end.
- A comped demo shop shows `Unlimited · demo shop` and no billing buttons. A
  staff login sees the page but not the buttons.
- `POST /api/demo/billing` gained `subscribe`, `cancel` and `expire`.
  `POST /api/billing/webhook` refuses every call with no valid signature (401)
  and changes nothing. The Dodo signature check and the plan write are 8.2.3.
- `npm run check:billing` now also subscribes, stamps again, joins again,
  cancels, expires, and checks that a repeat expiry and an unsigned webhook
  change nothing.
- Not built: the Dodo adapter and live keys.

## Phase 8.2.3 Dodo adapter, as built

- `src/lib/billing/dodo.ts` makes a Dodo customer, saves the id, and opens a
  hosted checkout for the monthly or yearly product. The portal call opens the
  customer's own billing page. A test key uses the test Dodo host.
- `/api/billing/webhook` checks the Standard Webhooks signature on the raw
  body, refuses a timestamp older than 5 minutes, stores the event in
  `billing_events`, and applies the plan in one transaction. A repeated
  `webhook-id` answers 200 and changes nothing.
- Ten subscription events are mapped: active, renewed, updated, cancelled,
  expired, past_due, on_hold, failed, paused and unpaused.
- The check signs its own events with a public test secret. That secret only
  works outside production; a production webhook with no secret gets 401.
- Not done: the test-mode run against Dodo and the live keys. They need the
  API key, the webhook secret, two product ids and a public HTTPS URL.

## Phase 8.4 free design service, as built

- `/design` is the done-for-you form: shop name, your name, email, shop kind,
  a logo, Instagram, up to 3 photos, reward and notes. No password.
- The browser makes a 660x660 PNG logo and up to three 1200x800 JPEG photos.
  The server checks the bytes and the size and stores the request in
  `design_requests`.
- The pictures are private. `/design/inbox?key=...` lists the requests; the key
  is `DESIGN_INBOX_KEY`, or `dev-inbox-key` outside production.
- The operator draws the card, replies from their own inbox, then marks the
  request done. The app sends no email itself.
- `/api/design` allows 20 requests per address in ten minutes.
- `npm run check:design-request` checks the form, the refusals, the private
  inbox, both pictures, the done state and the limit.
- A daily timer deletes design requests, and their pictures, 90 days after the
  last contact. The inbox also cleans on open.
- Not built: an automatic email and an alert for a new request. They are in
  [docs/phase-8.4-design-service.md](docs/phase-8.4-design-service.md).

## Phase 8.3 card design, as built

- `/counter/design` has a live card, three colours, six presets, a logo and one
  photo. The owner saves; the counter nav and the Shop page link to it.
- The browser crops both pictures. A logo is 660x660 PNG with a 15% margin; a
  photo is 750x246 PNG. The server checks the bytes and the size.
- The photo sits behind the stamps under a wash of the card colour. The logo
  goes on the Apple pass and the Google Wallet card.
- A save gives every card a new version, rebuilds the pass and pushes it. The
  pictures are public at `/api/shop-assets/{slug}/{kind}` and carry a version.
- `npm run check:design` makes a shop, saves colours, a photo and a logo, and
  checks the strip and the logo inside the pass. It also checks the refusals.
- The free done-for-you design service is 8.4.

## Phase 8.2.4 owner notices and prices, as built

- A quiet note appears on every counter page from 20 visits left, with the
  visits left and a link to the plan page.
- `/pricing` shows the free plan and Unlimited at $29 a month or $290 a year.
  It says what counts as a visit, what happens at 100 and how cancel works.
- The signup page says `First 100 visits free. No card needed.` and links to
  the prices. The home page and the plan page link there too.
- Dodo sends the receipt, so the app sends no receipt email.

## Phase 9.1 rate limits, as built

- `src/lib/rate-limit.ts` is a fixed-window counter in one process.
  `src/middleware.ts` applies it to POST only.
- Per address and path: `/api/demo/*` 120 a minute, signup 20 and join 60 in ten
  minutes, login 40, the design save 60 and the free design form 20 in ten
  minutes.
- An API call gets `429` with `Retry-After`. A form gets `?slow=1` and a plain
  note on the join, signup and login pages.
- The counter and the Dodo webhook are not limited. A busy counter must work,
  and Dodo must be able to retry a payment event.
- `npm run check:limits` checks the 429, the note, a second address and a page
  read that does not use a bucket.
- Not done: a shared store, limits on reads, backups, monitoring and the legal
  review. The plan is in [docs/phase-9-hardening.md](docs/phase-9-hardening.md).

## Phase 8.2 plan: plans and billing

All four slices are built. Live keys are pending. The full plan is in
[docs/phase-8.2-plans-and-billing.md](docs/phase-8.2-plans-and-billing.md).

- Free plan: the first 100 visits. One counter visit is one stamp on every card
  kind. Bonus stamps do not count.
- Unlimited: $29 a month or $290 a year. India: Starter ₹199 a month for 1,000
  stamps, Unlimited ₹999 a month. India is a later slice; price ids live in env.
- When the free visits are used, the counter refuses visits and rewards, and
  the join page refuses new cards. Only a signed payment webhook changes the
  plan; a return URL never does.
- Dodo Payments is the merchant of record and handles sales tax and VAT. A local
  dev provider lets `check:billing` run with no network.
- Demo shops are comped, so the older checks do not pause at 100 visits.
- Build order: allowance and pause, then the plan page and dev provider, then
  the Dodo adapter and live keys, then owner notices and `/pricing`. The code
  for all four slices is built; the live keys are not set yet.

## Kept. rework, as built

- The product and copy are original. The demo shops are Marlow Coffee, Hearth
  Loaf, Casa Verde and the wallet-kind shops. There is no copied footer, step
  list or FAQ.
- The brand is Kept. with the line "The card your regulars keep." The session
  cookie is `kept_session` and support mail is `SUPPORT_EMAIL`.
- Counter: camera scan from the member QR, a three-hour visit window, a
  ten-minute undo, reward creation on the Shop page and a staff redeem button.
- Plans: checkout, cancel and a failed-payment path are built. The 100-visit
  free limit shows a pause banner and refuses the next visit.
- Accounts: email verification, password reset and owner invites for staff and
  manager roles. A manager can edit shop settings; only the owner invites and
  changes billing.
- Cards: the member page has a stable QR, a delete button, and the card can
  carry a logo and one shop photo. `/counter/poster.pdf` downloads an A4 poster.
- Legal: original terms, privacy and refund pages. No unbuilt feature claims
  and no payment provider name in public copy.
- Limits: per-address signup and join limits plus a hidden bot field and a
  minimum fill time.
- Email: a Resend adapter with a database outbox fallback. SPF, DKIM and DMARC
  steps and a DNS checker are in [docs/email.md](docs/email.md).
- Operations: daily volume copy, Fly snapshots, an error webhook, an uptime
  probe and a runbook in [docs/operations.md](docs/operations.md).
- Tests: `check:counter` covers the window, undo and scan; `check:tenancy`
  proves two shops cannot see or change each other's cards; `check:flow` walks
  signup, verification, join, four visits, reward, dashboard and PDF.

## Rules we keep

- No app for the customer, and no account. One field to join.
- Each shop's customers stay separate.
- The browser never sees a card secret.
- A visit needs a fresh 20-second code, and one code works once.
