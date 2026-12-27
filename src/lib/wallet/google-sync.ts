import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import type { CardRow } from "@/lib/pass/types";
import {
  addGoogleAlert,
  buildGooglePayloads,
  getGoogleAccessToken,
  googleConfigured,
  googleIssuerId,
  GOOGLE_MAX_ALERTS_24H,
  patchGoogleObject,
} from "./google";

type SyncJobRow = {
  card_serial: string;
  status: string;
  attempts: number;
  notify: boolean;
  notification_header: string | null;
  notification_body: string | null;
  next_try_ms: number | null;
  sending_ms: number | null;
  last_error: string | null;
  updated_ms: number;
};

export type GoogleSyncTransport = {
  fetchImpl?: typeof fetch;
  issuerId?: string;
  accessToken?: string;
};

export type GoogleSyncOutcome = {
  status: "synced" | "retried" | "failed" | "skipped";
  alertSent: boolean;
  alertCapped: boolean;
  reason?: string;
};

const MAX_SYNC_ATTEMPTS = 4;
const RETRY_DELAYS_MS = [30_000, 120_000, 300_000, 900_000];
const ONE_DAY_MS = 86_400_000;

export async function markGoogleCardSaved(serial: string, now = Date.now()): Promise<void> {
  const pg = await db();
  await pg.query(
    "update cards set google_saved_ms = coalesce(google_saved_ms, $2) where serial = $1",
    [serial, now],
  );
}

export async function googleAlertCount24h(serial: string, now = Date.now()): Promise<number> {
  const pg = await db();
  const res = await pg.query<{ n: number }>(
    `select count(*)::int as n
       from google_wallet_alerts
      where card_serial = $1 and sent_ms > $2`,
    [serial, now - ONE_DAY_MS],
  );
  return Number(res.rows[0]?.n ?? 0);
}

async function runClaimedSync(
  job: SyncJobRow,
  now: number,
  transport: GoogleSyncTransport = {},
): Promise<GoogleSyncOutcome> {
  const pg = await db();
  const cardRes = await pg.query<CardRow>("select * from cards where serial = $1", [job.card_serial]);
  const card = cardRes.rows[0];
  if (!card) {
    await pg.query("delete from google_sync_jobs where card_serial = $1", [job.card_serial]);
    return { status: "skipped", alertSent: false, alertCapped: false, reason: "card_missing" };
  }

  const issuerId = transport.issuerId ?? googleIssuerId();
  if (!issuerId || (!transport.accessToken && !googleConfigured())) {
    await pg.query(
      `update google_sync_jobs
          set status = 'failed', sending_ms = null, next_try_ms = null,
              last_error = 'Google Wallet is not configured.', updated_ms = $2
        where card_serial = $1`,
      [job.card_serial, now],
    );
    return { status: "skipped", alertSent: false, alertCapped: false, reason: "not_configured" };
  }

  let status = 0;
  let errorMessage = "";
  let accessToken: string | null = null;
  try {
    accessToken = transport.accessToken ?? (await getGoogleAccessToken(transport.fetchImpl));
    if (!accessToken) {
      await pg.query(
        `update google_sync_jobs
            set status = 'failed', sending_ms = null, next_try_ms = null,
                last_error = 'Google OAuth credentials unavailable.', updated_ms = $2
          where card_serial = $1`,
        [job.card_serial, now],
      );
      return { status: "skipped", alertSent: false, alertCapped: false, reason: "not_configured" };
    }

    const { obj, loyaltyObject } = buildGooglePayloads(card.serial, card.content, issuerId, null);
    const patchRes = await patchGoogleObject(obj, loyaltyObject, accessToken, transport.fetchImpl);
    status = patchRes.status;
    if (!patchRes.ok) {
      errorMessage = patchRes.error ?? "Google Wallet update failed.";
      throw new Error(errorMessage);
    }

    let alertSent = false;
    let alertCapped = false;
    if (job.notify) {
      const body = (job.notification_body || card.content.message || card.content.note || "").trim();
      const header = (job.notification_header || card.content.shopName || "Card updated").trim();
      if (body) {
        const used24h = await googleAlertCount24h(card.serial, now);
        if (used24h >= GOOGLE_MAX_ALERTS_24H) {
          alertCapped = true;
        } else {
          const msgRes = await addGoogleAlert(obj, header, body, accessToken, transport.fetchImpl);
          if (msgRes.ok) {
            await pg.query(
              "insert into google_wallet_alerts (id, card_serial, sent_ms) values ($1, $2, $3)",
              [randomUUID(), card.serial, now],
            );
            alertSent = true;
          } else if (msgRes.status === 429) {
            alertCapped = true;
          } else if (msgRes.status >= 500) {
            status = msgRes.status;
            errorMessage = msgRes.error ?? "Google Wallet alert failed.";
            throw new Error(errorMessage);
          }
        }
      }
    }

    await pg.query(
      `update cards
          set google_synced_version = greatest(coalesce(google_synced_version, 0), $2)
        where serial = $1`,
      [card.serial, card.version],
    );
    await pg.query(
      `update google_sync_jobs
          set status = 'sent', notify = false, sending_ms = null, next_try_ms = null,
              last_error = null, updated_ms = $2
        where card_serial = $1`,
      [card.serial, now],
    );
    return { status: "synced", alertSent, alertCapped };
  } catch (error) {
    const msg = (errorMessage || (error instanceof Error ? error.message : "Sync failed")).slice(0, 180);
    const permanent = status === 400 || status === 401 || status === 403 || status === 404;
    const attempts = Number(job.attempts);
    if (!permanent && attempts < MAX_SYNC_ATTEMPTS) {
      const delay = RETRY_DELAYS_MS[Math.min(attempts - 1, RETRY_DELAYS_MS.length - 1)] ?? 900_000;
      await pg.query(
        `update google_sync_jobs
            set status = 'pending', sending_ms = null, next_try_ms = $2,
                last_error = $3, updated_ms = $4
          where card_serial = $1`,
        [job.card_serial, now + delay, msg, now],
      );
      return { status: "retried", alertSent: false, alertCapped: false, reason: msg };
    }

    await pg.query(
      `update google_sync_jobs
          set status = 'failed', sending_ms = null, next_try_ms = null,
              last_error = $2, updated_ms = $3
        where card_serial = $1`,
      [job.card_serial, msg, now],
    );
    return { status: "failed", alertSent: false, alertCapped: false, reason: msg };
  }
}

/**
 * Queue a Google Wallet pass sync for a saved card and attempt immediate
 * delivery when Google Wallet credentials (or a test transport) exist.
 */
export async function syncGoogleCardOnUpdate(
  serial: string,
  options: {
    notify?: boolean;
    header?: string;
    body?: string;
    now?: number;
    transport?: GoogleSyncTransport;
  } = {},
): Promise<GoogleSyncOutcome> {
  const now = options.now ?? Date.now();
  const pg = await db();
  const res = await pg.query<CardRow>("select * from cards where serial = $1", [serial]);
  const card = res.rows[0];
  if (!card || !card.google_saved_ms) {
    return { status: "skipped", alertSent: false, alertCapped: false, reason: "not_saved_to_google" };
  }

  if (!options.transport?.accessToken && !googleConfigured()) {
    return { status: "skipped", alertSent: false, alertCapped: false, reason: "not_configured" };
  }

  const notify = options.notify ?? true;
  const header = (options.header ?? card.content.shopName).trim();
  const body = (options.body ?? card.content.message ?? card.content.note ?? "").trim();

  await pg.query(
    `insert into google_sync_jobs
       (card_serial, status, attempts, notify, notification_header, notification_body, next_try_ms, updated_ms)
     values ($1, 'pending', 0, $2, $3, $4, $5, $5)
     on conflict (card_serial) do update
       set status = 'pending',
           attempts = case when google_sync_jobs.status in ('sent', 'failed') then 0 else google_sync_jobs.attempts end,
           notify = (google_sync_jobs.notify and google_sync_jobs.status = 'pending') or excluded.notify,
           notification_header = coalesce(nullif(excluded.notification_header, ''), google_sync_jobs.notification_header),
           notification_body = coalesce(nullif(excluded.notification_body, ''), google_sync_jobs.notification_body),
           next_try_ms = $5,
           sending_ms = null,
           updated_ms = $5`,
    [serial, notify, header || null, body || null, now],
  );

  const claimed = await pg.query<SyncJobRow>(
    `update google_sync_jobs
        set status = 'sending', attempts = attempts + 1, sending_ms = $2, updated_ms = $2
      where card_serial = $1 and status = 'pending'
      returning *`,
    [serial, now],
  );
  if (!claimed.rows[0]) {
    return { status: "retried", alertSent: false, alertCapped: false, reason: "already_in_flight" };
  }

  return runClaimedSync(claimed.rows[0], now, options.transport);
}

/** Claim and retry due Google Wallet card updates. */
export async function runDueGoogleSyncs(
  now = Date.now(),
  transport: GoogleSyncTransport = {},
): Promise<{ synced: number; retried: number; failed: number }> {
  if (!transport.accessToken && !googleConfigured()) {
    return { synced: 0, retried: 0, failed: 0 };
  }

  const pg = await db();
  await pg.query(
    `update google_sync_jobs
        set status = 'pending', sending_ms = null, next_try_ms = $1
      where status = 'sending'
        and (sending_ms is null or sending_ms < $2)`,
    [now, now - 3 * 60_000],
  );

  const due = await pg.query<{ card_serial: string }>(
    `select card_serial
       from google_sync_jobs
      where status = 'pending'
        and coalesce(next_try_ms, updated_ms) <= $1
      order by coalesce(next_try_ms, updated_ms) asc
      limit 20`,
    [now],
  );

  let synced = 0;
  let retried = 0;
  let failed = 0;

  for (const row of due.rows) {
    const claimed = await pg.query<SyncJobRow>(
      `update google_sync_jobs
          set status = 'sending', attempts = attempts + 1, sending_ms = $2, updated_ms = $2
        where card_serial = $1 and status = 'pending'
        returning *`,
      [row.card_serial, now],
    );
    if (!claimed.rows[0]) continue;
    const outcome = await runClaimedSync(claimed.rows[0], now, transport);
    if (outcome.status === "synced") synced += 1;
    else if (outcome.status === "retried") retried += 1;
    else if (outcome.status === "failed") failed += 1;
  }

  return { synced, retried, failed };
}
