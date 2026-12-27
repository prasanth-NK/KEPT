import { randomUUID } from "node:crypto";
import { db, type Queryable } from "./db";
import type { DeliveryKind } from "./messages/deliver";
import { checkCardToken } from "./repo";
import {
  MARKETING_CONSENT,
  MARKETING_OPT_IN_SQL,
  isMarketingOptedIn,
  type MarketingConsentSource,
} from "./marketing-consent-shared";

export {
  MARKETING_CONSENT,
  MARKETING_OPT_IN_SQL,
  isMarketingOptedIn,
  type MarketingConsentSource,
} from "./marketing-consent-shared";

/**
 * Message kinds that require an explicit marketing opt-in.
 * Ordinary stamp, visit, and reward notes are not in this list.
 */
export const MARKETING_CONSENT_REQUIRED_KINDS: readonly DeliveryKind[] = [
  "campaign",
  "birthday",
  "winback",
  "second_visit",
  "review",
] as const;

export function requiresMarketingConsent(kind: DeliveryKind): boolean {
  return MARKETING_CONSENT_REQUIRED_KINDS.includes(kind);
}

/** Fresh database check used at send time so an opt-out takes effect immediately. */
export async function isCardOptedIn(serial: string, q?: Queryable): Promise<boolean> {
  const exec = q ?? (await db());
  const res = await exec.query<{ marketing_opt_in_ms: string | number | null }>(
    "select marketing_opt_in_ms from cards where serial = $1",
    [serial],
  );
  return isMarketingOptedIn(res.rows[0]);
}

/** Opted-in customer count for one shop, using the shared rule. */
export async function optedInCustomerCount(shopId: string): Promise<number> {
  const pg = await db();
  const res = await pg.query<{ n: number }>(
    `select count(*)::int as n from cards where shop_id = $1 and ${MARKETING_OPT_IN_SQL}`,
    [shopId],
  );
  return Number(res.rows[0]?.n ?? 0);
}

export type MarketingConsentEventRow = {
  id: string;
  shop_id: string;
  card_serial: string;
  opted_in: boolean;
  changed_ms: string | number;
  source: MarketingConsentSource;
  wording_version: string;
};

/**
 * Insert a consent history row inside an existing transaction. Call only when
 * the card's opted-in state actually changed (or on initial opt-in at join).
 */
export async function insertMarketingConsentEvent(
  tx: Queryable,
  input: {
    shopId: string;
    cardSerial: string;
    optedIn: boolean;
    changedMs: number;
    source: MarketingConsentSource;
  },
): Promise<void> {
  await tx.query(
    `insert into marketing_consent_events
       (id, shop_id, card_serial, opted_in, changed_ms, source, wording_version)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [
      randomUUID(),
      input.shopId,
      input.cardSerial,
      input.optedIn,
      input.changedMs,
      input.source,
      MARKETING_CONSENT.version,
    ],
  );
}

export type SetMarketingChoiceResult =
  | { ok: true; optedIn: boolean; changed: boolean }
  | { ok: false; error: string };

/**
 * Update a member's marketing choice from their own card page, protected by the
 * card's secret token. Writes the card column and a history row in one
 * transaction, and writes no history row when the choice did not change.
 */
export async function setCardMarketingChoice(input: {
  serial: string;
  token: string;
  optedIn: boolean;
  source: MarketingConsentSource;
  now?: number;
}): Promise<SetMarketingChoiceResult> {
  if (!input.serial || !input.token) {
    return { ok: false, error: "This card link is not valid." };
  }

  const now = input.now ?? Date.now();
  const pg = await db();
  try {
    return await pg.transaction(async (tx) => {
      const found = await tx.query<{
        code_token: string | null;
        shop_id: string | null;
        marketing_opt_in_ms: string | number | null;
      }>(
        "select code_token, shop_id, marketing_opt_in_ms from cards where serial = $1 for update",
        [input.serial],
      );
      const card = found.rows[0];
      if (!card || !card.shop_id || !checkCardToken(card, input.token)) {
        return { ok: false as const, error: "This card could not be updated. Open the link on your card again." };
      }

      const wasOptedIn = isMarketingOptedIn(card);
      if (wasOptedIn === input.optedIn) {
        return { ok: true as const, optedIn: wasOptedIn, changed: false };
      }

      const nextValue = input.optedIn ? now : null;
      await tx.query(
        "update cards set marketing_opt_in_ms = $2 where serial = $1",
        [input.serial, nextValue],
      );
      await insertMarketingConsentEvent(tx, {
        shopId: card.shop_id,
        cardSerial: input.serial,
        optedIn: input.optedIn,
        changedMs: now,
        source: input.source,
      });

      return { ok: true as const, optedIn: input.optedIn, changed: true };
    });
  } catch {
    return { ok: false, error: "Could not save your preference. Try again." };
  }
}
