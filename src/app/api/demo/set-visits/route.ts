import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dev only: set a card's visit count, so review thresholds are easy to test. */
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "not_available" }, { status: 404 });
  }

  let body: { serial?: unknown; visits?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const visits = Number(body.visits ?? 0);
  if (!Number.isInteger(visits) || visits < 0) {
    return Response.json({ error: "bad_visits" }, { status: 400 });
  }

  const pg = await db();
  const res = await pg.query<{ serial: string; visits: number }>(
    "update cards set visits = $2 where serial = $1 returning serial, visits",
    [String(body.serial ?? ""), visits],
  );
  if (!res.rows[0]) return Response.json({ error: "no_card" }, { status: 404 });
  return Response.json({ ok: true, ...res.rows[0] });
}
