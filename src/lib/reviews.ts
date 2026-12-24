import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { isCardOptedIn, requiresMarketingConsent } from "@/lib/marketing-consent";
import { recordMessage } from "@/lib/messages/deliver";
import type { CardRow } from "@/lib/pass/types";
import { logEvent, setCardMessage } from "@/lib/repo";
import type { Shop } from "@/lib/shops";
import { newToken } from "./growth/tokens";

const COOLDOWN_MS = 90 * 86_400_000;
const INVITE_MS = 30 * 86_400_000;

type InviteRow = {
  id: string;
  shop_id: string;
  card_serial: string;
  token: string;
  visits: number;
  created_ms: number;
  expires_ms: number;
  used_ms: number | null;
};

export type InviteView = {
  id: string;
  token: string;
  shopId: string;
  shopName: string;
  memberName: string;
  googleReviewUrl: string | null;
  expiresMs: number;
  usedMs: number | null;
  rating: number | null;
  googleClicked: boolean;
};

export type ReviewView = {
  id: string;
  rating: number;
  comment: string | null;
  createdMs: number;
  memberName: string;
  memberCode: string;
};

export type SubmitResult = { ok: true; rating: number } | { ok: false; error: string };

/**
 * Ask for a private rating after enough visits. This writes the card message
 * but does not build or push the pass: the counter does that once.
 */
export async function maybeAskForReview(
  shop: Shop,
  card: CardRow,
  baseUrl: string,
  now: number,
): Promise<boolean> {
  if (!shop.google_review_url) return false;
  // A coupon card has one visit. That visit is enough to ask for a rating.
  const coupon = card.card_type === "coupon";
  const threshold = coupon ? 1 : shop.review_after_visits;
  if (!Number.isInteger(threshold) || threshold < (coupon ? 1 : 2)) return false;
  if (card.visits < threshold) return false;
  if (requiresMarketingConsent("review") && !(await isCardOptedIn(card.serial))) return false;

  const pg = await db();
  const recent = await pg.query<{ n: number }>(
    `select (
        (select count(*) from review_invites where card_serial = $1 and created_ms > $2)
        + (select count(*) from reviews where card_serial = $1 and created_ms > $2)
      )::int as n`,
    [card.serial, now - COOLDOWN_MS],
  );
  if (Number(recent.rows[0]?.n ?? 0) > 0) return false;

  const id = randomUUID();
  const token = newToken();
  await pg.query(
    `insert into review_invites (id, shop_id, card_serial, token, visits, created_ms, expires_ms)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [id, shop.id, card.serial, token, card.visits, now, now + INVITE_MS],
  );

  const text = `How was your visit? Rate it in 20 seconds: ${baseUrl}/rate/${id}/${token}`;
  await setCardMessage(card.serial, text, now);
  await recordMessage({ shopId: shop.id, serial: card.serial, kind: "review", text, now });
  await logEvent("review", `Rating invite sent to ${card.content.memberName}`, card.serial);
  return true;
}

export async function getInvite(id: string, token: string): Promise<InviteView | null> {
  if (!id || !token) return null;
  const pg = await db();
  const res = await pg.query<{
    id: string;
    shop_id: string;
    shop_name: string;
    member_name: string | null;
    google_review_url: string | null;
    expires_ms: number;
    used_ms: number | null;
    rating: number | null;
    google_clicked_ms: number | null;
  }>(
    `select i.id,
            i.shop_id,
            s.name as shop_name,
            c.content->>'memberName' as member_name,
            s.google_review_url,
            i.expires_ms,
            i.used_ms,
            r.rating,
            r.google_clicked_ms
       from review_invites i
       join shops s on s.id = i.shop_id
       join cards c on c.serial = i.card_serial
       left join reviews r on r.invite_id = i.id
      where i.id = $1 and i.token = $2`,
    [id, token],
  );
  const row = res.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    token,
    shopId: row.shop_id,
    shopName: row.shop_name,
    memberName: row.member_name ?? "friend",
    googleReviewUrl: row.google_review_url,
    expiresMs: row.expires_ms,
    usedMs: row.used_ms,
    rating: row.rating,
    googleClicked: Boolean(row.google_clicked_ms),
  };
}

export async function submitReview(input: {
  id: string;
  token: string;
  rating: number;
  comment: string;
  now: number;
}): Promise<SubmitResult> {
  const rating = Number(input.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { ok: false, error: "Pick a rating from 1 to 5 stars." };
  }
  const comment = input.comment
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .trim()
    .slice(0, 500);

  const pg = await db();
  let result: SubmitResult = { ok: false, error: "This rating link is not valid." };

  try {
    await pg.transaction(async (tx) => {
      const found = await tx.query<InviteRow>(
        "select * from review_invites where id = $1 and token = $2",
        [input.id, input.token],
      );
      const invite = found.rows[0];
      if (!invite) return;
      if (invite.used_ms) {
        result = { ok: false, error: "You already rated this visit." };
        return;
      }
      if (invite.expires_ms <= input.now) {
        result = { ok: false, error: "This rating link has expired." };
        return;
      }

      const claimed = await tx.query<{ id: string }>(
        "update review_invites set used_ms = $2 where id = $1 and used_ms is null returning id",
        [input.id, input.now],
      );
      if (!claimed.rows[0]) {
        result = { ok: false, error: "You already rated this visit." };
        return;
      }

      await tx.query(
        `insert into reviews (id, shop_id, card_serial, invite_id, rating, comment, google_clicked_ms, created_ms)
         values ($1, $2, $3, $4, $5, $6, null, $7)`,
        [randomUUID(), invite.shop_id, invite.card_serial, invite.id, rating, comment || null, input.now],
      );
      result = { ok: true, rating };
    });
  } catch {
    result = { ok: false, error: "Could not save the rating. Try again." };
  }

  if (result.ok) {
    await logEvent("review", `Rating ${rating} of 5 left at ${input.id}`);
  }
  return result;
}

export async function markGoogleClick(input: { id: string; token: string; now: number }): Promise<boolean> {
  const pg = await db();
  const res = await pg.query<{ id: string }>(
    `update reviews
        set google_clicked_ms = coalesce(google_clicked_ms, $3)
      where invite_id = $1
        and rating >= 4
        and exists (select 1 from review_invites i where i.id = $1 and i.token = $2)
      returning id`,
    [input.id, input.token, input.now],
  );
  return Boolean(res.rows[0]);
}

export async function latestOpenInvite(
  serial: string,
  now: number,
): Promise<{ id: string; token: string } | null> {
  const pg = await db();
  const res = await pg.query<{ id: string; token: string }>(
    `select id, token from review_invites
      where card_serial = $1 and used_ms is null and expires_ms > $2
      order by created_ms desc limit 1`,
    [serial, now],
  );
  return res.rows[0] ?? null;
}

export async function listReviews(shopId: string, limit = 30): Promise<ReviewView[]> {
  const pg = await db();
  const res = await pg.query<ReviewView>(
    `select r.id,
            r.rating,
            r.comment,
            r.created_ms as "createdMs",
            coalesce(c.content->>'memberName', 'Member') as "memberName",
            coalesce(c.member_code, '') as "memberCode"
       from reviews r
       join cards c on c.serial = r.card_serial
      where r.shop_id = $1
      order by r.created_ms desc
      limit $2`,
    [shopId, limit],
  );
  return res.rows;
}

export async function reviewSummary(shopId: string): Promise<{ count: number; average: number }> {
  const pg = await db();
  const res = await pg.query<{ count: number; average: number }>(
    "select count(*)::int as count, coalesce(avg(rating), 0)::float as average from reviews where shop_id = $1",
    [shopId],
  );
  return {
    count: Number(res.rows[0]?.count ?? 0),
    average: Number(res.rows[0]?.average ?? 0),
  };
}
