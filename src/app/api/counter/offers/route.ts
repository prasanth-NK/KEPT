import { currentStaff } from "@/lib/auth";
import { announceOffer, createOffer, endOffer, markOfferUsed } from "@/lib/offers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Staff offer actions as JSON, for the check script and a future scanner. */
export async function POST(request: Request) {
  const session = await currentStaff();
  if (!session) return Response.json({ error: "not_signed_in" }, { status: 401 });

  let body: {
    action?: unknown;
    title?: unknown;
    details?: unknown;
    endsOn?: unknown;
    memberCode?: unknown;
    id?: unknown;
    announce?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const action = String(body.action ?? "");
  const now = Date.now();

  if (action === "create") {
    if (session.staff.role !== "owner" && session.staff.role !== "manager") {
      return Response.json({ error: "Only the owner or a manager can create an offer." }, { status: 403 });
    }
    const result = await createOffer({
      shop: session.shop,
      title: String(body.title ?? ""),
      details: String(body.details ?? ""),
      endsOn: String(body.endsOn ?? ""),
      staffId: session.staff.id,
      now,
    });
    if (!result.ok) return Response.json(result, { status: 422 });

    let campaign = null;
    let announceError = "";
    if (body.announce === true) {
      try {
        campaign = await announceOffer({
          shop: session.shop,
          offer: result.offer,
          staffId: session.staff.id,
          now,
        });
      } catch (error) {
        announceError = error instanceof Error ? error.message : "The message did not send.";
      }
    }

    return Response.json({ ...result, campaign, announceError });
  }

  if (action === "use") {
    const result = await markOfferUsed({
      shop: session.shop,
      memberCode: String(body.memberCode ?? ""),
      staffId: session.staff.id,
      now,
    });
    if (!result.ok) return Response.json(result, { status: 422 });
    return Response.json({ ok: true, offer: result.offer.title, card: result.card.content.memberName });
  }

  if (action === "end") {
    if (session.staff.role !== "owner" && session.staff.role !== "manager") {
      return Response.json({ error: "Only the owner or a manager can end an offer." }, { status: 403 });
    }
    const ended = await endOffer(session.shop.id, String(body.id ?? ""), now);
    return Response.json({ ok: ended }, { status: ended ? 200 : 422 });
  }

  return Response.json({ error: "unknown_action" }, { status: 400 });
}
