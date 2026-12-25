import { db } from "@/lib/db";
import { cleanupDesignRequests } from "@/lib/design-request";
import { runDueGoogleSyncs } from "@/lib/wallet/google-sync";
import { runDueCampaigns } from "./campaigns";
import { runAutomations } from "./automation";
import { setWorkerWake } from "./wake";

const state = globalThis as unknown as {
  __keptMessageRunner?: boolean;
  __keptMessageBusy?: boolean;
  __keptWakeQueued?: boolean;
  __keptWakePending?: boolean;
  __keptDesignCleanupMs?: number;
};

/**
 * Start a check soon, without waiting for the one-minute timer. A send now
 * returns to the shop at once and this runs after the response.
 */
export function wakeMessageWorker() {
  if (state.__keptWakeQueued) return;
  state.__keptWakeQueued = true;
  const timer = setTimeout(() => {
    state.__keptWakeQueued = false;
    void tick();
  }, 10);
  timer.unref?.();
}

async function tick() {
  if (state.__keptMessageBusy) {
    state.__keptWakePending = true;
    return;
  }
  state.__keptMessageBusy = true;
  try {
    const pg = await db();

    // A crashed send must not stay stuck. The worker keeps this fresh every
    // few cards, so three minutes without a beat means it is gone.
    await pg.query(
      `update campaigns
          set status = 'scheduled', sending_ms = null, next_try_ms = null
        where status = 'sending'
          and (sending_ms is null or sending_ms < $1)`,
      [Date.now() - 3 * 60_000],
    );

    // Promotions go first, so a queued send starts as soon as this worker is
    // free. The design inbox is private data, so its 90-day promise holds even
    // when no operator opens the page.
    await runDueCampaigns();
    await runAutomations();
    await runDueGoogleSyncs();

    const now = Date.now();
    if (!state.__keptDesignCleanupMs || now - state.__keptDesignCleanupMs > 86_400_000) {
      state.__keptDesignCleanupMs = now;
      const removed = await cleanupDesignRequests(now);
      if (removed > 0) console.info(`design cleanup: removed ${removed} old request(s)`);
      await pg.query("delete from sessions where expires_ms < $1", [now]);
      await pg.query(
        "delete from staff_tokens where (used_ms is not null or expires_ms < $1) and created_ms < $2",
        [now, now - 7 * 86_400_000],
      );
    }
  } catch (error) {
    console.error("message runner:", error);
  } finally {
    state.__keptMessageBusy = false;
    if (state.__keptWakePending) {
      state.__keptWakePending = false;
      wakeMessageWorker();
    }
  }
}

/** One timer per server process. The seed calls it. */
export function startMessageRunner() {
  if (state.__keptMessageRunner) return;
  state.__keptMessageRunner = true;

  const first = setTimeout(() => void tick(), 5000);
  first.unref?.();
  const interval = setInterval(() => void tick(), 60_000);
  interval.unref?.();
}

// The sender can reach the worker even before the seed has started the timer.
setWorkerWake(wakeMessageWorker);
