import { db } from "@/lib/db";
import { cleanupDesignRequests } from "@/lib/design-request";
import { runDueGoogleSyncs } from "@/lib/wallet/google-sync";
import { runDueWebhookJobs } from "@/lib/webhooks";
import { runAutomations, type AutomationResult } from "./automation";
import { runDueCampaigns } from "./campaigns";
import { setWorkerWake } from "./wake";

const state = globalThis as unknown as {
  __keptMessageBusy?: boolean;
  __keptWakeQueued?: boolean;
  __keptWakePending?: boolean;
  __keptDesignCleanupMs?: number;
};

export type ScheduledJobSummary = {
  campaigns: number;
  automations: AutomationResult;
  webhooks: { sent: number; retried: number; failed: number };
};

/**
 * Wake the local worker in dev/test only. Production uses the external
 * scheduler calling the protected cron route instead of in-process timers.
 */
export function wakeMessageWorker() {
  if (process.env.NODE_ENV === "production") return;
  if (state.__keptWakeQueued) return;
  state.__keptWakeQueued = true;
  const timer = setTimeout(() => {
    state.__keptWakeQueued = false;
    void runScheduledJobs(Date.now(), { respectQuietHours: true });
  }, 10);
  timer.unref?.();
}

/** Run one claimed pass of campaigns, automations, webhook jobs and cleanup. */
export async function runScheduledJobs(
  now = Date.now(),
  options: { respectQuietHours?: boolean } = {},
): Promise<ScheduledJobSummary> {
  if (state.__keptMessageBusy) {
    state.__keptWakePending = true;
    return {
      campaigns: 0,
      automations: { birthdays: 0, winbacks: 0, secondVisits: 0, skipped: 0 },
      webhooks: { sent: 0, retried: 0, failed: 0 },
    };
  }
  state.__keptMessageBusy = true;
  try {
    const pg = await db();

    // Recover abandoned in-flight campaign claims if an earlier worker stopped.
    await pg.query(
      `update campaigns
          set status = 'scheduled', sending_ms = null, next_try_ms = null
        where status = 'sending'
          and (sending_ms is null or sending_ms < $1)`,
      [now - 3 * 60_000],
    );

    const campaigns = await runDueCampaigns(now);
    const automations = await runAutomations(now, undefined, {
      respectQuietHours: options.respectQuietHours ?? true,
    });
    const webhooks = await runDueWebhookJobs(now);
    await runDueGoogleSyncs(now);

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

    return { campaigns, automations, webhooks };
  } catch (error) {
    console.error("scheduled runner:", error);
    return {
      campaigns: 0,
      automations: { birthdays: 0, winbacks: 0, secondVisits: 0, skipped: 0 },
      webhooks: { sent: 0, retried: 0, failed: 0 },
    };
  } finally {
    state.__keptMessageBusy = false;
    if (state.__keptWakePending) {
      state.__keptWakePending = false;
      wakeMessageWorker();
    }
  }
}

/**
 * Legacy startup hook kept as a safe no-op: background timers are replaced by
 * the protected scheduled cron endpoint.
 */
export function startMessageRunner() {
  // Intentionally no in-process interval timer.
}

setWorkerWake(wakeMessageWorker);
