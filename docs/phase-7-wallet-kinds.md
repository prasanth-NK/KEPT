# Phase 7 plan: the five wallet card kinds

- Status: built and checked.
- Target: [ROADMAP.md](../ROADMAP.md) Phase 7, the other five card types.
- Builds on: the shared `CardFace` engine, the counter code, the pass builder and
  the 20-second member code.

---

## 1. What we set out to build

| Kind | How it works |
| --- | --- |
| Stamps | One stamp each visit. A full card earns the reward. |
| Spin to win | One stamp each visit. A full card spins a wheel for one of the shop's prizes. |
| Points | Points for each visit, towards a reward. |
| Levels | Levels by visits, each with its own perk. Members never move down. |
| Prepaid | They top up a balance and pay with it on later visits. |
| Membership | A set number of visits every month or week, paid at the counter. |
| Visit pack | A pack of visits sold upfront, with an end date. |
| Coupon | One offer, used once, before its end date. |

The first, third and eighth were built before this phase. This phase adds spin,
levels, prepaid, membership and pack.

---

## 2. Decisions

1. **One face for every screen.** Each kind has a builder in
   `src/lib/cards/`. The join page, joined page, member page, pass, strip,
   counter and customer list read the same `CardFace`.
2. **Kind data lives in the card JSON.** New fields add without a migration.
   The card column `card_type` is fixed at join.
3. **The shop config sets the numbers.** `levels`, `prizes`, `bonusPercent`,
   `visitsPerPeriod`, `period`, membership price, pack visits, pack price and
   pack days live in `shops.card_config`. A shop save copies them to every
   card, then rebuilds and pushes each pass.
4. **Spin is picked on the server.** The member taps once; the server picks a
   prize by weight and writes it atomically. A second spin cannot happen. Staff
   hand over the prize and the card restarts.
5. **Levels count visits, not rewards.** The card has no redeem step. The
   visit count climbs and the current perk shows on the card. The demo ladder
   is Regular at 0, Silver at 5 and Gold at 12.
6. **Prepaid is a ledger, not a payment.** Staff top up cash at the counter and
   the app adds the shop's bonus. A later charge subtracts and records the
   visit. A balance cannot go below zero. **This is stored value and needs a
   legal review before real use.**
7. **Membership and pack are sold at the counter.** The staff click Start /
   Renew or Sell a pack. The app records the sale in `redemptions`, starts the
   period, and counts each use as one visit for the free allowance.
8. **One-month and one-week memberships exist.** Days are 30 and 7. A renewal
   before the end carries unused visits, capped at two periods' worth.
9. **The card chooser and signup show all eight.** `/cards` has a live join QR
   for each kind. `/signup` starts a shop of any kind with safe defaults.
10. **No new payment provider.** Money for a prepaid top-up, a membership or a
    pack is taken at the counter and recorded; the app does not charge a card.

---

## 3. Data

New `CardState` fields (all optional, stored in `cards.content`):

- `spinPrizes`, `spinPrize`, `spinWonMs`
- `levels`
- `balanceCents`, `bonusPercent`
- `membershipName`, `visitsLeft`, `visitsPerPeriod`, `period`, `periodEndMs`,
  `membershipPriceCents`
- `packName`, `packVisits`, `packValidDays`, `packEndMs`, `packPriceCents`

No table changes. `visits` on the card still counts staff visits. `redemptions`
records a handed-over prize and a membership or pack sale.

---

## 4. Counter actions

| Kind | Primary button | Other buttons |
| --- | --- | --- |
| Spin | Add a stamp | Redeem prize (only after the spin) |
| Levels | Add a visit | None |
| Prepaid | Open card | Top up, Charge |
| Membership | Open card | Use one visit, Start / renew |
| Pack | Open card | Use one visit, Sell a pack |

Opening a wallet card checks the member code and the 20-second code. The other
buttons use the staff session and the card serial, because the staff is already
trusted at the counter.

`POST /api/counter/wallet` exposes the same actions as JSON for checks. The
counter page uses Server Actions.

---

## 5. The check

`npm run check:card-kinds`:

1. `/cards` shows all eight kinds.
2. Spin: 8 stamps, a ninth refused, a wrong token refused, one weighted prize,
   the prize on the pass, hand over, restart, a second spin refused.
3. Levels: 5 visits move Regular to Silver, the pass shows Silver and the perk,
   no reward can be redeemed.
4. Prepaid: $20 top up becomes $22, $5 charge leaves $17, an over-charge is
   refused.
5. Membership: inactive at join, start gives 2 visits, use 2, refuse a third,
   renew gives 2.
6. Pack: inactive at join, sell gives 10 visits and an end date, use one leaves
   9.
7. Each pass says its kind and fields; each counter, shop page and public page
   answers with the right words.

`npm run check:signup` gives every kind a shop, a join page, an owner login and
a first customer.

---

## 6. Limits

- **Prepaid is stored value.** In many countries it is regulated. Keep it off
  real shops until a lawyer reviews it.
- Points have one reward level, not the reference's two.
- A membership or pack is sold with no card payment in the app. The shop
  records the money taken at the counter.
- A level never goes down, and there is no end date.
- A spin prize can be any text. The app does not check stock.
- No refund or expiry for a prepaid balance. It never expires.
- The customer cannot delete a card in the app. Wallet deletes the pass; the
  shop keeps the record.
- All limits are per shop; a card cannot move between shops.
