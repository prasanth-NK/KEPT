import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { renderPass } from "@/lib/pass/service";
import type { CardRow } from "@/lib/pass/types";
import { addBonusStampsWith, getCard, logEvent } from "@/lib/repo";
import { getShop, newMemberCode, type Shop } from "@/lib/shops";
import { pushPassUpdate } from "@/lib/wallet/push";

export type ReferralSummary = {
  code: string;
  rewarded: number;
  stamps: number;
};

type ReferralRow = {
  id: string;
  shop_id: string;
  referrer_serial: string;
  referred_serial: string;
  code: string;
  status: "pending" | "rewarded" | "void";
  created_ms: number;
  settled_ms: number | null;
};

function isFull(card: CardRow): boolean {
  return card.content.stamps >= card.content.stampsNeeded;
}

function noteFor(stamps: number): string {
  return stamps === 1
    ? "A friend joined. One stamp is on us."
    : `A friend joined. ${stamps} stamps are on us.`;
}

function welcomeNoteFor(stamps: number): string {
  return stamps === 1
    ? "Welcome bonus from a friend. One stamp is on us."
    : `Welcome bonus from a friend. ${stamps} stamps are on us.`;
}

export async function referralCodeFor(serial: string): Promise<string | null> {
  const pg = await db();
  const found = await pg.query<{ referral_code: string | null; shop_id: string | null }>(
    "select referral_code, shop_id from cards where serial = $1",
    [serial],
  );
  const card = found.rows[0];
  if (!card) return null;
  if (card.referral_code) return card.referral_code;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = newMemberCode();
    try {
      const res = await pg.query<{ referral_code: string }>(
        `update cards
            set referral_code = $2
          where serial = $1
            and referral_code is null
            and not exists (
              select 1 from cards c2 where c2.shop_id = $3 and c2.referral_code = $2
            )
          returning referral_code`,
        [serial, code, card.shop_id],
      );
      if (res.rows[0]) return res.rows[0].referral_code;
    } catch {
      // A race on the unique index. Try another code.
    }

    const again = await pg.query<{ referral_code: string | null }>(
      "select referral_code from cards where serial = $1",
      [serial],
    );
    if (again.rows[0]?.referral_code) return again.rows[0].referral_code;
  }
  return null;
}

export async function referralSummary(serial: string): Promise<ReferralSummary | null> {
  const card = await getCard(serial);
  if (!card?.shop_id) return null;
  const shop = await getShop(card.shop_id);
  if (!shop) return null;
  const code = await referralCodeFor(serial);
  if (!code) return null;

  const pg = await db();
  const res = await pg.query<{ n: number }>(
    "select count(*)::int as n from referrals where referrer_serial = $1 and status = 'rewarded'",
    [serial],
  );
  return { code, rewarded: Number(res.rows[0]?.n ?? 0), stamps: shop.referral_stamps };
}

export async function findReferrer(shopId: string, code: string): Promise<CardRow | null> {
  const pg = await db();
  const res = await pg.query<CardRow>(
    "select * from cards where shop_id = $1 and referral_code = $2",
    [shopId, code],
  );
  return res.rows[0] ?? null;
}

export async function addPendingReferral(input: {
  shop: Shop;
  referrer: CardRow;
  referred: CardRow;
  code: string;
  now: number;
}): Promise<boolean> {
  if (input.shop.referral_stamps <= 0) return false;
  const pg = await db();
  const res = await pg.query<{ id: string }>(
    `insert into referrals (id, shop_id, referrer_serial, referred_serial, code, status, created_ms)
     values ($1, $2, $3, $4, $5, 'pending', $6)
     on conflict (referred_serial) do nothing
     returning id`,
    [randomUUID(), input.shop.id, input.referrer.serial, input.referred.serial, input.code, input.now],
  );
  if (!res.rows[0]) return false;
  await logEvent("referral", `${input.referred.content.memberName} joined from ${input.code}`, input.referred.serial);
  return true;
}

/**
 * Pay pending referrals for a card. A full card waits, so a reward is not
 * thrown away. The claim and both stamp updates run in one transaction.
 */
export async function settleFor(
  shop: Shop,
  serial: string,
  baseUrl: string,
  now: number,
): Promise<CardRow | null> {
  const pg = await db();
  const found = await pg.query<ReferralRow>(
    `select * from referrals
      where shop_id = $2 and status = 'pending'
        and (referrer_serial = $1 or referred_serial = $1)
      order by created_ms asc
      limit 5`,
    [serial, shop.id],
  );

  let current = await getCard(serial);

  for (const row of found.rows) {
    if (shop.referral_stamps <= 0) {
      await pg.query("update referrals set status = 'void', settled_ms = $2 where id = $1 and status = 'pending'", [
        row.id,
        now,
      ]);
      continue;
    }

    const referrer = await getCard(row.referrer_serial);
    const referred = await getCard(row.referred_serial);
    if (!referrer || !referred || referrer.shop_id !== shop.id || referred.shop_id !== shop.id) {
      await pg.query("update referrals set status = 'void', settled_ms = $2 where id = $1 and status = 'pending'", [
        row.id,
        now,
      ]);
      continue;
    }
    if (isFull(referrer) || isFull(referred)) continue;

    let awarded = false;
    await pg.transaction(async (tx) => {
      const claim = await tx.query<{ id: string }>(
        "update referrals set status = 'rewarded', settled_ms = $2 where id = $1 and status = 'pending' returning id",
        [row.id, now],
      );
      if (!claim.rows[0]) return;

      await addBonusStampsWith(tx, referrer.serial, shop.referral_stamps, noteFor(shop.referral_stamps), now);
      await addBonusStampsWith(
        tx,
        referred.serial,
        shop.referral_stamps,
        welcomeNoteFor(shop.referral_stamps),
        now,
      );
      awarded = true;
    });

    if (!awarded) continue;

    // The card at the counter is pushed once by the counter. Push the other one.
    const otherSerial = row.referrer_serial === serial ? row.referred_serial : row.referrer_serial;
    const other = await getCard(otherSerial);
    if (other) {
      const pass = await renderPass(other.serial, baseUrl);
      if (pass) await pushPassUpdate(other.serial, pass.passTypeId);
    }

    current = (await getCard(serial)) ?? current;
    await logEvent(
      "referral",
      `Referral paid: ${shop.referral_stamps} stamp(s) each · ${row.code}`,
      serial,
    );
  }

  return current;
}
