import { db } from "@/lib/db";
import { runAutomations } from "@/lib/messages/automation";
import {
  dueCampaignIds,
  getCampaign,
  runDueCampaigns,
} from "@/lib/messages/campaigns";
import { wakeMessageWorker } from "@/lib/messages/runner";
import { shopDate } from "@/lib/messages/quiet";
import { allShops } from "@/lib/shops";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dev only: look at the message queue while testing. */
export async function GET(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "not_available" }, { status: 404 });
  }

  const pg = await db();
  const now = Date.now();
  const id = new URL(request.url).searchParams.get("id");

  // A focused look at one send, for the worker check.
  if (id) {
    const campaign = await getCampaign(id);
    if (!campaign) return Response.json({ error: "campaign_not_found" }, { status: 404 });

    const duplicates = await pg.query<{ n: number }>(
      `select count(*)::int as n
         from (
           select serial from message_sends
            where campaign_id = $1
            group by serial
           having count(*) > 1
         ) repeated`,
      [id],
    );
    const sends = await pg.query<{ n: number }>(
      "select count(*)::int as n from message_sends where campaign_id = $1",
      [id],
    );
    const deliveries = await pg.query<{ n: number }>(
      "select count(*)::int as n from campaign_deliveries where campaign_id = $1",
      [id],
    );

    return Response.json({
      now,
      campaign,
      sends: Number(sends.rows[0]?.n ?? 0),
      deliveries: Number(deliveries.rows[0]?.n ?? 0),
      duplicates: Number(duplicates.rows[0]?.n ?? 0),
    });
  }

  const shops = await allShops();
  const campaigns = await pg.query("select * from campaigns order by created_ms desc limit 10");
  const cards = await pg.query(
    `select serial, visits, birthday_month, birthday_day, birthday_year, last_stamp_ms, last_winback_ms,
            (content->>'stamps')::int as stamps, content->>'message' as message,
            content->>'memberName' as name
       from cards order by coalesce(created_ms, updated_ms) desc limit 10`,
  );
  const sends = await pg.query(
    "select kind, serial, text, sent_ms from message_sends order by sent_ms desc limit 10",
  );

  return Response.json({
    now,
    shops: shops.map((shop) => ({
      timezone: shop.timezone,
      today: shopDate(now, shop.timezone),
      quiet: [shop.quiet_start, shop.quiet_end],
    })),
    due: await dueCampaignIds(now),
    campaigns: campaigns.rows,
    cards: cards.rows,
    sends: sends.rows,
  });
}

/**
 * Dev only. With no body, run the automations. With an id, make that campaign
 * due now and wake the worker. It returns before the send finishes, which is
 * the same path a shop uses.
 */
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "not_available" }, { status: 404 });
  }

  let body: { id?: unknown; retry?: unknown; serial?: unknown } = {};
  try {
    body = (await request.json()) as { id?: unknown; retry?: unknown; serial?: unknown };
  } catch {
    // No body keeps the old behaviour: run the automations.
  }

  const id = typeof body.id === "string" ? body.id : "";
  const retry = body.retry === true;
  const serial = typeof body.serial === "string" ? body.serial : "";
  if (!id) {
    const due = await dueCampaignIds(Date.now());
    const result = await runAutomations(Date.now(), undefined, { respectQuietHours: false });
    if (due.length > 0) wakeMessageWorker();
    return Response.json({ ...result, queued: due.length });
  }

  const found = await getCampaign(id);
  if (!found) return Response.json({ error: "campaign_not_found" }, { status: 404 });

  // Dev only: put one delivered card back in the queue. This proves the retry
  // path against the real worker. It deletes that one history row on purpose.
  if (retry) {
    if (found.status !== "sent") {
      return Response.json({ error: "campaign_not_finished" }, { status: 422 });
    }

    const pg = await db();
    const target =
      serial ||
      (
        await pg.query<{ serial: string }>(
          `select serial from campaign_deliveries
            where campaign_id = $1 and status = 'sent'
            order by serial limit 1`,
          [id],
        )
      ).rows[0]?.serial;
    if (!target) return Response.json({ error: "no_sent_card" }, { status: 422 });

    const row = await pg.query<{ serial: string }>(
      `select serial from campaign_deliveries
        where campaign_id = $1 and serial = $2 and status = 'sent'`,
      [id, target],
    );
    if (!row.rows[0]) return Response.json({ error: "card_not_sent" }, { status: 422 });

    const now = Date.now();
    await pg.query("delete from message_sends where campaign_id = $1 and serial = $2", [
      id,
      target,
    ]);
    await pg.query(
      `update campaign_deliveries
          set status = 'failed', attempts = 1, updated_ms = $3,
              last_error = 'Test retry'
        where campaign_id = $1 and serial = $2`,
      [id, target, now],
    );
    await pg.query(
      `update campaigns
          set status = 'scheduled', send_at_ms = $2, next_try_ms = null,
              sending_ms = null, sent_ms = null
        where id = $1`,
      [id, now],
    );
    wakeMessageWorker();
    return Response.json({ retrying: target, campaign: await getCampaign(id) });
  }

  if (found.status === "sent") return Response.json({ campaign: found });

  const dueAt = Date.now();
  const pg = await db();
  await pg.query(
    `update campaigns
        set send_at_ms = $2, next_try_ms = null
      where id = $1 and status = 'scheduled'`,
    [id, dueAt],
  );
  wakeMessageWorker();

  // Return the enqueue result. Do not wait for a second read while the worker
  // is writing: the response must be about the queue, not the send.
  return Response.json({ campaign: { ...found, send_at_ms: dueAt, next_try_ms: null } });
}
