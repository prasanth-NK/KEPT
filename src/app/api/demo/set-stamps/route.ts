import { setStamps } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dev only: set a card's stamp count, so the reward flow is easy to test. */
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "not_available" }, { status: 404 });
  }

  let body: { serial?: unknown; stamps?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const stamps = Number(body.stamps ?? 0);
  if (!Number.isInteger(stamps) || stamps < 0) {
    return Response.json({ error: "bad_stamps" }, { status: 400 });
  }

  const card = await setStamps(String(body.serial ?? ""), stamps);
  if (!card) return Response.json({ error: "no_card" }, { status: 404 });
  return Response.json({ ok: true, serial: card.serial, stamps: card.content.stamps });
}
