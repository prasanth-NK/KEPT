import { currentStaff } from "@/lib/auth";
import { stampByScan } from "@/lib/counter";
import { baseUrlFrom } from "@/lib/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Stamp a card from the QR on its member page. Used by the counter and tests. */
export async function POST(request: Request) {
  const session = await currentStaff();
  if (!session) return Response.json({ error: "not_signed_in" }, { status: 401 });

  let body: { url?: unknown; scan?: unknown; locationId?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const state = await stampByScan({
    session,
    scan: String(body.url ?? body.scan ?? ""),
    baseUrl: baseUrlFrom(request.headers),
    locationId: body.locationId ? String(body.locationId) : null,
  });

  return Response.json(state, { status: state.error ? 422 : 200 });
}
