import { db } from "@/lib/db";
import { MARKETING_OPT_IN_SQL } from "@/lib/marketing-consent";
import type { Audience } from "./audience-labels";

export { AUDIENCES, audienceLabel, isAudience, type Audience } from "./audience-labels";

/**
 * One filter for the send and the count, so the two cannot drift. Every
 * marketing audience includes only opted-in members via the shared rule.
 * The strings are constants; the only values are bound parameters.
 */
function filterFor(
  shopId: string,
  audience: Audience,
  now: number,
): { where: string; params: (string | number)[] } {
  switch (audience) {
    case "regulars":
      return {
        where: `shop_id = $1 and ${MARKETING_OPT_IN_SQL} and visits >= 4`,
        params: [shopId],
      };
    case "near":
      return {
        where: `shop_id = $1
          and coalesce(card_type, 'stamps') in ('stamps', 'spin')
          and (content->>'stampsNeeded')::int > 0
          and (content->>'stamps')::int >= 0
          and ${MARKETING_OPT_IN_SQL}
          and (content->>'stamps')::int < (content->>'stampsNeeded')::int
          and ((content->>'stampsNeeded')::int - (content->>'stamps')::int) <= 2`,
        params: [shopId],
      };
    case "lapsed":
      return {
        where: `shop_id = $1 and ${MARKETING_OPT_IN_SQL} and coalesce(nullif(last_stamp_ms, 0), created_ms, updated_ms) < $2`,
        params: [shopId, now - 30 * 86_400_000],
      };
    default:
      return { where: `shop_id = $1 and ${MARKETING_OPT_IN_SQL}`, params: [shopId] };
  }
}

export async function recipients(shopId: string, audience: Audience, now: number): Promise<string[]> {
  const pg = await db();
  const filter = filterFor(shopId, audience, now);
  const res = await pg.query<{ serial: string }>(
    `select serial from cards
      where ${filter.where}
      order by coalesce(created_ms, updated_ms) asc`,
    filter.params,
  );
  return res.rows.map((row) => row.serial);
}

/** A cheap check before the send, so an empty group is not a 0-card campaign. */
export async function recipientCount(
  shopId: string,
  audience: Audience,
  now: number,
): Promise<number> {
  const pg = await db();
  const filter = filterFor(shopId, audience, now);
  const res = await pg.query<{ n: number }>(
    `select count(*)::int as n from cards where ${filter.where}`,
    filter.params,
  );
  return Number(res.rows[0]?.n ?? 0);
}
