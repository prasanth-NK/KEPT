import { db } from "@/lib/db";
import { renderPass, toBuildInfo } from "@/lib/pass/service";
import { DEMO_SERIAL, logEvent, resetDemoCard } from "@/lib/repo";
import { baseUrlFrom } from "@/lib/request";
import { ensureSeed } from "@/lib/seed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "not_available" }, { status: 404 });
  }

  await ensureSeed();

  // A clean demo: no pending referrals, invites, reviews or offer claims
  // from an earlier check run. Paid rows stay as history.
  const pg = await db();
  const now = Date.now();
  await pg.transaction(async (tx) => {
    await tx.query("delete from stamps where card_serial = $1", [DEMO_SERIAL]);
    await tx.query("delete from review_invites where card_serial = $1", [DEMO_SERIAL]);
    await tx.query(
      "update referrals set status = 'void', settled_ms = $2 where (referrer_serial = $1 or referred_serial = $1) and status = 'pending'",
      [DEMO_SERIAL, now],
    );
    await tx.query("delete from offer_claims where card_serial = $1", [DEMO_SERIAL]);
    await tx.query("delete from redemptions where card_serial = $1", [DEMO_SERIAL]);
  });

  const card = await resetDemoCard(DEMO_SERIAL, 3, "Thanks for coming in");
  if (!card) return Response.json({ error: "not_found" }, { status: 404 });

  const pass = await renderPass(card.serial, baseUrlFrom(request.headers));
  if (!pass) return Response.json({ error: "pass_build_failed" }, { status: 500 });

  await logEvent("reset", "Card reset to 3 stamps", card.serial);

  return Response.json({
    card: card.content,
    version: card.version,
    build: toBuildInfo(pass),
  });
}
