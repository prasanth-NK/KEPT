import { checkAuth, getCard, logEvent, registerDevice, unregisterDevice } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ deviceId: string; passTypeId: string; serial: string }> };

/** Apple Pass Web Service: register a device for updates on this pass. */
export async function POST(request: Request, ctx: Ctx) {
  const { deviceId, passTypeId, serial } = await ctx.params;

  const card = await getCard(serial);
  if (!card) return new Response(null, { status: 404 });
  if (!checkAuth(card, request.headers.get("authorization"))) {
    return new Response(null, { status: 401 });
  }

  let body: { pushToken?: unknown } = {};
  try {
    body = (await request.json()) as { pushToken?: unknown };
  } catch {
    return new Response(null, { status: 400 });
  }

  const pushToken = typeof body.pushToken === "string" ? body.pushToken.trim() : "";
  if (!pushToken) return new Response(null, { status: 400 });

  await registerDevice(serial, deviceId, passTypeId, pushToken);
  await logEvent("register", `Device ${deviceId.slice(0, 8)}… now gets updates`, serial);

  return new Response(null, { status: 201 });
}

/** Apple Pass Web Service: stop sending updates to this device. */
export async function DELETE(request: Request, ctx: Ctx) {
  const { deviceId, serial } = await ctx.params;

  const card = await getCard(serial);
  if (!card) return new Response(null, { status: 404 });
  if (!checkAuth(card, request.headers.get("authorization"))) {
    return new Response(null, { status: 401 });
  }

  await unregisterDevice(serial, deviceId);
  await logEvent("unregister", `Device ${deviceId.slice(0, 8)}… removed`, serial);

  return new Response(null, { status: 200 });
}
