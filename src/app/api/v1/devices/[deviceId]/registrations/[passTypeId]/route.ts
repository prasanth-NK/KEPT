import { clientIpFrom, take } from "@/lib/rate-limit";
import { updatedSince } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseUpdatedSince(raw: string | null): number {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) return 0;
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    if (!Number.isFinite(n) || n <= 0) return 0;
    // Unix seconds (< 1e11) vs epoch milliseconds.
    return n < 1e11 ? Math.floor(n * 1000) : Math.floor(n);
  }
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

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
  const since = parseUpdatedSince(new URL(request.url).searchParams.get("passesUpdatedSince"));

  const { serials, lastUpdated } = await updatedSince(deviceId, passTypeId, since);

  if (serials.length === 0) return new Response(null, { status: 204 });

  return Response.json(
    { serialNumbers: serials, lastUpdated: new Date(lastUpdated).toISOString() },
    { headers: { "cache-control": "no-store" } },
  );
}
