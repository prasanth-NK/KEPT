import { registrationsFor, unregisterDevice } from "@/lib/repo";
import { sendPassUpdate } from "./apns";
import { syncGoogleCardOnUpdate } from "./google-sync";

export type PushReport = { devices: number; pushed: number; skipped: boolean; reason: string };

/**
 * Tell every registered Apple phone to fetch the new pass, and sync the live
 * Google Wallet LoyaltyObject (plus optional notification alert within quota).
 */
export async function pushPassUpdate(
  serial: string,
  passTypeId: string,
  options: { notify?: boolean } = {},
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
    await syncGoogleCardOnUpdate(serial, { notify: options.notify ?? true });
  } catch {
    // Sync errors are queued for retry and must never block the pass response.
  }

  return { devices: registrations.length, pushed, skipped, reason };
}
