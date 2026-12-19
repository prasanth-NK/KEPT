import { db } from "@/lib/db";
import { getCard, logEvent } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Demo only: move a card's last visit back in time, so a win-back can be
 * checked in seconds. It never runs in production.
 */
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "not_available" }, { status: 404 });
  }

  let body: { serial?: unknown; days?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const serial = String(body.serial ?? "");
  const days = Number(body.days ?? 45);
  if (!serial || !Number.isFinite(days) || days < 1 || days > 400) {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const card = await getCard(serial);
  if (!card) return Response.json({ error: "not_found" }, { status: 404 });

  const shift = Math.round(days) * 86_400_000;
  const stampMs = Math.max(1, card.last_stamp_ms || card.updated_ms);
  const pg = await db();
  await pg.query(
    `update stamps set created_ms = created_ms - $2 where card_serial = $1 and created_ms > 0`,
    [serial, shift],
  );
  await pg.query(
    `update cards
        set last_stamp_ms = $2,
            visits = greatest(visits, 2),
            last_winback_ms = 0
      where serial = $1`,
    [serial, stampMs - shift],
  );

  await logEvent("demo", `Card ${serial} aged ${Math.round(days)} days`, serial);
  return Response.json({ ok: true, serial, lastStampMs: stampMs - shift, days: Math.round(days) });
}
