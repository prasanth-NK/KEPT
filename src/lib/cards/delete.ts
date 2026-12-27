import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { checkCardToken } from "@/lib/repo";

export type DeleteCardResult = { ok: true } | { ok: false; error: string };

type TxClient = {
  query: <T extends Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ) => Promise<{ rows: T[] }>;
};

async function deleteCardRows(
  tx: TxClient,
  serial: string,
  shopId: string | null,
  event: { kind: string; message: string },
): Promise<void> {
  // Keep the shop's billed visit count after the card rows are gone. This
  // is not PII: it is only a number for the free meter.
  const billable = await tx.query<{ n: number }>(
    "select count(*)::int as n from stamps where card_serial = $1 and voided_ms is null",
    [serial],
  );
  const deletedVisits = billable.rows[0]?.n ?? 0;

  // Order matters: rows that point at review invites and cards go first.
  await tx.query("delete from reviews where card_serial = $1", [serial]);
  await tx.query("delete from review_invites where card_serial = $1", [serial]);
  await tx.query("delete from referrals where referrer_serial = $1 or referred_serial = $1", [serial]);
  await tx.query("delete from offer_claims where card_serial = $1", [serial]);
  await tx.query("delete from redemptions where card_serial = $1", [serial]);
  await tx.query("delete from stamps where card_serial = $1", [serial]);
  await tx.query("delete from campaign_deliveries where serial = $1", [serial]);
  await tx.query("delete from message_sends where serial = $1", [serial]);
  await tx.query("delete from marketing_consent_events where card_serial = $1", [serial]);
  await tx.query("delete from registrations where card_serial = $1", [serial]);
  await tx.query("delete from rendered where serial = $1", [serial]);
  await tx.query("delete from events where card_serial = $1", [serial]);

  if (deletedVisits > 0 && shopId) {
    await tx.query(
      `insert into visit_tombstones (shop_id, visits, updated_ms)
       values ($1, $2, $3)
       on conflict (shop_id) do update
         set visits = visit_tombstones.visits + excluded.visits,
             updated_ms = excluded.updated_ms`,
      [shopId, deletedVisits, Date.now()],
    );
  }

  const gone = await tx.query("delete from cards where serial = $1 returning serial", [serial]);
  if (!gone.rows.length) throw new Error("card-not-found");

  await tx.query(
    "insert into events (id, kind, message, card_serial, created_ms) values ($1, $2, $3, null, $4)",
    [randomUUID(), event.kind, event.message, Date.now()],
  );
}

/**
 * A member can remove their own card with the token on their card link. The
 * token is the authority, so no login is needed. Every row that belongs to the
 * card is removed in one transaction. The shop and its other cards stay.
 *
 * The old pass URL then returns 404, so an installed pass can no longer read
 * the card. The member should remove the pass from Wallet as well.
 */
export async function deleteCard(serial: string, token: string): Promise<DeleteCardResult> {
  if (!serial || !token) return { ok: false, error: "This card link is not valid." };

  const pg = await db();
  try {
    await pg.transaction(async (tx) => {
      const found = await tx.query<{ code_token: string | null; shop_id: string | null }>(
        "select code_token, shop_id from cards where serial = $1 for update",
        [serial],
      );
      const card = found.rows[0];
      if (!card || !checkCardToken(card, token)) {
        throw new Error("card-not-found");
      }
      await deleteCardRows(tx, serial, card.shop_id, {
        kind: "card_deleted",
        message: "A member deleted their card.",
      });
    });
    return { ok: true };
  } catch (error) {
    if (error instanceof Error && error.message === "card-not-found") {
      return { ok: false, error: "This card could not be deleted. Open the link on your card again." };
    }
    return { ok: false, error: "Could not delete this card. Try again." };
  }
}

/**
 * Remove one customer card and all of its activity for a specific shop. Keeps
 * non-PII visit tombstones intact so free-plan metering stays accurate.
 */
export async function deleteCardByShop(shopId: string, serial: string): Promise<DeleteCardResult> {
  if (!shopId || !serial) return { ok: false, error: "Choose a customer card to delete." };

  const pg = await db();
  try {
    await pg.transaction(async (tx) => {
      const found = await tx.query<{ shop_id: string | null }>(
        "select shop_id from cards where serial = $1 and shop_id = $2 for update",
        [serial, shopId],
      );
      const card = found.rows[0];
      if (!card) throw new Error("card-not-found");
      await deleteCardRows(tx, serial, card.shop_id, {
        kind: "card_deleted_by_shop",
        message: "Shop staff removed a customer card.",
      });
    });
    return { ok: true };
  } catch (error) {
    if (error instanceof Error && error.message === "card-not-found") {
      return { ok: false, error: "That customer card is not in this shop." };
    }
    return { ok: false, error: "Could not delete this customer. Try again." };
  }
}
