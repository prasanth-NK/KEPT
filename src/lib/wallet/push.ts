import { registrationsFor, unregisterDevice } from "@/lib/repo";
import { sendPassUpdate } from "./apns";

export type PushReport = { devices: number; pushed: number; skipped: boolean; reason: string };

/** Tell every registered phone to fetch the new pass. */
export async function pushPassUpdate(serial: string, passTypeId: string): Promise<PushReport> {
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
