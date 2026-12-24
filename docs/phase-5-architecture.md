# Phase 5 architecture plan

Growth loops: private rating → Google review, bring a friend, dated offer.

- Status: built in Phase 5.
- Method: gstack `/plan-eng-review` v1.110.3.0 (architecture, code quality, tests,
  performance). Run by hand in Freebuff, because this host is not Claude Code.
- Target: [ROADMAP.md](../ROADMAP.md) Phase 5.
- Date: 12 December 2026.

The goal is three growth loops that reuse the Phase 1–4 engine. No new app, no
new service, no new dependency, and no queue.

---

## 1. Scope

### In scope

1. **Private rating, then a Google review.** After N visits, the card gets a
   one-tap rating page. Every rating stays private and lands on a staff page,
   and every rating, whatever the score, then sees the same Google review link.
2. **Bring a friend.** Every card gets a share link. A friend who joins through
   it and then gets a first stamp at the counter gives one bonus stamp to both.
3. **Dated offer.** Staff create an offer with an end date. It goes out as a
   campaign message and shows on the member page. Staff mark it used at the
   counter.

### Out of scope

- Google Business Profile API. The shop pastes its review URL. No OAuth, no
  review fetching, no review replies.
- Public reviews or a review widget. All ratings are private.
- Referral cash, leaderboards, multi-level referrals, or a referral dashboard.
  Phase 6 can count referrals from the table.
- More than one active offer per shop. No offer on the pass back field.
- Fraud service, phone verification, join rate limit. These are accepted risks
  for Phase 5 and belong to Phase 9.
- Email or SMS. All messages stay inside the Wallet pass and member page.

### Decisions taken

| ID | Decision | Why |
| --- | --- | --- |
| D1 | Three vertical modules, not a generic growth rules engine. | Only three known flows. A rule engine hides less and is harder to debug. |
| D2 | A review ask is transactional: it skips the weekly marketing cap and quiet hours, and runs at most once per 90 days. | The member is in the shop at that moment. A marketing cap must not block it. `cards.visits` counts the welcome stamp, so the default 5 asks on the fifth stamp. |
| D3 | A referral pays on the friend's first staff-stamped visit, never at join. | A join alone is cheap to fake. A staff stamp proves a real visit. |
| D4 | One active offer per shop. It is delivered by the existing campaign path, not by a global pass rebuild. | No expiry writes, no pass rebuild loop, and quiet hours and the cap still apply. |
| D5 | Staff mark an offer used by member code on `/counter/offers`. | The counter already works by member code. No new scanner. |
| D6 | Each review invite has its own 32-byte, single-use, 30-day token. The referral code is public but pays only after a stamp. | A shared card token across features leaks authority. A public code cannot pay by itself. |
| D7 | No new runtime dependency. | PGlite, the existing signer and the one-minute runner cover this phase. |

---

## 2. System context

```text
                  ┌──────────────────────────────┐
  customer phone  │ Wallet pass / member page    │
                  │ /card/{serial}/{token}       │
                  └──────────────┬───────────────┘
                                 │
  staff tablet    ┌──────────────▼───────────────┐
                  │ Next.js App Router           │
                  │ pages + Server Actions       │
                  │ JSON: /api/counter, /api/join│
                  └──────────────┬───────────────┘
                                 │
                  ┌──────────────▼───────────────┐
                  │ src/lib domain modules       │
                  │ cards, shops, messages,      │
                  │ reviews, referrals, offers   │
                  └──────────────┬───────────────┘
                                 │
                  ┌──────────────▼───────────────┐
                  │ PGlite (Postgres)            │
                  │ one process, one writer      │
                  └──────────────┬───────────────┘
                                 │
              render + sign pass │ push (APNs) │ one-minute runner
```

Phase 5 adds three feature modules under `src/lib/`, plus two small helpers
(tokens and the after-visit hook). It does not add a service, a worker, or a
second database. It adds no new architectural pattern, so no external research
was needed for this plan.

Later phases use the same boundaries:

- Phase 6 dashboard reads `stamps`, `rewards`, `referrals`, `reviews` and
  `campaigns`. It does not write new state.
- Phase 7 card types extend `CardState` and the renderer. They do not change
  the growth modules.
- Phase 8 signup adds shops and plans. It does not change the per-shop tables.

---

## 3. What already exists

| Need | Existing piece | Reuse |
| --- | --- | --- |
| Gift stamp, no visit count | `addBonusStamp`, `src/lib/repo.ts:139` | Extend to add N stamps in one update. |
| Send a card message and push | `deliverMessage`, `src/lib/messages/deliver.ts:43`; `deliverBonus`, same file `:64` | Refactor into one sender with a cap option. |
| Sign and cache the pass | `renderPass`, `src/lib/pass/service.ts:38` | Unchanged. |
| Stamp flow and reward flow | `stampByCode`, `src/lib/counter.ts:44`; `redeemReward`, `:138` | Add one post-visit hook. |
| Join by poster | `createJoinCard`, `src/lib/join.ts:25`; action in `src/app/join/actions.ts` | Add `ref` and a shared `joinShop`. |
| Member page with token | `src/app/card/[serial]/[token]/page.tsx:21` checks `code_token` | Add share and offer blocks. |
| Campaign audience and quiet hours | `createCampaign`, `src/lib/messages/campaigns.ts:64`; `nextAllowedTime`, `src/lib/messages/quiet.ts` | Offer announcement. |
| Shop settings | `Shop`, `updateShop` at `src/lib/shops.ts:158` | Add three growth settings. |
| Staff auth and scoping | `requireStaff`, `src/lib/auth.ts` | Unchanged. |
| Shop-local dates | `shopDate`, `zonedTimeToUtc` in `src/lib/messages/quiet.ts` | Offer end date. |
| Activity log | `logEvent`, `src/lib/repo.ts` | Growth events. |
| Customer list | `listCustomers`, `src/lib/shops.ts:329` | Show referral counts. |

Findings from this inventory:

- **F1. Two send paths.** `deliverMessage` and `deliverBonus` repeat the cap
  check, card update, render, push and send record. Phase 5 adds two more
  kinds. Fix: one `sendCardUpdate` function with `bonus?: number` and
  `cap: "marketing" | "none"`. The two public functions become thin wrappers.
- **F2. Shop settings live in four places.** Type, SQL, action, form. Adding
  three fields touches all four. Fix: one `ShopSettingsInput` type and one
  patch object, then the existing column list. Do not spread validation between
  the form and the action; the action is the only validator.
- **F3. The counter file is growing.** It is 188 lines and now has a halfway
  hook. Fix: one `afterVisit` call that owns referral settlement and the review
  ask. The counter stays a counter.

---

## 4. Architecture

### Shape A (chosen): three vertical modules

```text
src/lib/growth/tokens.ts     newToken(), sameToken()            (12 lines)
src/lib/messages/deliver.ts  sendCardUpdate()                   (refactor)
src/lib/reviews.ts           maybeAskForReview(), getInvite(),
                             submitReview(), googleClick(),
                             listReviews(), latestOpenInvite()
src/lib/referrals.ts         referralCodeFor(), referralSummary(),
                             addPendingReferral(), settleFor()
src/lib/offers.ts            activeOffer(), createOffer(),
                             offerForCard(), markOfferUsed(),
                             endOffer(), listOffers()
src/lib/growth/after-visit.ts  afterVisit()                     (orchestrator)
```

Pages own layout only. Server Actions in feature folders own form parsing:

```text
src/app/rate/[id]/[token]/page.tsx          public rating page
src/app/rate/[id]/[token]/actions.ts        rateAction, googleAction
src/app/counter/reviews/page.tsx            staff review list
src/app/counter/offers/page.tsx             staff offers + mark used
src/app/counter/offers/actions.ts           create/end/mark actions
```

Each module hides SQL, policy and idempotency behind 2 to 6 functions. Pages
never see `CardRow` or SQL rows; each module returns a view type.

### Shape B (rejected): one growth rules engine

```ts
type Trigger = "visit" | "join" | "date";
type Action = "ask_review" | "grant_stamp" | "send_offer";
createRule({ trigger, threshold, action, amount }): Rule; // not implemented
runRules(event: GrowthEvent): Promise<void>;               // not implemented
```

Why it loses:

- It is a shallow module: a small idea behind a large generic surface.
- Three known flows do not need a rule interpreter.
- Debugging "why did this member get a stamp" spans rules, events and grants.
- The rule types become a hand-synced list beside the actual code.

### Interface depth

| Module | Public surface | Hides |
| --- | --- | --- |
| `reviews` | 6 functions | Cooldown, invite token, single use, Google URL policy |
| `referrals` | 4 functions | Code generation, pending claim, both-card payout, busy cards |
| `offers` | 6 functions | One-active rule, shop-local end date, used claim |
| `sendCardUpdate` | 1 function | Cap, render, push, `message_sends` record |
| `afterVisit` | 1 function | Order of settlement and review ask, error isolation |

### Red-flag screen

| Flag | Check | Fix in this plan |
| --- | --- | --- |
| Shallow module | Each new module has a wide API over little logic | At most 6 functions; no options that expose stages. |
| Information leakage | A card row, token or SQL detail crosses the page boundary | View types only. Tokens stay in their table and the URL. |
| Temporal decomposition | `createInvite` then `sendInvite` split | `maybeAskForReview` does both, or neither. |
| Pass-through | A wrapper with the same arguments | No `getReview` wrapper; one query per page need. |
| Split ownership | Used state copied into card content | Used state lives only in `offer_claims`, `referrals`, `review_invites`. |
| Two ways to do a task | A second message sender | One `sendCardUpdate`; all callers use it. |
| Importable internals | Pages import `db` | Pages import modules only. Enforced by review, not by lint. |
| Hand-synced list | Offer status stored and derived | Status is derived from `ends_ms` and `used_ms`. |

---

## 5. Data model

Add to `src/lib/db.ts` with `if not exists`, like the Phase 4 tables.

```sql
alter table shops add column if not exists google_review_url text;
alter table shops add column if not exists review_after_visits integer not null default 5;
alter table shops add column if not exists referral_stamps integer not null default 1;
alter table cards add column if not exists referral_code text;

create unique index if not exists cards_shop_referral_idx
  on cards (shop_id, referral_code) where referral_code is not null;

create table if not exists review_invites (
  id text primary key,
  shop_id text not null references shops(id) on delete cascade,
  card_serial text not null references cards(serial) on delete cascade,
  token text not null unique,
  visits integer not null,
  created_ms double precision not null,
  expires_ms double precision not null,
  used_ms double precision
);
create index if not exists review_invites_card_idx on review_invites (card_serial, created_ms desc);
create index if not exists review_invites_shop_idx on review_invites (shop_id, created_ms desc);

create table if not exists reviews (
  id text primary key,
  shop_id text not null references shops(id) on delete cascade,
  card_serial text not null references cards(serial) on delete cascade,
  invite_id text not null unique references review_invites(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text,
  google_clicked_ms double precision,
  created_ms double precision not null
);
create index if not exists reviews_shop_idx on reviews (shop_id, created_ms desc);

create table if not exists referrals (
  id text primary key,
  shop_id text not null references shops(id) on delete cascade,
  referrer_serial text not null references cards(serial) on delete cascade,
  referred_serial text not null unique references cards(serial) on delete cascade,
  code text not null,
  status text not null default 'pending' check (status in ('pending', 'rewarded', 'void')),
  created_ms double precision not null,
  settled_ms double precision
);
create index if not exists referrals_shop_idx on referrals (shop_id, created_ms desc);
create index if not exists referrals_referrer_idx on referrals (referrer_serial, created_ms desc);

create table if not exists offers (
  id text primary key,
  shop_id text not null references shops(id) on delete cascade,
  title text not null,
  details text not null,
  starts_ms double precision not null,
  ends_ms double precision not null,
  created_ms double precision not null,
  created_by text,
  check (ends_ms > starts_ms)
);
create index if not exists offers_shop_idx on offers (shop_id, ends_ms desc);

create table if not exists offer_claims (
  id text primary key,
  offer_id text not null references offers(id) on delete cascade,
  card_serial text not null references cards(serial) on delete cascade,
  used_ms double precision not null,
  used_by text,
  unique (offer_id, card_serial)
);
create index if not exists offer_claims_card_idx on offer_claims (card_serial, used_ms desc);
```

### Invariants

- One review per invite (`reviews.invite_id unique`). Submitting twice fails.
- One review ask per card per 90 days. Checked with `review_invites` and
  `reviews`, no extra state column.
- One referral payout per new card (`referred_serial unique`). The claim is the
  status update, not a separate lock.
- One used claim per offer and card (`unique (offer_id, card_serial)`).
- Offer active = `starts_ms <= now < ends_ms`. Used = a claim row exists.
- No column for "offer status". A stored status would drift from the dates.
- Referral codes use the existing 6-character alphabet (no O/0, no I/1),
  unique per shop. Backfill existing cards once in `ensureSeed`.

### Data ownership

| State | Owner |
| --- | --- |
| Invite used, rating, comment | `review_invites`, `reviews` |
| Referral pending or paid | `referrals.status` |
| Offer window | `offers.starts_ms` / `ends_ms` |
| Offer used | `offer_claims` |
| Referral code | `cards.referral_code` |

Nothing is copied into `cards.content` except the message text that the existing
sender already writes.

---

## 6. Flows

### 6.1 Review ask

```text
counter stamp
  → cards.visits + 1
  → afterVisit(card, shop, baseUrl)
      → settleReferralsFor(serial)        (Section 6.2)
      → maybeAskForReview
          if shop.google_review_url is empty          → stop
          if card.visits < shop.review_after_visits   → stop
          if a review or invite exists in 90 days     → stop
          insert review_invites(token, 30 days)
          set card message + record message_sends
          (no render, no push for this card)
      → re-read and return the final card
  → counter renders and pushes the returned card once
```

The review ask writes the card message before the counter builds the pass, so
the member sees the new message in the same update. The counter owns the one
pass build for the member. A settled referral pushes the referrer's card from
`afterVisit`, because the referrer is not at the counter.

The invite is created before the send. If the send fails, the member page still
shows "Rate your visit" for the open invite, so the ask is not lost.

Rating page:

```text
GET  /rate/{id}/{token}
  → load invite by id, compare token, check used_ms and expires_ms
  → 5 stars + optional comment (500 chars)

POST rateAction
  → validate rating 1..5, clean comment
  → one transaction:
      update review_invites set used_ms = now
        where id = ? and used_ms is null returning id
      if no row: "You already rated this visit"
      insert reviews(...)
  → show the same "Open Google" button for every rating, if the shop has a link

POST googleAction
  → require a used invite with a saved rating + shop URL
  → set google_clicked_ms (first click only)
  → redirect to shop.google_review_url
```

No push is needed for the rating itself. The staff page reads `reviews`.

### 6.2 Referral

```text
member page /card/{serial}/{token}
  → share URL /join/{slug}?ref={referral_code}
  → QR or copy button

friend opens join page
  → joinShop(shop, name, birthday?, ref)
      → find referrer by (shop_id, referral_code)
      → create card (new referral_code for the friend)
      → insert referrals(status 'pending', referrer, referred)
  → friend gets a card, no stamp from the referral yet

friend's first counter stamp
  → afterVisit
      → settleFor(friend serial)
          claim: update referrals set status='rewarded', settled_ms=now
                 where referred_serial = ? and status='pending' returning *
          if both cards have room, in one transaction:
              addBonusStamps(referrer, shop.referral_stamps)
              addBonusStamps(referred, shop.referral_stamps)
              render + push the referrer after commit
              (the friend's card is pushed once by the counter)
          else:
              leave pending
      → review ask
```

`settleFor` is also called after `redeemReward` for either card. That retries a
pending referral when a full card makes room again.

### 6.3 Dated offer

```text
/counter/offers create
  → validate title, details, end date (shop timezone, 23:59)
  → reject if an active offer exists
  → insert offers(starts_ms = now)
  → optional "tell everyone": createCampaign(audience everyone, send now)
      → quiet hours and weekly cap apply as usual

member page
  → activeOffer(shop) + claim for this card
  → show title, details, "Until 20 Dec", "Show this to staff"
  → if used: "Used on 18 Dec"

/counter/offers mark used
  → member code → card in this shop
  → active offer, no claim
  → insert offer_claims on conflict do nothing returning id
  → no row: "Already used"
  → row: log, show "Marked used for Ana R."
```

Offers do not change the pass. The campaign message is the pass update. The
member page is the coupon surface. This keeps offer expiry out of the pass
renderer and avoids a rebuild of every card.

---

## 7. Code quality review

Reuse over new code:

- Extend `addBonusStamp` into `addBonusStamps(serial, count, note, now)` with
  one `least(stamps + N, needed)` update and one push. `addBonusStamp` becomes
  `addBonusStamps(..., 1, ...)`.
- `sendCardUpdate` replaces the duplicated body in `deliverMessage` and
  `deliverBonus`. Keep both public names as wrappers only if callers read
  better; otherwise migrate callers and delete the wrappers.
- `afterVisit` is the only place that knows the post-stamp order. The counter
  calls it once and uses the returned card for the response. `afterVisit` does
  not build the current card's pass; it returns the final row so the counter
  builds once and the stamp count and pass never disagree.
- Reviews are the one exception to `sendCardUpdate`: they run inside the
  counter request and must share the counter's single pass build. They use the
  same low-level `setCardMessage` and send record, then the counter pushes once.
  That is one policy with a different transaction shape, not a second sender.
- Review submit and referral payout each run in one PGlite transaction. A used
  invite never exists without its review, and a paid referral never exists
  without both bonus stamps.
- Feature Server Actions live beside their pages. Do not add four more actions
  to `src/app/counter/actions.ts`.

Error handling:

- `afterVisit` catches every growth error and logs an event. A stamp must never
  fail because a review ask failed.
- Review submit uses a conditional `update ... returning` before the insert.
  Two taps cannot create two reviews.
- Referral settle uses the conditional status update. Two stamps cannot pay
  twice.
- Offer use uses `on conflict do nothing returning`. Two staff taps cannot use
  it twice.
- Every public page returns 404 for a bad, used or expired token, except the
  used case on the rating page, which shows "You already rated this visit".

Types:

- `ReviewInviteView`, `ReviewRow`, `ReferralSummary`, `OfferView` are view
  types in their modules.
- `ShopSettingsInput` is one type for the new shop fields, used by the action
  and the form.

Known trade-offs:

- `cards.referral_code` is a new nullable column. It is filled when a card is
  created and backfilled once for old cards. A nullable code is fine: the share
  block creates it on first view.
- `reviews.comment` is free text and may contain personal data. It is private,
  length-capped, React-escaped, and never written to `events`.
- A full referrer card wastes the bonus if we pay immediately. We do not pay;
  the referral stays pending until both cards have room. The cost is a pending
  row that may wait for a redeem.

---

## 8. Test review

Current checks: `npm run check` (typecheck + build), `check:counter`,
`verify:pass`, manual browser checks. There is no unit test runner, and Phase 5
does not add one.

New script: `scripts/check-growth.mjs`, run by `npm run check:growth` against a
dev server. It uses the existing staff login and three dev-only routes:

- `POST /api/demo/join` calls the same `joinShop` as the join page, so a test
  can create a referred card over HTTP.
- `GET /api/demo/growth` returns invites, reviews, referrals and offers. Dev
  only, like `/api/demo/campaigns`.
- `POST /api/counter/offers` calls the same offer functions as the page. Staff
  session required, like `/api/counter/stamp`.

Test matrix:

| # | Case | Expected |
| --- | --- | --- |
| 1 | Demo card resets to 3, staff stamps once (halfway gift to 5) | Review invite created, pass message contains `/rate/` |
| 2 | Open the rating page with the invite token, submit 5 | Review row, invite used, Google button shown |
| 3 | Submit the same invite again | Refused, one review row |
| 4 | Open with a wrong token or after 30 days | 404 |
| 5 | Join a friend with the demo referral code | Card created, referral `pending`, no bonus yet |
| 6 | Friend gets a first stamp | Both cards +1, referral `rewarded`, one payout |
| 7 | Friend gets a second stamp | No second payout |
| 8 | Referrer card is full | Referral stays `pending`; pays after the referrer redeems and stamps |
| 9 | Join with an unknown code | Card created, no referral row, page still works |
| 10 | Create an offer ending tomorrow | Active offer on the staff page and member page |
| 11 | Create a second offer while one is active | Refused with "End the current offer first" |
| 12 | Mark used with the demo member code | One claim row; second try says "Already used" |
| 13 | Mark used after the end date | Refused |
| 14 | Create an offer with an end date in the past | Refused at validation |
| 15 | Offer announcement during quiet hours | Campaign is queued, not sent |
| 16 | New settings save | Shop form round-trips Google URL, visit threshold, referral stamps |

Critical paths:

- Stamp → review invite → 5 stars → Google click.
  Value: protects the review loop; fails when the invite is not created at the
  threshold; why new: first growth write on the stamp path; seam: none.
- Share link → join → first stamp → both cards +1.
  Value: protects the referral payout; fails when it pays twice or at join;
  why new: first cross-card write; seam: `/api/demo/join`.
- Create offer → campaign → mark used.
  Value: protects a dated coupon; fails when it is used twice or after expiry;
  why new: first staff redemption of an offer; seam: `/api/counter/offers`.

Tests to retire: none. `check-counter` stays and must still pass because the
halfway gift and cooldown are unchanged.

Manual browser checks after the build:

1. `/counter/offers`: create an offer, see it on `/card/{demo}`.
2. `/counter/offers`: mark it used with `K4M8TA`, try again.
3. `/counter/reviews`: see the rating and comment.
4. `/rate/...`: 5 stars shows Google; 2 stars shows the private thank-you.
5. `/card/{demo}`: the share link opens the join page and the friend joins.

Pending tests: none. The join rate limit is a Phase 9 test.

---

## 9. Performance review

| Path | Added work | Budget |
| --- | --- | --- |
| Counter stamp | One select for referral rows, one select for the review cooldown, at most one insert; one referrer push if a referral settles | +2 queries, under 15 ms on PGlite; one member pass build |
| Rating submit | One conditional update + one insert | under 20 ms |
| Rating page | One invite read | under 10 ms |
| Referral settle | One claim update + two card updates + two pushes | under 50 ms plus push time |
| Offer create | One active-offer read + one insert + optional campaign | campaign cost is the Phase 4 cost |
| Offer mark used | One card read + one insert | under 15 ms |

No global pass rebuild in Phase 5. Review and referral updates rebuild one pass
each. The offer campaign rebuilds each recipient's pass once through the
existing send path.

Indexes cover every new lookup: invite by card and date, review by shop and
date, referral by shop and referrer, offer by shop and end date, claim by
offer+card, referral code by shop.

Scale target: a shop with 5,000 cards. The stamp path stays O(1). The staff
review list is limited to 50. The offers list is limited to 20.

---

## 10. Security and privacy

- Review URL: `/rate/{inviteId}/{token}`. The token is 32 random bytes, stored
  raw like the existing `code_token`, valid 30 days, single use. A wrong token
  is a 404, not a hint.
- The rating page shows the shop name and a first name only.
- Comments are private. Max 500 characters, control characters stripped, no
  HTML, never in `events`, never sent to a third party.
- Google URL: must start with `https://`. The server never fetches it, so there
  is no SSRF path. The shop owns the destination.
- Referral code: public, 6 characters, unique per shop. It cannot pay without a
  staff-stamped visit. A person can still make a second card and refer
  themselves; staff must stamp it. Accepted for Phase 5, noted for Phase 9.
- Offer used: staff only, scoped by `shop_id`, conditional update. No public
  token URL and no way for a member to mark it used.
- All staff pages call `requireStaff`. All shop queries include `shop_id`.
- No secret is logged, and no card secret is sent to the browser.

---

## 11. Failure modes

| Path | Realistic failure | Handling | User sees | Test |
| --- | --- | --- | --- | --- |
| Review ask | Message write fails after the invite insert | Catch, log `growth`, leave invite open; member page still shows the prompt | No error at the counter | 1, 2 |
| Review submit | Double tap | Conditional invite update; second tap gets "already rated" | Clear message | 3 |
| Review link | Token leaked and used by another person | Single use, 30-day expiry, no card data beyond first name | 404 after use | 4 |
| Referral join | Referral insert fails after the card insert | Card still works; log and continue. No payout without a row | Card is created | 9 |
| Referral settle | Two stamps at once | One conditional claim; only one payout | Both cards get one stamp | 6, 7 |
| Referral settle | Referrer card is full | Leave pending, retry on the next stamp or redeem | No message; shop log shows pending | 8 |
| Offer active | Two staff create at the same time | Second create sees the active offer and is refused | Clear message | 11 |
| Offer used | Two taps | `on conflict do nothing returning` | "Already used" | 12 |
| Offer used | After the end date | Reject before the insert | "This offer has ended" | 13 |
| Offer message | Quiet hours or cap | Existing campaign path queues or skips | Staff see "Queued" or "skipped" | 15 |
| Google URL | Empty or not https | No ask; form rejects a non-https URL | Clear setting error | 16 |

No failure mode is both silent and untested after these cases. The pending
referral row is visible in the shop log and retries automatically.

---

## 12. Implementation tasks

Shared, sequential first:

1. **Schema and settings.** Add the six tables, three shop columns, one card
   column and indexes. Extend `Shop`, `updateShop`, `saveShopAction`,
   `ShopForm` (Growth block), and backfill `referral_code` in `ensureSeed`.
   Accept: `npm run check` passes; a saved Google URL appears after a reload.
2. **One sender and one bonus writer.** Add `sendCardUpdate` with a cap option
   and `addBonusStamps`. Migrate the four Phase 4 callers. Accept:
   `check:counter` and the Phase 4 messages still pass.
3. **Post-visit hook skeleton.** Add `afterVisit` with referral settlement and
   review ask stubs. Call it from stamp and redeem. Accept: stamp and redeem
   still pass with the stubs returning no work, and a stamp renders one pass.

Then three lanes:

4. **Reviews core.** `src/lib/reviews.ts`: cooldown, invite insert, invite
   read, submit in one transaction, Google click, staff list. Accept: test
   cases 1–4.
5. **Reviews UI.** `/rate/{id}/{token}` with stars and comment; thank-you and
   Google button; `/counter/reviews`; nav; member page prompt; Shop field.
   Accept: cases 2–4 and a browser pass.
6. **Referrals core.** Code generation, join `ref`, pending row, claim and
   both payouts in one transaction, retry on redeem. `joinShop` shared by page
   and dev route. Accept: cases 5–9.
7. **Referrals UI.** Share block and copy button on the member page; referral
   count on Customers; hide when `referral_stamps` is 0. Accept: browser pass.
8. **Offers core.** Create with shop-local end date, one active, active for a
   card, mark used, end early, list. `POST /api/counter/offers`. Accept:
   cases 10–15.
9. **Offers UI.** `/counter/offers` page and forms; member page offer block;
   nav. Accept: browser pass on create, use, expire.
10. **Proof.** `scripts/check-growth.mjs`, `npm run check:growth`, dev routes,
    README and ROADMAP update, browser screenshots. Accept: all 16 cases and
    `npm run check`.

### Parallel lanes

| Lane | Steps | Depends on |
| --- | --- | --- |
| Shared | 1 → 2 → 3 | — |
| A reviews | 4 → 5 | Shared |
| B referrals | 6 → 7 | Shared |
| C offers | 8 → 9 | Shared |
| Proof | 10 | A, B, C |

- Launch A, B and C together after step 3.
- Conflict: the member card page is touched by B (share) and C (offer). B
  lands first; C rebases. Or C owns the page and B adds a component only.
- Conflict: `src/lib/counter.ts` is touched by step 3 only. Both hooks go in
  there before the lanes start.
- `src/app/counter/actions.ts` is not touched. New actions live in feature
  folders.
- Nav and README are shared, done in step 9/10 after the lanes merge.

Execution order: steps 1–3. Launch A + B + C. Merge all. Then step 10.

---

## 13. Accepted risks and open items

| Risk | Why accepted | Revisit |
| --- | --- | --- |
| Self-referral with a second card | Needs a staff stamp, and one payout per new card | Phase 9 fraud and rate limits |
| Pending referral on a full card | Correct but invisible to the member | Phase 6 dashboard can show pending payouts |
| One active offer per shop | Avoids pass clutter and stacked discounts | Later, if shops ask |
| Review ask bypasses quiet hours | It follows the member's own visit | Measure complaint rate |
| No Google API | The link is enough for Phase 5 | Later, if shops want review counts |
| No review delete or reply | Private list only | Later |

No architecture decision is left open. The plan proposes the choices above and
is ready for approval.

---

## 14. Review record

- Scope: proposed as-is. Three features, six tables, about 19 files, three
  feature modules and two helpers. Split into three lanes after shared work.
- Architecture: two shapes compared. Shape A picked for depth and fewer moving
  parts. Eight red flags screened; fixes are in the tasks.
- Code quality: 4 findings (two send paths, settings spread, counter growth,
  no join rate limit). The first three are fixed in steps 1–3. The fourth is an
  accepted Phase 9 risk.
- Tests: 16 HTTP cases, 5 browser checks, one new script. No unit framework.
- Performance: budgets set, no global rebuild, indexes listed.
- Status: DONE_WITH_CONCERNS, for the two accepted risks (self-referral,
  pending payout on a full card).
