import { renderPass } from "@/lib/pass/service";
import { checkAuth, getCard } from "@/lib/repo";
import { baseUrlFrom, httpDate } from "@/lib/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Apple Pass Web Service: "Get the latest version of a pass".
 *
 * The phone calls this after a push. If the pass did not change since the date
 * it already has, we answer 304 with no body. That is the whole trick that
 * keeps updates fast and cheap.
 */
export async function GET(
  request: Request,
  ctx: { params: Promise<{ passTypeId: string; serial: string }> },
) {
  const { serial } = await ctx.params;
  const card = await getCard(serial);
  if (!card) return new Response(null, { status: 404 });
  if (!checkAuth(card, request.headers.get("authorization"))) {
    return new Response(null, { status: 401 });
  }

  const since = request.headers.get("if-modified-since");
  if (since) {
    const sinceMs = Date.parse(since);
    if (
      Number.isFinite(sinceMs) &&
      Math.floor(card.updated_ms / 1000) <= Math.floor(sinceMs / 1000)
    ) {
      return new Response(null, {
        status: 304,
        headers: { "last-modified": httpDate(card.updated_ms) },
      });
    }
  }

  const pass = await renderPass(serial, baseUrlFrom(request.headers));
  if (!pass) return new Response(null, { status: 404 });

  return new Response(new Uint8Array(pass.bytes), {
    status: 200,
    headers: {
      "content-type": "application/vnd.apple.pkpass",
      "last-modified": httpDate(pass.updatedMs),
      "cache-control": "no-store",
    },
  });
}
