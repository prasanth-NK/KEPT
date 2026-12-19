import { applySubscriptionEvent } from "@/lib/billing/events";
import { verifyDodoWebhook } from "@/lib/billing/dodo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Dodo calls this after a subscription change. The signature is checked on the
 * raw body before anything is written. A repeat of a known event id answers
 * 200 and changes nothing, so a retry is harmless.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  const event = await verifyDodoWebhook(raw, request.headers);
  if (!event) return Response.json({ error: "invalid_signature" }, { status: 401 });

  try {
    const result = await applySubscriptionEvent(event);
    return Response.json({
      ok: true,
      duplicate: result.duplicate,
      kind: result.kind,
      shop: result.shopId ? "known" : "unknown",
    });
  } catch (error) {
    console.error(
      "The billing event could not be saved:",
      error instanceof Error ? error.message : "unknown error",
    );
    return Response.json({ error: "write_failed" }, { status: 500 });
  }
}
