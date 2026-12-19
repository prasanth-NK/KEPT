import { db } from "@/lib/db";
import { getCard } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dev only: put a coupon in the past to test the expiry path. */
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

  if (typeof body.serial !== "string") {
    return Response.json({ error: "serial_required" }, { status: 400 });
  }

  const card = await getCard(body.serial);
  if (!card || card.card_type !== "coupon") {
    return Response.json({ error: "no_coupon" }, { status: 404 });
  }

  const pg = await db();
  const now = Date.now();
  await pg.query(
    `update cards
        set content = content || jsonb_build_object('validUntilMs', $2::bigint),
            version = version + 1,
            updated_ms = $3
      where serial = $1`,
    [body.serial, now - 60_000, now],
  );
  await pg.query("delete from rendered where serial = $1", [body.serial]);

  return Response.json({ ok: true });
}
