import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { serverBaseUrl } from "@/lib/request";
import { logEvent } from "@/lib/repo";
import { getShop, type Shop } from "@/lib/shops";
import { recipients, type Audience } from "./audience";
import { deliverMessage } from "./deliver";
import { nextAllowedTime } from "./quiet";
import { wakeWorker } from "./wake";

export type CampaignStatus = "scheduled" | "sending" | "sent";

export type CampaignRow = {
  id: string;
  shop_id: string;
  text: string;
  audience: string;
  send_at_ms: number;
  status: CampaignStatus;
  created_ms: number;
  sent_ms: number | null;
  sending_ms: number | null;
  next_try_ms: number | null;
  started_ms: number | null;
  staff_id: string | null;
  total: number;
  sent: number;
  skipped: number;
  failed: number;
};

/** The small shape the page and the progress poll use. */
export type CampaignProgress = {
  id: string;
  status: CampaignStatus;
  total: number;
  sent: number;
  skipped: number;
  failed: number;
  sendAtMs: number;
  sentMs: number | null;
  nextTryMs: number | null;
};

/** Three tries in total: the first, then two more. */
const MAX_ATTEMPTS = 3;
const RETRY_FIRST_MS = 30_000;
const RETRY_LATER_MS = 120_000;

function n(value: unknown): number {
  return Number(value ?? 0);
}

export function progressOf(row: CampaignRow): CampaignProgress {
  return {
    id: row.id,
    status: row.status,
    total: n(row.total),
    sent: n(row.sent),
    skipped: n(row.skipped),
    failed: n(row.failed),
    sendAtMs: n(row.send_at_ms),
    sentMs: row.sent_ms === null ? null : n(row.sent_ms),
    nextTryMs: row.next_try_ms === null ? null : n(row.next_try_ms),
  };
}

export async function getCampaign(id: string): Promise<CampaignRow | null> {
  const pg = await db();
  const res = await pg.query<CampaignRow>("select * from campaigns where id = $1", [id]);
  return res.rows[0] ?? null;
}

export async function recentCampaigns(shopId: string, limit = 8): Promise<CampaignRow[]> {
  const pg = await db();
  const res = await pg.query<CampaignRow>(
    "select * from campaigns where shop_id = $1 order by created_ms desc limit $2",
    [shopId, limit],
  );
  return res.rows;
}

export type SendRow = { id: string; kind: string; text: string; sent_ms: number; member_name: string };

/** Every message that reached a card, campaign or automatic. */
export async function recentSends(shopId: string, limit = 8): Promise<SendRow[]> {
  const pg = await db();
  const res = await pg.query<SendRow>(
    `select m.id, m.kind, m.text, m.sent_ms, c.content->>'memberName' as member_name
       from message_sends m
       left join cards c on c.serial = m.serial
      where m.shop_id = $1
      order by m.sent_ms desc
      limit $2`,
    [shopId, limit],
  );
  return res.rows;
}

/** The send that is running now, or waiting for a retry. */
export async function activeCampaign(shopId: string, now = Date.now()): Promise<CampaignRow | null> {
  const pg = await db();
  const res = await pg.query<CampaignRow>(
    `select * from campaigns
      where shop_id = $1
        and (status = 'sending' or (status = 'scheduled' and send_at_ms <= $2))
      order by created_ms desc
      limit 1`,
    [shopId, now],
  );
  return res.rows[0] ?? null;
}

/** One campaign for the progress poll. It must belong to this shop. */
export async function campaignProgress(shopId: string, id: string): Promise<CampaignProgress | null> {
  const campaign = await getCampaign(id);
  if (!campaign || campaign.shop_id !== shopId) return null;
  return progressOf(campaign);
}

/**
 * Queue a campaign and return at once. The worker wakes a moment later, so a
 * send to a big list never holds the request open.
 */
export async function createCampaign(input: {
  shop: Shop;
  text: string;
  audience: Audience;
  sendAt: number;
  staffId: string;
}): Promise<CampaignRow> {
  const pg = await db();
  const id = randomUUID();
  const now = Date.now();
  await pg.query(
    `insert into campaigns (id, shop_id, text, audience, send_at_ms, status, created_ms, staff_id)
     values ($1, $2, $3, $4, $5, 'scheduled', $6, $7)`,
    [id, input.shop.id, input.text, input.audience, input.sendAt, now, input.staffId],
  );

  const campaign = await getCampaign(id);
  if (!campaign) throw new Error("Could not save the message.");

  wakeWorker();
  return campaign;
}

async function markDelivery(
  campaignId: string,
  serial: string,
  status: "sent" | "skipped" | "failed",
  now: number,
  error: string | null = null,
): Promise<void> {
  const pg = await db();
  await pg.query(
    `update campaign_deliveries
        set status = $3, updated_ms = $4, last_error = $5
      where campaign_id = $1 and serial = $2`,
    [campaignId, serial, status, now, error],
  );
}

async function writeProgress(campaignId: string): Promise<void> {
  const pg = await db();
  await pg.query(
    `update campaigns c
        set total = d.total,
            sent = d.sent,
            skipped = d.skipped,
            failed = d.failed,
            sending_ms = $2
       from (
         select count(*)::int as total,
                coalesce(sum(case when status = 'sent' then 1 else 0 end), 0)::int as sent,
                coalesce(sum(case when status = 'skipped' then 1 else 0 end), 0)::int as skipped,
                coalesce(sum(case when status = 'failed' then 1 else 0 end), 0)::int as failed
           from campaign_deliveries
          where campaign_id = $1
       ) d
      where c.id = $1 and c.status = 'sending'`,
    [campaignId, Date.now()],
  );
}

/** Close the campaign with the exact counts from the delivery rows. */
async function settle(campaignId: string): Promise<void> {
  const pg = await db();
  await pg.query(
    `update campaigns c
        set status = 'sent',
            sent_ms = $2,
            sending_ms = null,
            next_try_ms = null,
            total = d.total,
            sent = d.sent,
            skipped = d.skipped,
            failed = d.failed
       from (
         select count(*)::int as total,
                coalesce(sum(case when status = 'sent' then 1 else 0 end), 0)::int as sent,
                coalesce(sum(case when status = 'skipped' then 1 else 0 end), 0)::int as skipped,
                coalesce(sum(case when status = 'failed' then 1 else 0 end), 0)::int as failed
           from campaign_deliveries
          where campaign_id = $1
       ) d
      where c.id = $1`,
    [campaignId, Date.now()],
  );
}

/**
 * Send one campaign, one card at a time. This is safe to call again after a
 * crash: a card that already has a send row is marked done, and only pending
 * or retryable cards are touched.
 */
export async function runCampaign(id: string): Promise<void> {
  const pg = await db();
  const now = Date.now();

  // One claim only. A second worker, or a second tick, does nothing.
  const claimed = await pg.query<{ id: string }>(
    `update campaigns
        set status = 'sending', sending_ms = $2, next_try_ms = null
      where id = $1
        and status = 'scheduled'
        and send_at_ms <= $2
        and coalesce(next_try_ms, 0) <= $2
      returning id`,
    [id, now],
  );
  if (claimed.rows.length === 0) return;

  const campaign = await getCampaign(id);
  if (!campaign) return;

  const shop = await getShop(campaign.shop_id);
  if (!shop) {
    await settle(id);
    return;
  }

  try {
    // A previous worker may have stopped mid-card. A recorded send is done.
    // Any other claim goes back for another try.
    await pg.query(
      `update campaign_deliveries d
          set status = 'sent', updated_ms = $2, last_error = null
        where d.campaign_id = $1
          and d.status <> 'sent'
          and exists (
            select 1 from message_sends m
             where m.campaign_id = $1 and m.serial = d.serial
          )`,
      [id, now],
    );
    await pg.query(
      `update campaign_deliveries
          set status = 'failed', updated_ms = $2,
              last_error = 'The worker stopped before this card finished.'
        where campaign_id = $1 and status = 'sending'`,
      [id, now],
    );

    // Build the list once, so a retry sends to the same people. A card that
    // joins after the send starts does not get an old message.
    if (campaign.started_ms === null) {
      const serials = await recipients(shop.id, campaign.audience as Audience, now);
      if (serials.length > 0) {
        await pg.query(
          `insert into campaign_deliveries (campaign_id, serial, status, attempts, updated_ms)
           select $1, s.serial, 'pending', 0, $3
             from unnest($2::text[]) as s(serial)
           on conflict (campaign_id, serial) do nothing`,
          [id, serials, now],
        );
      }
      await pg.query(
        `update campaigns
            set started_ms = $2,
                total = (select count(*)::int from campaign_deliveries where campaign_id = $1)
          where id = $1`,
        [id, now],
      );
    }

    const baseUrl = serverBaseUrl();
    const work = await pg.query<{ serial: string }>(
      `select serial from campaign_deliveries
        where campaign_id = $1
          and (status = 'pending' or (status = 'failed' and attempts < $2))
        order by serial`,
      [id, MAX_ATTEMPTS],
    );

    let handled = 0;
    let lastWrite = Date.now();

    for (const row of work.rows) {
      // Claim this card. The attempts count only goes up here.
      const claim = await pg.query<{ attempts: number }>(
        `update campaign_deliveries
            set status = 'sending', attempts = attempts + 1, updated_ms = $3
          where campaign_id = $1 and serial = $2
            and (status = 'pending' or (status = 'failed' and attempts < $4))
          returning attempts`,
        [id, row.serial, Date.now(), MAX_ATTEMPTS],
      );
      const attempts = n(claim.rows[0]?.attempts);
      if (attempts === 0) continue;

      try {
        // A crash after the card write can leave the delivery row open while
        // the send row exists. Trust the send row and do not write again.
        const recorded = await pg.query<{ id: string }>(
          "select id from message_sends where campaign_id = $1 and serial = $2 limit 1",
          [id, row.serial],
        );

        if (recorded.rows[0]) {
          await markDelivery(id, row.serial, "sent", Date.now());
        } else {
          const result = await deliverMessage({
            shop,
            serial: row.serial,
            text: campaign.text,
            kind: "campaign",
            campaignId: id,
            baseUrl,
            now: Date.now(),
          });
          if (result === "sent") {
            await markDelivery(id, row.serial, "sent", Date.now());
          } else if (result === "capped") {
            await markDelivery(
              id,
              row.serial,
              "skipped",
              Date.now(),
              "The card reached its weekly message limit.",
            );
          } else if (result === "opted_out") {
            await markDelivery(
              id,
              row.serial,
              "skipped",
              Date.now(),
              "The member has not opted in to marketing messages.",
            );
          } else {
            await markDelivery(
              id,
              row.serial,
              "skipped",
              Date.now(),
              "The card is no longer in this shop.",
            );
          }
        }
      } catch (error) {
        const message = (error instanceof Error ? error.message : "The card did not update.").slice(
          0,
          180,
        );
        await markDelivery(id, row.serial, "failed", Date.now(), message);
      }

      handled += 1;
      if (handled % 5 === 0 || Date.now() - lastWrite > 1500) {
        await writeProgress(id);
        lastWrite = Date.now();
      }
    }

    await writeProgress(id);

    // A stale worker or a lost claim can leave a row open. Never call the
    // campaign done while a card is still pending or in flight.
    const open = await pg.query<{ n: number }>(
      `select count(*)::int as n
         from campaign_deliveries
        where campaign_id = $1 and status in ('pending', 'sending')`,
      [id],
    );
    if (n(open.rows[0]?.n) > 0) {
      const retryAt = nextAllowedTime(Date.now() + RETRY_FIRST_MS, shop.quiet_start, shop.quiet_end, shop.timezone);
      await pg.query(
        `update campaigns
            set status = 'scheduled', sending_ms = null, next_try_ms = $2
          where id = $1 and status = 'sending'`,
        [id, retryAt],
      );
      return;
    }

    const retry = await pg.query<{ attempts: number }>(
      `select max(attempts)::int as attempts
         from campaign_deliveries
        where campaign_id = $1 and status = 'failed' and attempts < $2`,
      [id, MAX_ATTEMPTS],
    );
    const retryAttempts = n(retry.rows[0]?.attempts);

    if (retryAttempts > 0) {
      const delay = retryAttempts > 1 ? RETRY_LATER_MS : RETRY_FIRST_MS;
      const retryAt = nextAllowedTime(Date.now() + delay, shop.quiet_start, shop.quiet_end, shop.timezone);
      await pg.query(
        `update campaigns
            set status = 'scheduled', sending_ms = null, next_try_ms = $2
          where id = $1 and status = 'sending'`,
        [id, retryAt],
      );
      return;
    }

    await settle(id);
    const final = await getCampaign(id);
    if (final) {
      await logEvent("campaign", `Message sent to ${final.sent} of ${final.total} cards`);
    }
  } catch (error) {
    // A database or setup error must not leave the campaign stuck. Put it back
    // in the queue; the next tick tries again.
    await pg.query(
      `update campaigns
          set status = 'scheduled', sending_ms = null, next_try_ms = $2
        where id = $1 and status = 'sending'`,
      [id, Date.now() + RETRY_LATER_MS],
    );
    throw error;
  }
}

/** Process the due queue in one place, so the worker and the test use it. */
export async function runDueCampaigns(now = Date.now()): Promise<number> {
  const due = await dueCampaignIds(now);
  for (const id of due) {
    try {
      await runCampaign(id);
    } catch (error) {
      // One bad campaign must not block the others. It is already back in the
      // queue with a delay by the time runCampaign throws.
      console.error(`campaign ${id}:`, error);
    }
  }
  return due.length;
}

export async function dueCampaignIds(now: number, shopId?: string): Promise<string[]> {
  const pg = await db();
  const res = await pg.query<{ id: string }>(
    `select id from campaigns
      where status = 'scheduled'
        and send_at_ms <= $1
        and coalesce(next_try_ms, 0) <= $1
        and ($2::text is null or shop_id = $2)
      order by coalesce(next_try_ms, send_at_ms) asc
      limit 10`,
    [now, shopId ?? null],
  );
  return res.rows.map((row) => row.id);
}
