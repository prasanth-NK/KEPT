import { renderPass } from "@/lib/pass/service";
import { registrationsFor, unregisterDevice } from "@/lib/repo";
import { sendPassUpdate } from "./apns";

export type PushReport = { devices: number; pushed: number; skipped: boolean; reason: string };
export type PushOptions = { silent?: boolean };

/** Tell every registered Apple device to fetch the new pass. */
export async function pushPassUpdate(
  serial: string,
  passTypeId: string,
  _options: PushOptions = {},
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
