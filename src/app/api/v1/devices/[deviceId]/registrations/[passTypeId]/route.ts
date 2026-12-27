import { clientIpFrom, take } from "@/lib/rate-limit";
import { updatedSince } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Apple Pass Web Service: "Get the serial numbers of the updated passes".
 * 204 means "nothing changed", so the phone stops there.
 */
export async function GET(
  request: Request,
  ctx: { params: Promise<{ deviceId: string; passTypeId: string }> },
) {
  const verdict = await take(`device-list:${clientIpFrom(request.headers)}`, 120, 60_000);
  if (!verdict.ok) {
    return new Response(null, {
      status: 429,
      headers: { "retry-after": String(verdict.retryAfter) },
    });
  }

  const { deviceId, passTypeId } = await ctx.params;
  const sinceParam = new URL(request.url).searchParams.get("passesUpdatedSince");
  const since = Number(sinceParam ?? 0);

  const { serials, lastUpdated } = await updatedSince(
    deviceId,
    passTypeId,
    Number.isFinite(since) ? since : 0,
  );

  if (serials.length === 0) return new Response(null, { status: 204 });

  return Response.json(
    { serialNumbers: serials, lastUpdated: new Date(lastUpdated).toISOString() },
    { headers: { "cache-control": "no-store" } },
  );
}
