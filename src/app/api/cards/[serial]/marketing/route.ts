import { setCardMarketingChoice } from "@/lib/marketing-consent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Update a member's marketing preference from their card page, protected by
 * the card's secret token (same authority as /code, /scratch, /spin, delete).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ serial: string }> },
) {
  const { serial } = await context.params;
  let body: { token?: unknown; optedIn?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const token = typeof body.token === "string" ? body.token : "";
  if (typeof body.optedIn !== "boolean") {
    return Response.json({ error: "optedIn must be a boolean." }, { status: 400 });
  }

  const result = await setCardMarketingChoice({
    serial,
    token,
    optedIn: body.optedIn,
    source: "card_page",
  });
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: 403 });
  }

  return Response.json(result);
}
