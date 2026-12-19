import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Dev only: clear the visit window so a check can run fast.
 * It also steps the code window back by one, so the current code works once.
 * Older codes stay refused.
 */
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "not_available" }, { status: 404 });
  }

  let body: { serial?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  if (typeof body.serial !== "string" || !body.serial) {
    return Response.json({ error: "serial_required" }, { status: 400 });
  }

  const pg = await db();
  const res = await pg.query<{ serial: string }>(
    `update cards
        set last_stamp_ms = 0,
            last_step = greatest(0, last_step - 1)
      where serial = $1
      returning serial`,
    [body.serial],
  );
  if (!res.rows[0]) return Response.json({ error: "not_found" }, { status: 404 });
  return Response.json({ ok: true });
}
