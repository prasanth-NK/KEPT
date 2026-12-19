import { renderPass, toBuildInfo } from "@/lib/pass/service";
import { DEMO_SERIAL, addStamp, logEvent } from "@/lib/repo";
import { baseUrlFrom } from "@/lib/request";
import { pushPassUpdate } from "@/lib/wallet/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Demo: add one stamp without a code, rebuild the pass, then push every
 * registered device. The counter is the real path; this stays as a smoke test.
 */
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "not_available" }, { status: 404 });
  }

  const baseUrl = baseUrlFrom(request.headers);
  const card = await addStamp(DEMO_SERIAL);
  if (!card) return Response.json({ error: "not_found" }, { status: 404 });

  const pass = await renderPass(card.serial, baseUrl);
  if (!pass) return Response.json({ error: "pass_build_failed" }, { status: 500 });

  const push = await pushPassUpdate(card.serial, pass.passTypeId);

  await logEvent(
    "stamp",
    `Stamp ${card.content.stamps}/${card.content.stampsNeeded} · pass v${card.version} · devices: ${push.devices}`,
    card.serial,
  );

  return Response.json({
    card: card.content,
    version: card.version,
    build: toBuildInfo(pass),
    push,
  });
}
