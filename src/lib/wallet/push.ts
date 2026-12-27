import { renderPass } from "@/lib/pass/service";
import { registrationsFor, unregisterDevice } from "@/lib/repo";
import { sendPassUpdate } from "./apns";
import { syncGoogleCardOnUpdate } from "./google-sync";

export type PushReport = { devices: number; pushed: number; skipped: boolean; reason: string };
export type PushOptions = { silent?: boolean; notify?: boolean };

/**
 * Tell every registered Apple phone to fetch the new pass, and sync the live
 * Google Wallet LoyaltyObject (plus optional notification alert within quota).
 */
export async function pushPassUpdate(
  serial: string,
  passTypeId: string,
  options: PushOptions = {},
): Promise<PushReport> {
  const registrations = await registrationsFor(serial);
  let pushed = 0;
  let skipped = false;
  let reason = "";

  for (const registration of registrations) {
    const result = await sendPassUpdate(registration.push_token, passTypeId);
    if (result.ok) pushed += 1;
    if (result.status === 410) await unregisterDevice(serial, registration.device_id);
    if (result.skipped) {
      skipped = true;
      reason = result.reason ?? "";
    }
  }

  try {
    const notify = options.notify ?? !(options.silent ?? false);
    await syncGoogleCardOnUpdate(serial, { notify });
  } catch {
    // Sync errors are queued for retry and must never block the pass response.
  }

  return { devices: registrations.length, pushed, skipped, reason };
}

/**
 * Single wallet-push entry point with a silent option so Google Wallet updates
 * can plug in here later without changing callers.
 *
 * For Apple Wallet, the push only wakes the phone; silence is enforced by the
 * saved cards.silent_update flag when the phone fetches pass.json.
 */
export async function pushCardUpdate(
  serial: string,
  baseUrl: string,
  options: PushOptions = {},
): Promise<PushReport | null> {
  const pass = await renderPass(serial, baseUrl);
  if (!pass) return null;
  return pushPassUpdate(serial, pass.passTypeId, options);
}
