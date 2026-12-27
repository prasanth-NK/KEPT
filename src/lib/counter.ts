import type { StaffSession } from "./auth";
import { visitGate } from "./billing/allowance";
import { checkCode, codeFor, codeStep } from "./code";
import { db } from "./db";
import { couponFor } from "./coupon";
import { emptyCounterState, type CounterMember, type CounterState } from "./forms";
import { renderPass } from "./pass/service";
import type { CardRow } from "./pass/types";
import { afterVisit } from "./growth/after-visit";
import { settleFor } from "./referrals";
import { faceForCard } from "./cards/engine";
import {
  activateMembership,
  addBonusStamp,
  addLevelVisit,
  addPointsCard,
  chargePrepaidCard,
  getCard,
  logEvent,
  recordRedemption,
  recordStamp,
  redeemCard,
  redeemPointsCard,
  redeemSpinCard,
  sellPack,
  stampCard,
  topUpCard,
  useCouponCard,
  useMembershipVisit,
  usePackVisit,
} from "./repo";
import { centsFromText, money, membershipPlan, packPlan } from "./cards/wallet";
import { retryAfterFor, take } from "./rate-limit";
import {
  findCardByMemberCode,
  isDoubleStampsActive,
  normaliseMemberCode,
  resolveShopLocationId,
  syncShopToCards,
  type ShopLocation,
} from "./shops";
import type { Shop } from "./shops";
import { emitShopWebhook } from "./webhooks";
import { isCardOptedIn } from "./marketing-consent";
import { pushPassUpdate, type PushReport } from "./wallet/push";
import { PREPAID_OFF_MESSAGE, prepaidEnabled } from "./cards/prepaid-switch";

/** One visit per card every three hours. The rotating code still works once. */
export const STAMP_WINDOW_MS = 3 * 60 * 60 * 1000;

/** A wrong visit can be taken back for ten minutes. */
export const UNDO_WINDOW_MS = 10 * 60 * 1000;

/** A visit either writes the card and its log row, or stops at the gate. */
type VisitWrite = { ok: true; card: CardRow } | { ok: false; paused: string | null };

function view(card: CardRow, includeCodeUrl = true): CounterMember {
  const face = faceForCard(card, Date.now());
  return {
    serial: card.serial,
    name: card.content.memberName,
    code: card.member_code ?? card.content.memberCode,
    stamps: face.earned,
    needed: face.total,
    reward: face.reward,
    ready: face.ready,
    codeUrl: includeCodeUrl && card.code_token ? `/card/${card.serial}/${card.code_token}` : "",
    kind: face.kind,
    used: face.used,
    expiresMs: face.endsMs,
    couponDetails: face.details,
    face,
  };
}

function pushLine(report: PushReport | null): string {
  if (!report) return "The pass could not be rebuilt.";
  if (report.devices === 0) return "No phone is registered, so no push went out.";
  if (report.skipped) return `Push skipped: ${report.reason}.`;
  return `Pushed to ${report.pushed} of ${report.devices} phone(s).`;
}

function done(
  card: CardRow,
  note: string,
  push = "",
  undo: CounterState["undo"] = null,
): CounterState {
  return { error: "", note, push, member: view(card), undo, at: Date.now() };
}

function fail(message: string, member: CounterMember | null = null): CounterState {
  return { ...emptyCounterState, error: message, member, at: Date.now() };
}

export async function stampByCode(input: {
  session: StaffSession;
  memberCode: string;
  code: string;
  baseUrl: string;
  locationId?: string | null;
}): Promise<CounterState> {
  const memberCode = normaliseMemberCode(input.memberCode);
  if (memberCode.length < 4) return fail("Enter the member code from the card.");

  const locationId = await resolveShopLocationId(input.session.shop.id, input.locationId);
  const resolvedInput = { ...input, locationId };

  const card = await findCardByMemberCode(input.session.shop.id, memberCode);
  if (!card) return fail(`No card ${memberCode} in this shop.`);

  if (card.card_type === "coupon") {
    return useCouponAtCounter({ ...resolvedInput, card });
  }
  if (card.card_type === "points") {
    return addPointsAtCounter({ ...resolvedInput, card });
  }
  if (card.card_type === "membership" || card.card_type === "pack") {
    return useWalletVisit({ ...resolvedInput, card });
  }
  if (card.card_type === "prepaid") {
    return { ...fail("Open this card, then top up or charge it."), member: view(card, false) };
  }

  const total = Math.max(1, card.content.stampsNeeded);
  if (card.card_type === "spin" && card.content.stamps >= total) {
    return {
      ...fail(
        card.content.spinPrize
          ? "The prize is ready. Hand it over, then redeem it."
          : "The card is full. Ask the member to spin the wheel on their card.",
      ),
      member: view(card, false),
    };
  }
  if (card.card_type !== "levels" && card.content.stamps >= total) {
    return { ...fail("The reward is ready. Redeem it before the next stamp."), member: view(card, false) };
  }
  if (!card.code_secret) return fail("This card has no code secret. Rebuild the demo data.");

  const check = checkCode({
    secret: card.code_secret,
    serial: card.serial,
    code: input.code,
    lastStep: card.last_step,
  });

  if (!check.ok) {
    return {
      ...fail(
        check.reason === "used"
          ? "That code was already used. Ask for a fresh code."
          : "That code is wrong or expired. Ask the member to refresh it.",
      ),
      member: view(card, false),
    };
  }

  const now = Date.now();
  const snapshot = { content: card.content, visits: card.visits };
  const pg = await db();
  let written: VisitWrite;
  let stampId: string | null = null;
  try {
    written = await pg.transaction(async (tx): Promise<VisitWrite> => {
      // One visit at a time per shop, so the last free stamp goes to one card.
      await tx.query("select id from shops where id = $1 for update", [input.session.shop.id]);
      const gate = await visitGate(input.session.shop.id, tx);
      if (!gate.ok) return { ok: false, paused: gate.error };

      const stamped =
        card.card_type === "levels"
          ? await addLevelVisit(
              card.serial,
              check.step,
              now,
              STAMP_WINDOW_MS,
              `Visit added by ${input.session.staff.name}.`,
              tx,
            )
          : await stampCard(
              card.serial,
              check.step,
              now,
              STAMP_WINDOW_MS,
              `Stamped by ${input.session.staff.name}.`,
              tx,
            );
      if (!stamped) return { ok: false, paused: null };

      stampId = await recordStamp(
        {
          shopId: input.session.shop.id,
          serial: stamped.serial,
          staffId: input.session.staff.id,
          step: check.step,
          code: input.code.replace(/\D/g, ""),
          now,
          snapshot,
          locationId,
        },
        tx,
      );

      return { ok: true, card: stamped };
    });
  } catch {
    await logEvent("stamp", "The visit could not be saved", card.serial);
    return fail("Could not save this visit. Try again.");
  }

  if (!written.ok) {
    if (written.paused) return fail(written.paused);
    const fresh = (await getCard(card.serial)) ?? card;
    if (fresh.card_type !== "levels" && fresh.content.stamps >= Math.max(1, fresh.content.stampsNeeded)) {
      return { ...fail("The reward is ready. Redeem it before the next stamp."), member: view(fresh, false) };
    }
    return { ...fail("This card had a visit in the last 3 hours. Try again later."), member: view(fresh, false) };
  }

  // The halfway gift: one free stamp when the card turns the corner.
  let updated = written.card;
  let gift = false;
  const totalNow = Math.max(1, updated.content.stampsNeeded);
  const halfway = Math.ceil(totalNow / 2);
  if (input.session.shop.halfway_gift && totalNow >= 4 && updated.content.stamps === halfway) {
    const optedIn = await isCardOptedIn(updated.serial);
    const gifted = optedIn
      ? await addBonusStamp(updated.serial, "Halfway there. One gift stamp is on us.", Date.now())
      : await addBonusStamp(updated.serial, updated.content.note, Date.now(), { setMessage: false });
    if (gifted) {
      updated = gifted;
      gift = true;
    }
  }

  // Happy Hour / Double Stamp multiplier (stamps & spin cards).
  let doubled = false;
  if (
    isDoubleStampsActive(input.session.shop, now) &&
    (updated.card_type === "stamps" || updated.card_type === "spin") &&
    updated.content.stamps < totalNow
  ) {
    const bonus = await addBonusStamp(updated.serial, "2x Double Stamp bonus added!", Date.now());
    if (bonus) {
      updated = bonus;
      doubled = true;
    }
  }

  // Referral payout and the review ask write the card. The pass is built
  // once, after both, so the stamp count and the pass always agree.
  try {
    updated = await afterVisit({
      shop: input.session.shop,
      card: updated,
      baseUrl: input.baseUrl,
      now,
    });
  } catch {
    // afterVisit already catches its own work. This is a last guard.
  }

  // One push only, after the gift and the growth hooks.
  const pass = await renderPass(updated.serial, input.baseUrl);
  const report = pass ? await pushPassUpdate(updated.serial, pass.passTypeId) : null;

  await logEvent(
    "stamp",
    `${input.session.staff.name} stamped ${memberCode} · ${updated.content.stamps}/${updated.content.stampsNeeded}${gift ? " + halfway gift" : ""}${doubled ? " (2x)" : ""}`,
    updated.serial,
  );

  await emitShopWebhook(input.session.shop, "visit.stamped", {
    serial: updated.serial,
    memberCode,
    memberName: updated.content.memberName,
    kind: updated.card_type,
    stamps: updated.content.stamps,
    stampsNeeded: updated.content.stampsNeeded,
    visits: updated.visits,
    doubled,
  });

  const freshFace = view(updated).face;
  const note =
    updated.card_type === "levels"
      ? `${freshFace.value}. ${freshFace.toGo}.`
      : updated.card_type === "spin" && freshFace.ready
        ? freshFace.prize
          ? `Prize ready: ${freshFace.prize}. Hand it over, then redeem it.`
          : "Card full. Ask the member to spin the wheel on their card."
        : freshFace.ready
          ? "Reward ready. Hand it over, then redeem it."
          : gift
            ? `Halfway gift added. ${updated.content.stamps} of ${updated.content.stampsNeeded} stamps.`
            : doubled
              ? `2x stamps added. ${updated.content.stamps} of ${updated.content.stampsNeeded} stamps.`
              : `${updated.content.stamps} of ${updated.content.stampsNeeded} stamps.`;

  return done(
    updated,
    note,
    pushLine(report),
    stampId ? { id: stampId, expiresMs: now + UNDO_WINDOW_MS } : null,
  );
}

function cardFromScan(raw: string): { serial: string; token: string } | null {
  const value = raw.trim();
  if (!value) return null;

  let pathname = value;
  try {
    pathname = new URL(value, "https://kept.local").pathname;
  } catch {
    return null;
  }

  const match = pathname.match(/^\/card\/([^/]+)\/([^/]+)\/?$/);
  if (!match) return null;
  try {
    return { serial: decodeURIComponent(match[1]), token: decodeURIComponent(match[2]) };
  } catch {
    return null;
  }
}

/**
 * A card serial is the shop slug, a dash, then 12 hex characters. The demo
 * card is "marlow-demo", so it does not match and keeps using its card link.
 */
const WALLET_SERIAL = /^[a-z0-9][a-z0-9-]{0,60}-[0-9a-f]{12}$/;

/** Failed wallet-serial scans allowed per staff member in one window. */
export const SERIAL_SCAN_FAIL_LIMIT = 10;
export const SERIAL_SCAN_FAIL_WINDOW_MS = 10 * 60 * 1000;

/**
 * The bare serial inside a wallet QR, or null. Wallet apps may show the text
 * in capitals, so the value is lower-cased first. Anything with a path, a
 * query or a scheme is left to the card-link parser.
 */
function walletSerialFromScan(raw: string): string | null {
  const value = raw.trim().toLowerCase();
  return WALLET_SERIAL.test(value) ? value : null;
}

async function serialScanRetryAfter(staffId: string, now: number): Promise<number> {
  return retryAfterFor("counter-serial-scan:" + staffId, SERIAL_SCAN_FAIL_LIMIT, now);
}

async function noteSerialScanFailure(staffId: string, now: number): Promise<void> {
  await take("counter-serial-scan:" + staffId, SERIAL_SCAN_FAIL_LIMIT, SERIAL_SCAN_FAIL_WINDOW_MS, now);
}

/**
 * Staff scans the QR on a customer's Apple or Google Wallet card. That QR
 * holds only the serial, which is not secret, so this path needs a signed-in
 * staff member and only finds cards in their own shop. Failed tries are
 * limited per staff member. The visit then runs through the same guards as a
 * card-link scan.
 */
async function stampByWalletSerial(input: {
  session: StaffSession;
  serial: string;
  baseUrl: string;
  locationId?: string | null;
}): Promise<CounterState> {
  const staffId = input.session.staff.id;
  const now = Date.now();
  const retry = await serialScanRetryAfter(staffId, now);
  if (retry > 0) {
    const minutes = Math.max(1, Math.ceil(retry / 60));
    return fail(
      "Too many scans didn't match a card. Try again in " +
        minutes +
        (minutes === 1 ? " minute" : " minutes") +
        ", or type both codes.",
    );
  }

  const card = await getCard(input.serial);
  if (!card || card.shop_id !== input.session.shop.id) {
    await noteSerialScanFailure(staffId, now);
    return fail("We can't find that card at this shop. Check it's the right card.");
  }
  if (!card.code_secret) return fail("This card has no code secret. Rebuild the card.");

  const code = codeFor(card.code_secret, card.serial, codeStep(Date.now()));
  return stampByCode({
    session: input.session,
    memberCode: card.member_code ?? card.content.memberCode,
    code,
    baseUrl: input.baseUrl,
    locationId: input.locationId,
  });
}

/**
 * Staff scans the QR on the customer's card page. The card token proves the
 * card, and the shop check keeps one shop out of another shop's cards. The
 * visit then runs through the normal code and time-window guards.
 *
 * A wallet QR holds only the card serial, so a bare serial is also accepted
 * here, for a card in the staff member's own shop. Only signed-in staff reach
 * this function: the counter action and the counter scan route both check the
 * session first.
 */
export async function stampByScan(input: {
  session: StaffSession;
  scan: string;
  baseUrl: string;
  locationId?: string | null;
}): Promise<CounterState> {
  const parsed = cardFromScan(input.scan);
  if (!parsed) {
    const serial = walletSerialFromScan(input.scan);
    if (serial) return stampByWalletSerial({ ...input, serial });
    return fail("That QR code isn't a loyalty card. Ask the customer to open their card.");
  }

  const card = await getCard(parsed.serial);
  if (!card || card.shop_id !== input.session.shop.id || card.code_token !== parsed.token) {
    return fail("We can't find that card at this shop. Check it's the right card.");
  }
  if (!card.code_secret) return fail("This card has no code secret. Rebuild the card.");

  const code = codeFor(card.code_secret, card.serial, codeStep(Date.now()));
  return stampByCode({
    session: input.session,
    memberCode: card.member_code ?? card.content.memberCode,
    code,
    baseUrl: input.baseUrl,
    locationId: input.locationId,
  });
}

type StampSnapshotRow = {
  id: string;
  card_serial: string;
  created_ms: number;
  voided_ms: number | null;
  before_content: unknown | null;
  before_visits: number | null;
};

/** Take back the last visit, for up to ten minutes, and rebuild the card. */
export async function undoStamp(input: {
  session: StaffSession;
  stampId: string;
  baseUrl: string;
}): Promise<CounterState> {
  if (!input.stampId) return fail("No visit was selected.");

  const now = Date.now();
  const pg = await db();
  const result: { card: CardRow | null } = { card: null };
  let problem = "";

  try {
    await pg.transaction(async (tx) => {
      const found = await tx.query<StampSnapshotRow>(
        `select id, card_serial, created_ms, voided_ms, before_content, before_visits
           from stamps
          where id = $1 and shop_id = $2
          for update`,
        [input.stampId, input.session.shop.id],
      );
      const stamp = found.rows[0];
      if (!stamp) {
        problem = "That visit was not found.";
        return;
      }
      if (stamp.voided_ms) {
        problem = "That visit was already undone.";
        return;
      }
      if (now - stamp.created_ms > UNDO_WINDOW_MS) {
        problem = "The 10-minute undo window has passed.";
        return;
      }
      if (!stamp.before_content) {
        problem = "This visit cannot be undone.";
        return;
      }

      // Hold the card row, so a visit or reward landing at the same moment
      // finishes first and the checks below read the card as it is now.
      await tx.query("select serial from cards where serial = $1 and shop_id = $2 for update", [
        stamp.card_serial,
        input.session.shop.id,
      ]);

      const later = await tx.query(
        `select 1 from stamps
          where card_serial = $1 and shop_id = $2 and voided_ms is null and created_ms > $3
          limit 1`,
        [stamp.card_serial, input.session.shop.id, stamp.created_ms],
      );
      if (later.rows.length > 0) {
        problem = "A later visit is already on this card.";
        return;
      }

      const redeemed = await tx.query(
        "select 1 from redemptions where card_serial = $1 and redeemed_ms >= $2 limit 1",
        [stamp.card_serial, stamp.created_ms],
      );
      if (redeemed.rows.length > 0) {
        problem = "A reward was already handed over after this visit.";
        return;
      }

      const previous = await tx.query<{ step: number; created_ms: number }>(
        `select step, created_ms from stamps
          where card_serial = $1 and shop_id = $2 and id <> $3 and voided_ms is null
          order by created_ms desc limit 1`,
        [stamp.card_serial, input.session.shop.id, stamp.id],
      );
      const prev = previous.rows[0];

      const updated = await tx.query<CardRow>(
        `update cards
            set content = $2::jsonb,
                visits = $3,
                last_step = $4,
                last_stamp_ms = $5,
                version = version + 1,
                updated_ms = $6,
                silent_update = false
          where serial = $1 and shop_id = $7
          returning *`,
        [
          stamp.card_serial,
          JSON.stringify(stamp.before_content),
          stamp.before_visits ?? 0,
          prev?.step ?? 0,
          prev?.created_ms ?? 0,
          now,
          input.session.shop.id,
        ],
      );
      if (!updated.rows[0]) {
        problem = "The card was not found.";
        return;
      }

      await tx.query("update stamps set voided_ms = $2 where id = $1", [stamp.id, now]);
      await tx.query("delete from rendered where serial = $1", [stamp.card_serial]);
      result.card = updated.rows[0];
    });
  } catch {
    await logEvent("undo", "The visit could not be undone");
    return fail("Could not undo this visit. Try again.");
  }

  const restored = result.card;
  if (!restored) return fail(problem || "Could not undo this visit.");

  const pass = await renderPass(restored.serial, input.baseUrl);
  const report = pass ? await pushPassUpdate(restored.serial, pass.passTypeId, { notify: false }) : null;
  await logEvent(
    "undo",
    `${input.session.staff.name} undid a visit for ${restored.content.memberName}`,
    restored.serial,
  );

  const face = view(restored).face;
  return done(
    restored,
    `Visit undone. The card is back to ${face.value}${face.target ? ` ${face.target}` : ""}.`,
    pushLine(report),
  );
}

/** The coupon effect: one use, before expiry. No stamps, gifts or referrals. */
async function useCouponAtCounter(input: {
  session: StaffSession;
  memberCode: string;
  code: string;
  baseUrl: string;
  card: CardRow;
  locationId?: string | null;
}): Promise<CounterState> {
  const { card } = input;
  const coupon = couponFor(card.content, Date.now());
  if (coupon.used) return fail("This coupon was already used.", view(card, false));
  if (coupon.expired) return fail("This coupon has expired.", view(card, false));
  if (!card.code_secret) return fail("This card has no code secret. Rebuild the demo data.");

  const check = checkCode({
    secret: card.code_secret,
    serial: card.serial,
    code: input.code,
    lastStep: card.last_step,
  });
  if (!check.ok) {
    return {
      ...fail(
        check.reason === "used"
          ? "That code was already used. Ask for a fresh code."
          : "That code is wrong or expired. Ask the member to refresh it.",
      ),
      member: view(card, false),
    };
  }

  const now = Date.now();
  const pg = await db();
  let written: VisitWrite;
  try {
    written = await pg.transaction(async (tx): Promise<VisitWrite> => {
      await tx.query("select id from shops where id = $1 for update", [input.session.shop.id]);
      const gate = await visitGate(input.session.shop.id, tx);
      if (!gate.ok) return { ok: false, paused: gate.error };

      const used = await useCouponCard(card.serial, check.step, now, tx);
      if (!used) return { ok: false, paused: null };

      // The dashboard record is saved with the card change, or not at all.
      await recordRedemption(
        {
          shopId: input.session.shop.id,
          serial: used.serial,
          reward: coupon.title,
          stamps: 1,
          staffId: input.session.staff.id,
          now,
          detail: { kind: "coupon", title: coupon.title, validUntilMs: coupon.validUntilMs },
        },
        tx,
      );

      await recordStamp(
        {
          shopId: input.session.shop.id,
          serial: used.serial,
          staffId: input.session.staff.id,
          step: check.step,
          code: input.code.replace(/\D/g, ""),
          now,
          locationId: input.locationId,
        },
        tx,
      );

      return { ok: true, card: used };
    });
  } catch {
    await logEvent("coupon", "The coupon use could not be saved", card.serial);
    return fail("Could not save this coupon use. Try again.");
  }

  if (!written.ok) {
    if (written.paused) return fail(written.paused);
    const fresh = (await getCard(card.serial)) ?? card;
    const current = couponFor(fresh.content, now);
    return {
      ...fail(
        current.used
          ? "This coupon was already used."
          : current.expired
            ? "This coupon has expired."
            : "That code was already used. Ask for a fresh code.",
      ),
      member: view(fresh, false),
    };
  }

  const updated = written.card;

  // Reviews stay on for a coupon shop. Referrals and gifts are off, so this
  // only writes something when the shop's review rule is met.
  let latest = updated;
  try {
    latest = await afterVisit({
      shop: input.session.shop,
      card: updated,
      baseUrl: input.baseUrl,
      now,
    });
  } catch {
    // The coupon use stands even when a growth hook fails.
  }

  const pass = await renderPass(latest.serial, input.baseUrl);
  const report = pass ? await pushPassUpdate(latest.serial, pass.passTypeId) : null;

  await logEvent(
    "coupon",
    `${input.session.staff.name} used ${coupon.title} for ${input.memberCode}`,
    latest.serial,
  );

  return done(latest, "Coupon used. It cannot be used again.", pushLine(report));
}

/** The points effect: add the shop's points for one visit. No stamp step. */
async function addPointsAtCounter(input: {
  session: StaffSession;
  memberCode: string;
  code: string;
  baseUrl: string;
  card: CardRow;
  locationId?: string | null;
}): Promise<CounterState> {
  const { card } = input;
  if (!card.code_secret) return fail("This card has no code secret. Rebuild the demo data.");

  const check = checkCode({
    secret: card.code_secret,
    serial: card.serial,
    code: input.code,
    lastStep: card.last_step,
  });
  if (!check.ok) {
    return {
      ...fail(
        check.reason === "used"
          ? "That code was already used. Ask for a fresh code."
          : "That code is wrong or expired. Ask the member to refresh it.",
      ),
      member: view(card, false),
    };
  }

  const now = Date.now();
  const multiplier = isDoubleStampsActive(input.session.shop, now) ? 2 : 1;
  const perVisit = Math.max(1, (card.content.pointsPerVisit ?? 10) * multiplier);
  const snapshot = { content: card.content, visits: card.visits };
  const pg = await db();
  let written: VisitWrite;
  let stampId: string | null = null;
  try {
    written = await pg.transaction(async (tx): Promise<VisitWrite> => {
      await tx.query("select id from shops where id = $1 for update", [input.session.shop.id]);
      const gate = await visitGate(input.session.shop.id, tx);
      if (!gate.ok) return { ok: false, paused: gate.error };

      const added = await addPointsCard(
        card.serial,
        perVisit,
        check.step,
        now,
        STAMP_WINDOW_MS,
        `+${perVisit} points from ${input.session.staff.name}.`,
        tx,
      );
      if (!added) return { ok: false, paused: null };

      stampId = await recordStamp(
        {
          shopId: input.session.shop.id,
          serial: added.serial,
          staffId: input.session.staff.id,
          step: check.step,
          code: input.code.replace(/\D/g, ""),
          now,
          snapshot,
          locationId: input.locationId,
        },
        tx,
      );

      return { ok: true, card: added };
    });
  } catch {
    await logEvent("points", "The visit could not be saved", card.serial);
    return fail("Could not save this visit. Try again.");
  }

  if (!written.ok) {
    if (written.paused) return fail(written.paused);
    const fresh = (await getCard(card.serial)) ?? card;
    return {
      ...fail(
        fresh.last_step >= check.step
          ? "That code was already used. Ask for a fresh code."
          : "This card had a visit in the last 3 hours. Try again later.",
      ),
      member: view(fresh, false),
    };
  }

  let latest = written.card;
  try {
    latest = await afterVisit({
      shop: input.session.shop,
      card: latest,
      baseUrl: input.baseUrl,
      now,
    });
  } catch {
    // The points stand even when a growth hook fails.
  }

  const pass = await renderPass(latest.serial, input.baseUrl);
  const report = pass ? await pushPassUpdate(latest.serial, pass.passTypeId) : null;

  const target = Math.max(1, latest.content.pointsNeeded ?? latest.content.stampsNeeded);
  const earned = Math.max(0, latest.content.points ?? 0);
  await logEvent(
    "points",
    `${input.session.staff.name} added ${perVisit} points to ${input.memberCode} · ${earned}/${target}`,
    latest.serial,
  );

  await emitShopWebhook(input.session.shop, "visit.stamped", {
    serial: latest.serial,
    memberCode: input.memberCode,
    memberName: latest.content.memberName,
    kind: "points",
    points: earned,
    pointsNeeded: target,
    visits: latest.visits,
    doubled: multiplier > 1,
  });

  const note =
    earned >= target
      ? "Reward ready. Hand it over, then redeem it."
      : `Added ${perVisit} points. ${earned} of ${target} points.`;
  return done(
    latest,
    note,
    pushLine(report),
    stampId ? { id: stampId, expiresMs: now + UNDO_WINDOW_MS } : null,
  );
}

/** A points reward costs the target and keeps the rest on the card. */
async function redeemPointsReward(input: {
  session: StaffSession;
  card: CardRow;
  baseUrl: string;
}): Promise<CounterState> {
  const { card } = input;
  const target = Math.max(1, card.content.pointsNeeded ?? card.content.stampsNeeded);
  const earned = Math.max(0, card.content.points ?? 0);
  if (earned < target) {
    return { ...fail("This card does not have enough points yet."), member: view(card, false) };
  }

  const now = Date.now();
  const pg = await db();
  let outcome: VisitWrite;
  try {
    outcome = await pg.transaction(async (tx): Promise<VisitWrite> => {
      await tx.query("select id from shops where id = $1 for update", [input.session.shop.id]);
      const gate = await visitGate(input.session.shop.id, tx);
      if (!gate.ok) return { ok: false, paused: gate.error };

      const redeemed = await redeemPointsCard(card.serial, now, tx);
      if (!redeemed) return { ok: false, paused: null };
      await recordRedemption(
        {
          shopId: input.session.shop.id,
          serial: redeemed.serial,
          reward: card.content.reward,
          stamps: target,
          staffId: input.session.staff.id,
          now,
          detail: { kind: "points", points: target },
        },
        tx,
      );
      return { ok: true, card: redeemed };
    });
  } catch {
    await logEvent("redeem", "The points reward could not be saved", card.serial);
    return { ...fail("Could not redeem the points reward. Try again."), member: view(card, false) };
  }
  if (!outcome.ok) {
    if (outcome.paused) return fail(outcome.paused);
    const fresh = (await getCard(card.serial)) ?? card;
    return { ...fail("Could not redeem the points reward."), member: view(fresh, false) };
  }
  const updated = outcome.card;

  const pass = await renderPass(updated.serial, input.baseUrl);
  const report = pass ? await pushPassUpdate(updated.serial, pass.passTypeId) : null;

  const left = Math.max(0, updated.content.points ?? 0);
  await logEvent(
    "redeem",
    `${input.session.staff.name} redeemed ${card.content.reward} for ${updated.content.memberName} · ${left} points left`,
    updated.serial,
  );

  await emitShopWebhook(input.session.shop, "reward.redeemed", {
    serial: updated.serial,
    memberCode: updated.member_code ?? updated.content.memberCode,
    memberName: updated.content.memberName,
    reward: card.content.reward,
    kind: "points",
  });

  const note =
    left > 0
      ? `Reward handed over. ${left} points are still on the card.`
      : "Reward handed over. The points start again at 0.";
  return done(updated, note, pushLine(report));
}

/** Verify the code and show a wallet card. Nothing is written. */
export async function openWalletCard(input: {
  session: StaffSession;
  memberCode: string;
  code: string;
  baseUrl: string;
}): Promise<CounterState> {
  const memberCode = normaliseMemberCode(input.memberCode);
  if (memberCode.length < 4) return fail("Enter the member code from the card.");

  const card = await findCardByMemberCode(input.session.shop.id, memberCode);
  if (!card) return fail(`No card ${memberCode} in this shop.`);
  if (!["prepaid", "membership", "pack"].includes(card.card_type)) {
    return { ...fail("This card uses the normal visit button."), member: view(card, false) };
  }
  if (!card.code_secret) return fail("This card has no code secret. Rebuild the demo data.");

  const check = checkCode({
    secret: card.code_secret,
    serial: card.serial,
    code: input.code,
    lastStep: card.last_step,
  });
  if (!check.ok) {
    return {
      ...fail(
        check.reason === "used"
          ? "That code was already used. Ask for a fresh code."
          : "That code is wrong or expired. Ask the member to refresh it.",
      ),
      member: view(card, false),
    };
  }

  const face = view(card).face;
  const toGo = face.toGo.replace(/\.+$/, "");
  const note =
    card.card_type === "prepaid"
      ? `Balance ${face.value}. Top up or charge below.`
      : card.card_type === "membership"
        ? `${face.value} of ${face.visitsPerPeriod ?? 0} visits left. ${toGo}.`
        : `${face.value} of ${face.packVisits ?? 0} visits left. ${toGo}.`;
  return done(card, note);
}

/** A membership check-in or a pack visit. Both use the 20-second code. */
async function useWalletVisit(input: {
  session: StaffSession;
  memberCode: string;
  code: string;
  baseUrl: string;
  card: CardRow;
  locationId?: string | null;
}): Promise<CounterState> {
  const { card } = input;
  const membership = card.card_type === "membership";
  const end = membership ? card.content.periodEndMs ?? 0 : card.content.packEndMs ?? 0;
  const left = card.content.visitsLeft ?? 0;

  if (end <= Date.now()) {
    return {
      ...fail(
        membership
          ? "This membership is not active. Start or renew it below."
          : "This pack is not active or has ended. Sell a new pack below.",
      ),
      member: view(card, false),
    };
  }
  if (left <= 0) {
    return {
      ...fail(
        membership ? "No visits left. Renew the membership below." : "No visits left. Sell a new pack below.",
      ),
      member: view(card, false),
    };
  }
  if (!card.code_secret) return fail("This card has no code secret. Rebuild the demo data.");

  const check = checkCode({
    secret: card.code_secret,
    serial: card.serial,
    code: input.code,
    lastStep: card.last_step,
  });
  if (!check.ok) {
    return {
      ...fail(
        check.reason === "used"
          ? "That code was already used. Ask for a fresh code."
          : "That code is wrong or expired. Ask the member to refresh it.",
      ),
      member: view(card, false),
    };
  }

  const now = Date.now();
  const pg = await db();
  let written: VisitWrite;
  try {
    written = await pg.transaction(async (tx): Promise<VisitWrite> => {
      await tx.query("select id from shops where id = $1 for update", [input.session.shop.id]);
      const gate = await visitGate(input.session.shop.id, tx);
      if (!gate.ok) return { ok: false, paused: gate.error };

      const used = membership
        ? await useMembershipVisit(card.serial, check.step, now, STAMP_WINDOW_MS, tx)
        : await usePackVisit(card.serial, check.step, now, STAMP_WINDOW_MS, tx);
      if (!used) return { ok: false, paused: null };

      await recordStamp(
        {
          shopId: input.session.shop.id,
          serial: used.serial,
          staffId: input.session.staff.id,
          step: check.step,
          code: input.code.replace(/\D/g, ""),
          now,
          locationId: input.locationId,
        },
        tx,
      );
      return { ok: true, card: used };
    });
  } catch {
    await logEvent("visit", "The wallet visit could not be saved", card.serial);
    return fail("Could not save this visit. Try again.");
  }

  if (!written.ok) {
    if (written.paused) return fail(written.paused);
    const fresh = (await getCard(card.serial)) ?? card;
    const freshEnd = membership ? fresh.content.periodEndMs ?? 0 : fresh.content.packEndMs ?? 0;
    return {
      ...fail(
        fresh.last_step >= check.step
          ? "That code was already used. Ask for a fresh code."
          : freshEnd <= now
            ? "This card has ended. Start a new one below."
            : "No visits left. Add a new one below.",
      ),
      member: view(fresh, false),
    };
  }

  const updated = written.card;
  const pass = await renderPass(updated.serial, input.baseUrl);
  const report = pass ? await pushPassUpdate(updated.serial, pass.passTypeId) : null;
  const face = view(updated).face;

  await logEvent(
    membership ? "membership" : "pack",
    `${input.session.staff.name} used one visit for ${input.memberCode} · ${face.value} left`,
    updated.serial,
  );

  return done(updated, `One visit used. ${face.value} of ${face.visitsPerPeriod ?? face.packVisits ?? 0} left.`, pushLine(report));
}

export type WalletIntent = "topup" | "charge" | "renew" | "sellpack" | "usevisit";

/** Staff actions on a prepaid, membership or pack card. The staff is trusted. */
export async function runWalletAction(input: {
  session: StaffSession;
  serial: string;
  intent: WalletIntent;
  amountText: string;
  baseUrl: string;
  requestKey?: string;
}): Promise<CounterState> {
  const card = await getCard(input.serial);
  if (!card || card.shop_id !== input.session.shop.id) return fail("Card not found in this shop.");

  const rawKey = input.requestKey?.trim() ?? "";
  const requestKey =
    rawKey.length >= 8 && rawKey.length <= 120
      ? `${input.session.shop.id}:${input.serial}:${input.intent}:${rawKey}`
      : "";

  const now = Date.now();
  const pg = await db();

  type WalletTxResult =
    | { kind: "ok"; card: CardRow; note: string }
    | { kind: "replay"; state: CounterState }
    | { kind: "err"; error: string; freshCard?: CardRow };

  const txOutcome = await pg.transaction(async (tx): Promise<WalletTxResult> => {
    if (requestKey) {
      const claim = await tx.query<{ request_key: string }>(
        `insert into wallet_requests (request_key, shop_id, card_serial, intent, created_ms)
         values ($1, $2, $3, $4, $5)
         on conflict (request_key) do nothing
         returning request_key`,
        [requestKey, input.session.shop.id, card.serial, input.intent, now],
      );
      if (claim.rows.length === 0) {
        const existing = await tx.query<{ response: CounterState | null }>(
          "select response from wallet_requests where request_key = $1",
          [requestKey],
        );
        const saved = existing.rows[0]?.response;
        if (saved) return { kind: "replay", state: saved };
        return { kind: "err", error: "This action is already being processed." };
      }
    }

    // Serialize concurrent taps against this shop & card inside the transaction.
    await tx.query("select id from shops where id = $1 for update", [input.session.shop.id]);
    const latestRes = await tx.query<CardRow>("select * from cards where serial = $1 for update", [card.serial]);
    const current = latestRes.rows[0];
    if (!current || current.shop_id !== input.session.shop.id) {
      return { kind: "err", error: "Card not found in this shop." };
    }

    let updated: CardRow | null = null;
    let note = "";

    if (input.intent === "usevisit") {
      const gate = await visitGate(input.session.shop.id, tx);
      if (!gate.ok) return { kind: "err", error: gate.error, freshCard: current };

      const membership = current.card_type === "membership";
      const pack = current.card_type === "pack";
      if (!membership && !pack) {
        return { kind: "err", error: "This card has no visits to use.", freshCard: current };
      }
      const end = membership ? current.content.periodEndMs ?? 0 : current.content.packEndMs ?? 0;
      if (end <= now) {
        return {
          kind: "err",
          error: membership ? "Start the membership below." : "Sell a new pack below.",
          freshCard: current,
        };
      }
      if ((current.content.visitsLeft ?? 0) <= 0) {
        return {
          kind: "err",
          error: membership ? "No visits left. Renew below." : "No visits left. Sell a new pack below.",
          freshCard: current,
        };
      }

      const used = membership
        ? await useMembershipVisit(current.serial, 0, now, 0, tx)
        : await usePackVisit(current.serial, 0, now, 0, tx);
      if (!used) {
        return { kind: "err", error: "Could not use this visit.", freshCard: current };
      }
      await recordStamp(
        {
          shopId: input.session.shop.id,
          serial: used.serial,
          staffId: input.session.staff.id,
          step: 0,
          code: membership ? "membership" : "pack",
          now,
        },
        tx,
      );
      updated = used;
      note = `One visit used. ${updated.content.visitsLeft ?? 0} left.`;
    } else if (input.intent === "topup") {
      if (!prepaidEnabled()) {
        return { kind: "err", error: PREPAID_OFF_MESSAGE, freshCard: current };
      }
      if (current.card_type !== "prepaid") {
        return { kind: "err", error: "This card is not a prepaid card.", freshCard: current };
      }
      const amount = centsFromText(input.amountText);
      if (amount === null || amount < 100 || amount > 50_000) {
        return {
          kind: "err",
          error: `Top up between ${money(100)} and ${money(50_000)}.`,
          freshCard: current,
        };
      }
      const percent = Math.max(0, Math.min(50, current.content.bonusPercent ?? 0));
      const bonus = Math.round((amount * percent) / 100);
      updated = await topUpCard(current.serial, amount, bonus, now, tx);
      if (!updated) {
        return { kind: "err", error: "Could not save this top-up.", freshCard: current };
      }
      note = `Topped up ${money(amount)}${bonus > 0 ? ` + ${money(bonus)} bonus` : ""}. New balance ${money(
        updated.content.balanceCents ?? 0,
      )}.`;
    } else if (input.intent === "charge") {
      if (current.card_type !== "prepaid") {
        return { kind: "err", error: "This card is not a prepaid card.", freshCard: current };
      }
      const amount = centsFromText(input.amountText);
      if (amount === null || amount < 1) {
        return { kind: "err", error: "Enter the amount to charge.", freshCard: current };
      }
      const balance = current.content.balanceCents ?? 0;
      if (amount > balance) {
        return { kind: "err", error: `The balance is ${money(balance)}.`, freshCard: current };
      }
      const gate = await visitGate(input.session.shop.id, tx);
      if (!gate.ok) return { kind: "err", error: gate.error, freshCard: current };

      const charged = await chargePrepaidCard(current.serial, amount, now, tx);
      if (!charged) {
        return { kind: "err", error: "Could not charge the balance.", freshCard: current };
      }
      await recordStamp(
        {
          shopId: input.session.shop.id,
          serial: charged.serial,
          staffId: input.session.staff.id,
          step: 0,
          code: "prepaid",
          now,
        },
        tx,
      );
      updated = charged;
      note = `Charged ${money(amount)}. ${money(updated.content.balanceCents ?? 0)} left.`;
    } else if (input.intent === "renew") {
      if (current.card_type !== "membership") {
        return { kind: "err", error: "This card is not a membership.", freshCard: current };
      }
      const plan = membershipPlan(input.session.shop);
      const started = await activateMembership(
        current.serial,
        plan.visitsPerPeriod,
        plan.days,
        plan.priceCents,
        plan.period,
        now,
        tx,
      );
      if (!started) {
        return { kind: "err", error: "Could not start the membership.", freshCard: current };
      }
      await recordRedemption(
        {
          shopId: input.session.shop.id,
          serial: started.serial,
          reward: current.content.membershipName ?? current.content.reward,
          stamps: 0,
          staffId: input.session.staff.id,
          now,
          detail: { kind: "membership", priceCents: plan.priceCents, visits: plan.visitsPerPeriod },
        },
        tx,
      );
      updated = started;
      note = `Membership ${current.content.periodEndMs && current.content.periodEndMs > now ? "renewed" : "started"}. ${updated.content.visitsLeft ?? plan.visitsPerPeriod} visits left.`;
    } else {
      if (current.card_type !== "pack") {
        return { kind: "err", error: "This card is not a visit pack.", freshCard: current };
      }
      const plan = packPlan(input.session.shop);
      const sold = await sellPack(current.serial, plan.visits, plan.validDays, plan.priceCents, now, tx);
      if (!sold) {
        return { kind: "err", error: "Could not sell the pack.", freshCard: current };
      }
      await recordRedemption(
        {
          shopId: input.session.shop.id,
          serial: sold.serial,
          reward: current.content.packName ?? current.content.reward,
          stamps: 0,
          staffId: input.session.staff.id,
          now,
          detail: { kind: "pack", priceCents: plan.priceCents, visits: plan.visits },
        },
        tx,
      );
      updated = sold;
      note = `Pack sold. ${plan.visits} visits, valid ${plan.validDays} days.`;
    }

    const resultState = done(updated, note, "");
    if (requestKey) {
      await tx.query(
        "update wallet_requests set response = $2::jsonb where request_key = $1",
        [requestKey, JSON.stringify(resultState)],
      );
      if (Math.random() < 0.02) {
        await tx.query("delete from wallet_requests where created_ms < $1", [now - 7 * 86_400_000]);
      }
    }
    return { kind: "ok", card: updated, note };
  });

  if (txOutcome.kind === "replay") {
    return txOutcome.state;
  }
  if (txOutcome.kind === "err") {
    return {
      ...fail(txOutcome.error),
      ...(txOutcome.freshCard ? { member: view(txOutcome.freshCard, false) } : {}),
    };
  }

  const updated = txOutcome.card;
  const pass = await renderPass(updated.serial, input.baseUrl);
  const report = pass ? await pushPassUpdate(updated.serial, pass.passTypeId) : null;
  await logEvent(input.intent, `${input.session.staff.name}: ${txOutcome.note}`, updated.serial);
  return done(updated, txOutcome.note, pushLine(report));
}

export async function redeemReward(input: {
  session: StaffSession;
  serial: string;
  baseUrl: string;
}): Promise<CounterState> {
  const card = await getCard(input.serial);
  if (!card || card.shop_id !== input.session.shop.id) return fail("Card not found in this shop.");

  if (card.card_type === "points") {
    return redeemPointsReward({ session: input.session, card, baseUrl: input.baseUrl });
  }

  if (card.card_type === "spin") {
    const total = Math.max(1, card.content.stampsNeeded);
    if (card.content.stamps < total) {
      return { ...fail("This card is not full yet."), member: view(card, false) };
    }
    if (!card.content.spinPrize) {
      return {
        ...fail("The member must spin the wheel first. Open their card to spin."),
        member: view(card, false),
      };
    }
    const prize = card.content.spinPrize;
    const now = Date.now();
    const pg = await db();
    let outcome: VisitWrite;
    try {
      outcome = await pg.transaction(async (tx): Promise<VisitWrite> => {
        await tx.query("select id from shops where id = $1 for update", [input.session.shop.id]);
        const gate = await visitGate(input.session.shop.id, tx);
        if (!gate.ok) return { ok: false, paused: gate.error };

        const redeemed = await redeemSpinCard(card.serial, now, tx);
        if (!redeemed) return { ok: false, paused: null };
        await recordRedemption(
          {
            shopId: input.session.shop.id,
            serial: redeemed.serial,
            reward: prize,
            stamps: total,
            staffId: input.session.staff.id,
            now,
            detail: { kind: "spin", prize },
          },
          tx,
        );
        return { ok: true, card: redeemed };
      });
    } catch {
      await logEvent("redeem", "The spin prize could not be saved", card.serial);
      return { ...fail("Could not redeem the prize. Try again."), member: view(card, false) };
    }
    if (!outcome.ok) {
      return outcome.paused
        ? fail(outcome.paused)
        : { ...fail("Could not redeem the prize."), member: view(card, false) };
    }
    const updated = outcome.card;

    const pass = await renderPass(updated.serial, input.baseUrl);
    const report = pass ? await pushPassUpdate(updated.serial, pass.passTypeId) : null;
    await logEvent(
      "redeem",
      `${input.session.staff.name} handed over ${prize} to ${updated.content.memberName}`,
      updated.serial,
    );
    await emitShopWebhook(input.session.shop, "reward.redeemed", {
      serial: updated.serial,
      memberCode: updated.member_code ?? updated.content.memberCode,
      memberName: updated.content.memberName,
      reward: prize,
      kind: "spin",
    });
    return done(updated, `${prize} handed over. The card starts again at 0 of ${total}.`, pushLine(report));
  }

  if (card.card_type !== "stamps") {
    return { ...fail("This card has no reward to redeem."), member: view(card, false) };
  }

  const total = Math.max(1, card.content.stampsNeeded);
  if (card.content.stamps < total) {
    return { ...fail("This card is not ready for a reward yet."), member: view(card, false) };
  }

  const now = Date.now();
  const pg = await db();
  let outcome: VisitWrite;
  try {
    outcome = await pg.transaction(async (tx): Promise<VisitWrite> => {
      await tx.query("select id from shops where id = $1 for update", [input.session.shop.id]);
      const gate = await visitGate(input.session.shop.id, tx);
      if (!gate.ok) return { ok: false, paused: gate.error };

      const redeemed = await redeemCard(card.serial, now, tx);
      if (!redeemed) return { ok: false, paused: null };
      await recordRedemption(
        {
          shopId: input.session.shop.id,
          serial: redeemed.serial,
          reward: card.content.reward,
          stamps: total,
          staffId: input.session.staff.id,
          now,
        },
        tx,
      );
      return { ok: true, card: redeemed };
    });
  } catch {
    await logEvent("redeem", "The reward could not be saved", card.serial);
    return fail("Could not redeem the reward. Try again.");
  }
  if (!outcome.ok) {
    return outcome.paused ? fail(outcome.paused) : fail("Could not redeem the reward.");
  }
  let updated = outcome.card;

  // A full card may have blocked a referral. Redeeming makes room, so retry.
  try {
    updated = (await settleFor(input.session.shop, updated.serial, input.baseUrl, now)) ?? updated;
  } catch {
    // The redeem stands even when a referral retry fails.
  }

  const pass = await renderPass(updated.serial, input.baseUrl);
  const report = pass ? await pushPassUpdate(updated.serial, pass.passTypeId) : null;

  await logEvent(
    "redeem",
    `${input.session.staff.name} redeemed ${card.content.reward} for ${updated.content.memberName}`,
    updated.serial,
  );

  await emitShopWebhook(input.session.shop, "reward.redeemed", {
    serial: updated.serial,
    memberCode: updated.member_code ?? updated.content.memberCode,
    memberName: updated.content.memberName,
    reward: card.content.reward,
    kind: "stamps",
  });

  const note =
    updated.content.stamps > 0
      ? `Reward handed over. ${updated.content.stamps} referral stamp(s) are already on the card.`
      : `Reward handed over. The card starts again at 0 of ${total}.`;
  return done(updated, note, pushLine(report));
}

/**
 * Shop settings changed: copy them into every card, rebuild each pass and
 * push. One shop is small in Phase 2, so a loop is fine. Move it to a queue
 * when a shop has thousands of cards.
 */
export async function applyShopChange(
  shop: Shop,
  locations: ShopLocation[],
  baseUrl: string,
): Promise<{ cards: number; pushed: number }> {
  const serials = await syncShopToCards(shop, locations);
  let pushed = 0;

  for (const serial of serials) {
    const pass = await renderPass(serial, baseUrl);
    if (!pass) continue;
    const report = await pushPassUpdate(serial, pass.passTypeId);
    pushed += report.pushed;
  }

  await logEvent("shop", `Shop settings saved · ${serials.length} pass(es) rebuilt`);
  return { cards: serials.length, pushed };
}
