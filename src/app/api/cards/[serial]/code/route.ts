import { timingSafeEqual } from "node:crypto";
import { CODE_WINDOW_MS, codeFor, codeStep } from "@/lib/code";
import { getCard } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The next 20-second code. The card token in the query is the only key. */
export async function GET(request: Request, ctx: { params: Promise<{ serial: string }> }) {
  const { serial } = await ctx.params;
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const card = await getCard(serial);

  if (!card || !card.code_token || !card.code_secret) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const given = Buffer.from(token);
  const expected = Buffer.from(card.code_token);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const now = Date.now();
  const step = codeStep(now);
  const total = Math.max(1, card.content.stampsNeeded);

  return Response.json(
    {
      code: codeFor(card.code_secret, card.serial, step),
      step,
      stepEndsAt: (step + 1) * CODE_WINDOW_MS,
      serverMs: now,
      memberCode: card.member_code ?? card.content.memberCode,
      stamps: Math.max(0, Math.min(card.content.stamps, total)),
      needed: total,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
