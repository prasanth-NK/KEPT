# Phase 7 architecture plan

- Status: in progress. Slices 7.1 (shared `CardFace` and the stamp golden
  test), 7.2 (coupon) and 7.3 (points) are built. Spin, levels, pack and
  membership are next.
- Target: [ROADMAP.md](../ROADMAP.md) Phase 7.
- Goal: add the seven other card kinds without breaking the stamp card.

---

## 1. What we set out to build

| Kind | Card shows | How it works |
| --- | --- | --- |
| Stamps | 3 of 8, reward, 5 to go | One stamp each visit. A full card earns the reward. |
| Spin to win | 3 of 8, prizes | One stamp each visit. A full card spins a wheel for one prize. |
| Points | 42 points, next reward, 18 to go | Points for what they spend, towards rewards. Each counter visit counts as a stamp for billing. |
| Levels | Level, perk, next level | Levels by visits, each with its own perk. |
| Prepaid | Balance $42.50 | They top up, then pay with the balance on later visits. |
| Membership | Visits left, plan, renews | A set number of visits every month or week. |
| Pack | Visits left 7/10, valid until | A pack of visits sold upfront, such as 10 classes. |
| Coupon | Ready, offer, valid until | One offer, used once, such as 20% off a first order. |

Phase 7 builds all but prepaid. Prepaid holds customer money and needs a
licensed payment flow; it waits for Phase 8 billing and legal review.

---

## 2. Decisions

1. **One kind per shop.** The kind is chosen when the shop is made, as on the
   product. The stamp shop stays a stamp shop.
2. **The kind is copied onto each card at join.** Changing a shop later cannot
   change what an existing card means.
3. **The counter code check is shared.** Member code, 20-second code and the
   three-hour visit window stay exactly as they are. Only the effect changes.
4. **One visit log for every kind.** The `stamps` table records one row for
   every staff visit, whatever the card kind. The dashboard keeps working.
   The table keeps its name for now; a rename is not worth the risk.
5. **A small engine per kind, not one large switch.** Each kind owns its
   labels, its counter effect and its reward step. A registry picks the engine
   from `card_type`.
6. **The stamp card output must not change.** Existing pass JSON, code page,
   check scripts and browser tests must pass after every slice.
7. **Bonuses are unit-aware.** Referral, birthday and halfway bonuses add the
   shop's unit (stamp or point). Coupon, pack and membership shops turn those
   bonuses off until the rules are clear.
8. **Reviews, referrals and offers stay separate features.** They work for a
   shop that turns them on. They are not part of a card kind.
9. **Prepaid is out of Phase 7.** No balance, top-up or pay flow.
10. **Membership carries no billing.** It shows visits left, the plan name and
    a renewal date. Staff renew it. Stripe waits for Phase 8.

---

## 3. Data model

Add to `src/lib/db.ts` with `if not exists`.

```sql
alter table shops add column if not exists card_type text not null default 'stamps';
alter table shops add column if not exists card_config jsonb not null default '{}'::jsonb;
alter table cards add column if not exists card_type text not null default 'stamps';
alter table redemptions add column if not exists detail jsonb;
```

`card_type` is one of `stamps`, `spin`, `points`, `levels`, `prepaid`,
`membership`, `pack`, `coupon`. A check constraint is not needed; the engine
registry rejects an unknown value.

`card_config` holds only the settings for the chosen kind:

| Kind | Config |
| --- | --- |
| stamps | `{}` — the shop's `stamps_needed`, `welcome_stamp` and `reward` stay in their columns |
| spin | `{ prizes: ["Free margarita", "Nachos", "A pint"] }` |
| points | `{ pointsPerVisit: 10, rewardPoints: 60, reward: "A free cinnamon bun" }` |
| levels | `{ levels: [{ name: "Regular", visits: 1, perk: "..." }, { name: "Silver", visits: 4, perk: "..." }] }` |
| membership | `{ planName: "Nail club", visitsPerPeriod: 2, period: "month" }` |
| pack | `{ packName: "10 class pack", visits: 10, validityDays: 120 }` |
| coupon | `{ title: "20% off your first loaf", details: "...", validityDays: 30 }` |

Card state stays in `content`:

| Kind | State |
| --- | --- |
| stamps, spin | existing `stamps`, `stampsNeeded` |
| points | `points`, `pointsNeeded` |
| levels | existing `visits`; level is derived from `card_config.levels` |
| pack | `visitsLeft`, `validUntilMs` |
| membership | `visitsLeft`, `renewsMs` |
| coupon | `couponUsedMs`, `validUntilMs` |

Level is always derived. Storing a level would drift from the visit count.

---

## 4. The card engine

New file `src/lib/cards/engine.ts`:

```ts
export type CardKind =
  | "stamps" | "spin" | "points" | "levels"
  | "prepaid" | "membership" | "pack" | "coupon";

export type CardFace = {
  kind: CardKind;
  headline: string;       // "YOUR STAMPS", "YOUR POINTS", "VISITS LEFT"
  value: string;          // "3", "42", "7"
  target?: string;        // "of 8", "Next reward at 60"
  unit?: string;          // "stamps", "points", "visits"
  reward: string;         // "A free flat white"
  toGo: string;           // "5 to go", "18 points"
  ready: boolean;
  actionLabel: string;    // "Add a stamp", "Add 10 points", "Use this coupon"
};

export type VisitResult = {
  ok: boolean;
  note: string;
  face: CardFace;
  ready: boolean;
  changed: boolean;
};

export type CardEngine = {
  kind: CardKind;
  face(card: CardRow, shop: Shop, now: number): CardFace;
  visit(input: { shop; card; now; staff; baseUrl }): Promise<VisitResult>;
  redeem(input: { shop; card; now; staff; baseUrl }): Promise<VisitResult>;
};
```

Files:

```text
src/lib/cards/engine.ts       registry, shared types
src/lib/cards/stamps.ts       the current behavior
src/lib/cards/points.ts
src/lib/cards/spin.ts
src/lib/cards/levels.ts
src/lib/cards/pack.ts
src/lib/cards/membership.ts
src/lib/cards/coupon.ts
src/lib/cards/prepaid.ts      returns a clear "not available" error
```

The old `stampByCode` and `redeemReward` become thin wrappers:

1. Read the card and the shop.
2. Check the member code and the 20-second code.
3. Call `engine.visit` or `engine.redeem`.
4. Rebuild the pass once and push once.
5. Return a generic `CounterState` with a `CardFace`.

The existing counter UI reads the face. Button labels come from the face, not
from a hardcoded "Add a stamp".

---

## 5. Display surfaces

All five surfaces use the face, so copy never splits:

| Surface | Change |
| --- | --- |
| Counter | Generic progress, unit and action label. Redeem button only when `ready`. |
| Member page | Headline, value, unit, reward and to-go line from the face. |
| Join and joined pages | Preview the kind's first state. A coupon shows its offer; a pack shows its size. |
| Pass JSON | Build fields from the face. Keep field order and keys stable for Apple. |
| Dashboard | No change. Visits, returning customers and rewards are shared. |

The pass gets new labels but no new field keys. Apple caches by version, and a
change bumps the version.

For points, the counter adds a fixed `pointsPerVisit`. A custom amount per visit
waits for a till integration; the reference also supports exact points.

---

## 6. Counter effects

| Kind | Visit | Redeem |
| --- | --- | --- |
| stamps | +1 stamp; halfway gift | Reset to 0, hand over reward |
| spin | +1 stamp | Spin once on the server, show the prize, reset |
| points | +pointsPerVisit | Subtract `rewardPoints`; keep the rest |
| levels | +1 visit; level may rise | No redeem; perks are manual |
| pack | −1 visit; expires on a date | No separate redeem; at 0 the pack is done |
| membership | −1 visit in the period | No redeem; staff renews the period |
| coupon | Mark used once | The visit uses the coupon |
| prepaid | Not available | Not available |

Spin is server-side random, not a client animation with a prize the client
chooses. The result is stored so a refresh cannot spin again.

---

## 7. Growth rules per kind

| Feature | Stamps | Spin | Points | Levels | Pack | Membership | Coupon |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Reviews | yes | yes | yes | yes | yes | yes | yes |
| Offers | yes | yes | yes | yes | yes | yes | yes |
| Referral bonus | stamp | stamp | points | visits? no | off | off | off |
| Birthday bonus | stamp | stamp | points | no | no | no | no |
| Halfway gift | stamp | stamp | points at half | no | no | no | no |
| Win-back | yes | yes | yes | yes | yes | yes | no |
| Dashboard visits | yes | yes | yes | yes | yes | yes | yes |

Referral for levels is ambiguous. Phase 7 turns it off for levels and leaves
the setting visible as "not available for this card".

---

## 8. Shop setup

The Shop page gains a read-only "Card kind" row and type-specific settings:

- Stamps: the current fields.
- Points: points per visit, points for the reward, reward name.
- Spin: prizes.
- Levels: level names, visit thresholds, perks.
- Pack: pack name, visits, validity days.
- Membership: plan name, visits per period, period.
- Coupon: title, details, validity days.

The kind cannot change after the first card. Before the first card it can
change; the page warns that this resets the preview.

A new card preview shows what the member will see. The existing Studio can
become that preview.

---

## 9. Demo and test shops

The demo needs a shop for each new kind. A stamp shop cannot be converted
without breaking its cards. Two options:

1. Seed one extra shop per kind, each with its own staff login and demo cards.
2. Add a dev-only `/counter/lab` page that previews faces but does not issue
   cards.

Recommendation: do both, in this order.

- A dev-only `POST /api/demo/shop` makes a shop of a kind, a staff login
  `owner+{kind}@marlow.test`, and two cards. It uses the real join flow.
- A small "Demo card kinds" list on the staff login page, so a tester can open
  each counter without remembering emails.
- The main stamp shop and its data stay untouched.

Rough growth: one shop per kind is small. The demo database is local.

---

## 10. Build slices

Each slice ends with a green build, the existing checks, a new check script and
a browser look.

### 7.1 Foundation

- Schema fields, engine types and registry.
- Move the current stamp logic into `cards/stamps.ts`.
- Face for stamps.
- No visible change: pass JSON, counter, member page and checks must match.
- `check:cards` proves the stamp face matches the current screen.

Built: `src/lib/cards/engine.ts` holds `CardFace` and the builder registry.
`cards/stamps.ts` and `cards/coupon.ts` build the faces. The counter, member
page, join preview, joined page, pass JSON, strip image and Google Wallet
fields read the face. The stamp output is pinned by
`scripts/fixtures/cards.golden.json` and `npm run check:cards`. The stamp visit
and redeem steps still live in `counter.ts`; moving them behind the engine is
part of the next slice.

### 7.2 Coupon

- Join, member page, pass, counter use.
- Shop settings.
- Demo shop.
- Check: join, use once, second use refused, expired coupon refused, pass field.
- This proves the engine with the smallest state.

Built: kind columns and `CardKind`, the coupon store at
`/join/marlow-coupon`, coupon views on the join, joined, member and counter
pages, coupon pass fields, shop settings for offer/details/validity, and
`npm run check:coupon`. The coupon views now read the shared `CardFace` from
the 7.1 engine. The counter effect stays a coupon branch in `counter.ts`.

A coupon shop can ask for a private rating after its one use. The old threshold
needed at least two visits, so a one-use card could never ask. The seed sets the
coupon demo shop to one use and gives it a Google review link.

### 7.3 Points

- Points per visit, one reward tier.
- Join preview, member page, pass.
- Counter adds points; redeem subtracts and keeps the remainder.
- Dashboard counts the visit and the redemption.
- Check: join, 3 visits, redeem, points left, pass labels.

Built: `src/lib/points.ts` and `src/lib/cards/points.ts`, the points demo shop
Casa Verde at `/join/marlow-points`, join and pass state, the counter visit
and redeem steps, the shop settings, the progress bar image and
`npm run check:points`. The demo is 25 points a visit and 60 points a reward.
Three visits give 75, so a reward leaves 15.

Birthday, halfway and referral gifts are off for this kind in this slice. They
add stamps today and need a unit-aware helper before they can add points.

### 7.4 Spin and levels

- Spin: prizes, one server-side result, used once per full card.
- Levels: thresholds, current level and next level, no redeem.
- Check: a spin cannot repeat; a level rises at the right visit.

### 7.5 Pack and membership

- Pack: visits countdown, expiry, staff use.
- Membership: visits per period, renewal by staff, no billing.
- Check: pack runs out, expired pack refused, membership renewal.

### 7.6 Prepaid

- A clear "not available" state.
- No money stored, no top-up.

---

## 11. Risks

| Risk | Mitigation |
| --- | --- |
| The stamp card breaks during the refactor | The face must reproduce current copy; keep `check:counter`, `check:growth`, `check:dashboard` and pass checks green at every slice |
| Pass field keys change | Build a face to fields mapping with a golden test for stamps |
| A shop changes kind and old cards change | Copy `card_type` to the card at join; block kind changes after the first card |
| Growth bonuses use the wrong unit | One `addProgress` helper; disable bonuses for kinds without a unit |
| Points cards are counted as stamps in reports | The visit log is one row per visit; the dashboard already counts visits, not card credits |
| Prepaid is unsafe | Out of scope until Phase 8 and legal review |
| More shops slow the demo | Kind shops are dev-only; the main demo stays one shop |

---

## 12. Out of scope

- Money balances, top-ups, payments and refunds (prepaid).
- Recurring billing and subscription status (membership; Phase 8).
- Points earned by spend or a till integration.
- Multiple points reward tiers; Phase 7 has one tier per points shop.
- Changing a shop's kind after it has a card.
- A card designer for the new kinds.

---

## 13. Acceptance for Phase 7

- A shop can be made with each of the seven new kinds.
- Join, member page and pass show the correct kind.
- The counter performs the correct action and refuses a second action.
- The stamp card's output and all earlier checks do not change.
- The dashboard counts every visit and reward.
- Prepaid shows "not available", and no money field exists.
- README and ROADMAP explain each kind and its limits.
