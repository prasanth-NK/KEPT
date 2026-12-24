# Phase 8.2 plan: plans, the free allowance and billing

- Status: slices 8.2.1 (the free allowance and the pause), 8.2.2 (the plan
  page and the dev provider), 8.2.3 (the Dodo adapter and the signed
  webhook) and 8.2.4 (the owner notices, `/pricing` and the signup copy) are
  built. Live Dodo keys are pending.
- Target: [ROADMAP.md](../ROADMAP.md) Phase 8, the row "Self-serve signup and the
  free stamp allowance" and "One plan at $29 a month".
- Builds on: Phase 8.1 signup (`/signup`, `src/lib/signup.ts`).

---

## 1. What we set out to build

| Item | The brief |
| --- | --- |
| Free plan | The first 100 stamps. No card, no time limit. Unlimited customers. Every feature. |
| Paid plan | Unlimited: $29 a month or $290 a year. Cancel any time. |
| India | Starter ₹199 a month or ₹1,999 a year for 1,000 stamps a month. Unlimited ₹999 a month or ₹9,999 a year. |
| Unit | One counter visit is one stamp, on every card kind, including points and coupon. |
| When the free stamps run out | Subscribe to keep stamping. The customers keep their cards and their progress. |
| When the plan is not active | The card pauses: customers cannot join or collect. The shop's data stays. |
| Payment | Dodo Payments is the merchant of record and handles sales tax and VAT. |
| Cancel | From Plan & billing. The plan stays active to the end of the paid month or year. |
| Price change | The shop gets an email at least 30 days before the new price applies. |

The home page still says "30 stamps free". The pricing page and the terms both
say 100, and the terms were updated on 11 December 2026. We use 100.

---

## 2. Decisions

1. **One visit is one stamp.** The allowance counts rows in `stamps`, the
   visit log. It does not count joins, cards, redemptions or bonus stamps
   (welcome, referral, birthday, halfway). This matches "each visit at the
   counter counts as one stamp" and keeps points and coupon shops on the same
   meter.
2. **The free allowance is 100 visits, for the life of the shop.** No monthly
   reset, no time limit. A Starter-style monthly plan is a later add-on; the
   helper takes a limit and a period so the pause rule does not move.
3. **One paid plan in this slice: Unlimited.** $29 a month or $290 a year.
   India prices are a second price, keyed by the shop's billing country. The
   code keeps price ids in env, so India needs no code change.
4. **Pause means three things.** The counter refuses a visit, the counter
   refuses a reward, and the join page refuses a new card. Everything else
   stays readable: sign in, the dashboard, the customer list, the pass and the
   member page. The owner always sees the real reason.
5. **Only a signed webhook changes the plan.** A return URL from checkout shows
   a "payment received, activating" note. It never sets the plan.
6. **Existing demo and seed shops are comped.** They are set to Unlimited with
   no provider. Without this, the stamp demo would pause at 100 visits and the
   older checks would fail. New shops from signup start on Free at 0 of 100.
7. **Dodo Payments, behind a small interface.** A local dev provider does the
   same job with no network, so the check can run again and again. This is the
   same shape as the wallet code, where Apple certificates are the block.
8. **The pause check is inside the write transaction.** Two counter tablets
   must not both pass the last free visit. The visit transaction locks the shop
   row, reads the count and inserts, in that order.

---

## 3. Data model

Add to `src/lib/db.ts`, with `if not exists`:

```sql
create table if not exists shop_billing (
  shop_id text primary key references shops(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'unlimited')),
  status text not null default 'none'
    check (status in ('none', 'active', 'past_due', 'cancelled', 'expired')),
  provider text not null default 'none',
  customer_id text,
  subscription_id text,
  price_id text,
  current_period_end_ms double precision,
  grace_until_ms double precision,
  cancel_at_period_end boolean not null default false,
  comped boolean not null default false,
  updated_ms double precision not null
);

create table if not exists billing_events (
  id text primary key,
  provider text not null,
  event_id text not null,
  kind text not null,
  shop_id text,
  payload jsonb not null,
  created_ms double precision not null,
  unique (provider, event_id)
);

create index if not exists billing_events_shop_idx on billing_events (shop_id, created_ms desc);
create unique index if not exists shop_billing_subscription_idx
  on shop_billing (subscription_id) where subscription_id is not null;
```

A shop with no `shop_billing` row is on Free with status `none`. The seed adds
a comped row for each demo shop.

`billing_events` keeps the raw payload. If a field is mapped wrong later, the
event can be replayed without asking Dodo for it again.

---

## 4. The allowance

New file `src/lib/billing/allowance.ts`:

```ts
export const FREE_VISITS = 100;

export type Allowance = {
  plan: "free" | "unlimited";
  status: "none" | "active" | "past_due" | "cancelled" | "expired";
  used: number;
  limit: number | null;      // null on Unlimited
  left: number | null;       // null on Unlimited
  paused: boolean;
  reason: "ok" | "allowance_used" | "plan_inactive";
  renewsMs: number | null;
  cancelAtPeriodEnd: boolean;
};

export async function allowanceFor(shopId: string, now = Date.now()): Promise<Allowance>;
```

Rules:

- `used` is `select count(*) from stamps where shop_id = $1`.
- `paused` is true when `reason` is not `ok`.
  - `allowance_used`: plan is Free and `used >= FREE_VISITS`.
  - `plan_inactive`: plan is Unlimited but the paid period ended, or the
    status is `expired`, and `now > grace_until_ms`.
- `past_due` keeps access until `grace_until_ms`: the period end plus 3 days.
  Dodo sends `past_due_ends_at`; store that when it is present.
- `cancel_at_period_end` does not pause anything before the period end.
- A comped shop is Unlimited, active, and never pauses.

Call sites, all before the write:

| Path | File | Effect when paused |
| --- | --- | --- |
| Staff visit | `src/lib/counter.ts`, `stampByCode` | 402 `{ error: "This shop's free stamps are used. Subscribe to keep stamping." }` |
| Reward | `src/lib/counter.ts`, `redeemReward` | 402, same reason, with the plan link |
| Customer join | `src/lib/join.ts`, `joinShop` | Refuse; the join page shows the paused state instead of the form |

Inside `stampByCode`, the existing transaction adds:

```sql
select id from shops where id = $1 for update;
select count(*)::int as used from stamps where shop_id = $1;
```

then the insert. The check and the insert commit together, so the 101st visit
cannot slip in from a second tablet.

The counter shows the meter under the header: `Free plan · 62 of 100 stamps`.
At 80 used it shows a quiet note. At 100 it shows the pause banner with a link
to Plan & billing, and the stamp button is disabled with the same reason.

---

## 5. Pages and copy

### `/counter/plan` — "Plan & billing"

- Free: `Free plan · 62 of 100 stamps used`, a progress bar, and
  `38 free visits left. Then subscribe to keep stamping.`
- At 0: `Your first 100 visits are free. No card needed.`
- At 100: `Your free stamps are used. Subscribe to keep stamping. Your
  customers keep their cards and everything they collected.`
- Buttons: `$29 a month` and `$290 a year · save 16%`.
- Unlimited: `Unlimited · renews 12 Jan 2027` and `Manage billing`.
- Cancelled, still in period: `Your plan runs to 12 Jan 2027. It will not
  renew.`
- Past due: `We could not take the last payment. Update your card by 15 Jan
  2027, or stamping pauses.`
- Comped shop: `Unlimited · demo shop`. No billing buttons.
- A `?checkout=done` note says `Payment received. This page updates when the
  payment service confirms it.` It does not change the plan.

Add `Plan` to `src/components/counter/CounterNav.tsx` and a `Plan & billing`
link to the owner banner on the join page. The owner banner's two buttons stay.

### Join page when paused

Replace the form with:

> **This card is paused.**
> {Shop} is not taking new cards right now. Ask the staff for news.

The live card, member page and pass stay readable. A card that is already full
keeps its reward until the shop subscribes.

### Signup

Change the line under "Make your shop" to `First 100 visits free. No card
needed.` The signup form itself does not change.

---

## 6. Billing provider

New folder `src/lib/billing/`:

```text
allowance.ts     the free meter and the pause rule
plans.ts         FREE_VISITS, PRICES, plan labels
provider.ts      the BillingProvider type and the picker
dodo.ts          the real provider: checkout, portal, signed webhook
dev.ts           the local provider used by the check
```

```ts
export type BillingProvider = {
  id: "dodo" | "dev";
  checkout(input: {
    shopId: string;
    email: string;
    period: "month" | "year";
    returnUrl: string;
  }): Promise<{ url: string }>;
  portal(input: { customerId: string; returnUrl: string }): Promise<{ url: string }>;
  verify(raw: string, headers: Headers): Promise<BillingEvent | null>;
};
```

The picker uses `dodo` when `BILLING_PROVIDER=dodo` or when the app runs in
production, and `dev` otherwise. A missing key fails closed at the checkout
call with a clear owner message; it does not fall back to the dev provider in
production.

### Dodo facts to build against

- Hosted checkout for a subscription product. Create the session on the server
  with the product id for the chosen period. Read the current API reference at
  build time; do not guess the endpoint.
- Webhook headers: `webhook-id`, `webhook-timestamp`, `webhook-signature`,
  following the Standard Webhooks spec.
- Manual check: sign `{webhook-id}.{webhook-timestamp}.{raw body}` with
  HMAC-SHA256. The secret may start with `whsec_`; remove it and base64-decode
  the rest. Base64-encode the result and compare. Refuse a timestamp older
  than 5 minutes.
- Events to handle: `subscription.active`, `subscription.renewed`,
  `subscription.updated`, `subscription.cancelled`, `subscription.expired`,
  `subscription.past_due`, `subscription.on_hold`, `subscription.failed`,
  `subscription.paused`, `subscription.unpaused`.
- Map only from `event.data`: subscription id, customer id, product or price
  id, status, period end, `cancel_at_next_billing_date`. Confirm each field
  against the payload reference first, and store the raw body.

Env names (values live in the host, never in the repo):

```text
BILLING_PROVIDER=dodo
DODO_PAYMENTS_API_KEY=
DODO_PAYMENTS_WEBHOOK_KEY=
DODO_PRODUCT_MONTHLY=
DODO_PRODUCT_YEARLY=
```

`DODO_PRODUCT_MONTHLY` and `DODO_PRODUCT_YEARLY` are the two prices. For the
UK launch they must be GBP 19.00 a month and GBP 190.00 a year, with
tax-exclusive pricing so VAT is added on top. A later
India slice adds `DODO_PRODUCT_MONTHLY_IN` and `DODO_PRODUCT_YEARLY_IN`, chosen
by the shop's billing country. No currency conversion is done in the app.

### Webhook route

`POST /api/billing/webhook`, `runtime = "nodejs"`, raw body.

1. Verify the signature. Refuse with 401 on a bad or old signature.
2. Read `webhook-id` as the event id. If `(provider, event_id)` is already in
   `billing_events`, return 200 and stop. This makes a retry harmless.
3. In one transaction: insert the event with its raw payload, find the shop by
   `subscription_id` or `customer_id`, apply the state, write `updated_ms`.
4. Return 200 for a known event, 200 for an unknown kind (so Dodo stops
   retrying), and 500 only when the database write fails.

State map:

| Event | Plan | Status | Other |
| --- | --- | --- | --- |
| `subscription.active` | unlimited | active | store ids, period end |
| `subscription.renewed` | unlimited | active | move the period end |
| `subscription.updated` | unchanged | unchanged | sync ids, period end, cancel flag |
| `subscription.cancelled` | unlimited | cancelled | keep access until period end |
| `subscription.expired` | free | expired | pause if the free stamps are used |
| `subscription.past_due` | unlimited | past_due | grace until `past_due_ends_at` |
| `subscription.on_hold` | unlimited | past_due | grace until period end plus 3 days |
| `subscription.failed` | free | none | no subscription was made |
| `subscription.paused` | unlimited | past_due | keep access for the grace window |
| `subscription.unpaused` | unlimited | active | clear the grace window |

---

## 7. The check

New `scripts/check-billing.mjs` and `npm run check:billing`. It adds one test
shop on each run, like `check:signup`, and leaves the demo shops alone.

Dev-only `POST /api/demo/billing`, refused when `NODE_ENV=production`:

```json
{ "shop": "slug", "action": "seed_visits", "count": 98 }
{ "shop": "slug", "action": "subscribe", "period": "month" }
{ "shop": "slug", "action": "cancel" }
{ "shop": "slug", "action": "expire" }
{ "shop": "slug", "action": "payment_failed" }
```

`seed_visits` inserts visit rows directly, so the check does not need 100
counter rounds. The boundary is still tested with real visits.

Checks, in order:

1. A new shop is Free, `0 of 100`, and the plan page offers both prices.
2. The join page works and a customer gets a card.
3. Seed 98 visits. The plan page says `98 of 100`.
4. A real visit works and shows `99 of 100`.
5. Clear the cooldown, a real visit works and shows `100 of 100`.
6. The next real visit is refused with the pause message, and the dashboard
   still counts 100 visits. No visit row was added.
7. A reward is refused on a full card.
8. The join page shows `This card is paused` and posts no card.
9. The counter and plan page show the subscribe link.
10. `subscribe` sets Unlimited, active, with a period end. The plan page says
    `Unlimited`. A real visit works again. The join page works again.
11. `cancel` keeps Unlimited and says it runs to the period end.
12. `expire` returns the shop to Free and pauses it again at 100 used.
13. A repeated `expire` changes nothing; the dashboard count stays 101.
14. `POST /api/billing/webhook` with no signature gets 401 and changes nothing.
15. A comped demo shop (`/join/marlow-coffee`) still accepts a visit.
16. `/cards` and `/signup` still answer.

The webhook is tested directly by the dev provider, and the real signature path
is tested with a known secret and a fixed body, not with a live Dodo account.

Built: the check also signs a `subscription.active`, a `cancelled` and an
`expired` with the test secret. It resends an old event id to prove the skip,
and sends a bad signature and an old timestamp to prove the 401.

---

## 8. Build order

Each slice ends with `npm run check:signup`, `npm run check:billing`,
`npm run check` and a browser look at the plan page.

### 8.2.1 Allowance and pause — built

- Schema, `allowance.ts`, `plans.ts`.
- Comped rows for the seed shops.
- Pause checks in `stampByCode`, `redeemReward` and `joinShop`.
- Meter in the counter header, pause banner, paused join page.
- `check:billing` cases 1 to 9 and 15 to 16.
- No way to pay yet, so a paused test shop stays paused. That is expected.

Built: `src/lib/billing/allowance.ts` holds the meter and the gate. The three
visit paths in `src/lib/counter.ts` run the gate and the visit write in one
transaction with the shop row locked; `joinShop` and `redeemReward` gate first.
The counter header shows the meter, a paused shop shows a banner, and the join
page shows a paused card. The seed comps the demo shops. The plan page and the
check cases that need it are in 8.2.2. One change from the first draft: a
coupon use also counts as a visit, so a coupon shop uses the same meter.

### 8.2.2 Plan page and the dev provider — built

- `/counter/plan`, the nav link and the owner banner link.
- `provider.ts`, `dev.ts`, the plan actions.
- `POST /api/demo/billing`.
- `check:billing` cases 10 to 14.

Built: `/counter/plan` shows the free meter and the two prices. The owner starts
a checkout with one button, cancels to the period end, and sees the renewal date
or the "will not renew" line. A comped shop shows `Unlimited · demo shop` with
no buttons. The dev provider sets the plan with no network; the Dodo branch
fails closed until 8.2.3. `POST /api/billing/webhook` exists but only refuses an
unsigned call (401) and changes nothing. Two changes from the draft: the
`?checkout=done` note waits for the Dodo return URL, because a dev checkout is
instant and the note would be false; and a staff login may read the page, while
the buttons stay owner-only.

### 8.2.3 Dodo adapter and live keys — built, keys pending

- `dodo.ts`, checkout and portal calls.
- `/api/billing/webhook` with signature checks and idempotency.
- Test-mode run with Dodo test keys and a tunnel to the dev server.
- Then the live keys, one real subscription, one cancel, one expiry.
- This is the first slice that needs a third-party account and a public URL.

Built: the adapter makes a Dodo customer, saves its id, then creates a hosted
checkout for the monthly or yearly product. The portal call opens the
customer's own billing page. The webhook checks the Standard Webhooks
signature on the raw body, refuses a timestamp older than 5 minutes, stores
the payload in `billing_events`, and applies the state in one transaction. A
repeated `webhook-id` answers 200 and changes nothing. Ten subscription
events are mapped: active, renewed, updated, cancelled, expired, past_due,
on_hold, failed, paused and unpaused.

The check signs its own events with a public test secret. That secret only
works when the app is not in production; a production webhook with no secret
is refused. Two changes from the draft: the checkout creates the customer
before the checkout, so the shop is found by `customer_id` even if Dodo does
not copy the session metadata; and the webhook verifier is not part of the
provider picker, so a signed event still works while the dev provider runs
the counter.

Not done: the test-mode run against Dodo and the live keys. They need
`DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_WEBHOOK_KEY`, `DODO_PRODUCT_MONTHLY`
and `DODO_PRODUCT_YEARLY`, plus a public HTTPS URL. A price click with a
missing key fails closed with a clear note.

### 8.2.4 Owner notices and pricing — built

- The 80-visit note and the pause banner copy.
- `/pricing` page with Free and Unlimited, matching the reference.
- Signup copy: `First 100 visits free.`
- Optional: a receipt email is sent by Dodo, so the app sends none.

Built: a quiet note appears on every counter page from 20 visits left, with the
visits left and a link to the plan page. `/pricing` shows the free plan and
Unlimited at $29 a month or $290 a year, says what counts as a visit, what
happens at 100 and how cancel works. The signup line reads `First 100 visits
free. No card needed.` The home page, the signup footer and the plan page link
to the prices. `check:billing` checks the note at 98 used, the pricing page and
the signup copy.

---

## 9. Risks

| Risk | Mitigation |
| --- | --- |
| The demo shops pause at 100 visits and older checks fail | Comped billing rows in the seed, and a billing check case that stamps a demo shop |
| Two tablets use the last free visit | Lock the shop row and count inside the visit transaction |
| A webhook retry applies a cancel twice | Unique `(provider, event_id)`, insert first, 200 on a duplicate |
| A return URL fakes a payment | Plan changes only from a signed webhook |
| The signature check is wrong and lets a forged event in | Test with a fixed body and secret; refuse an old timestamp; fail closed when the secret is missing |
| Bonus stamps use up the allowance | Count `stamps` rows only; gifts write their own rows or none |
| Points and coupon visits are counted differently | One meter for every kind; the check runs a coupon shop too |
| A lapsed shop cannot redeem a reward it already owes | Refuse the redeem, keep the card and its progress; it works after the shop subscribes |
| A price change surprises a shop | 30 days' notice by email before the new price; out of this slice's code but on the list |

---

## 10. Out of scope

- The India Starter plan, per-location charges and monthly resets.
- Proration, upgrades between plans, trials, discount codes and gift cards.
- Prepaid balances and top-ups. Prepaid still holds customer money and needs
  legal review.
- Sales tax, VAT and invoices. Dodo is the merchant of record.
- Dunning email sequences. The plan page shows the reason.
- Multiple paid plans, annual-to-monthly switches and refunds.
- A signup rate limit. It stays on the Phase 9 list.

---

## 11. Acceptance

- A new shop is Free, with 100 visits, and the plan page shows the count.
- The 101st visit is refused with a clear message, and no visit is logged.
- A paused shop cannot take a new customer, but keeps all its data.
- A signed `subscription.active` makes the shop Unlimited and stamping works
  again.
- A cancel keeps access to the period end; an expiry pauses the shop again.
- A duplicate webhook changes nothing.
- A demo shop and every earlier check still pass.
- `npm run check:billing` passes twice in a row on a fresh dev server.
