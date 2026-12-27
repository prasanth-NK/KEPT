import { currentStaff } from "@/lib/auth";
import { stampByCode } from "@/lib/counter";
import { baseUrlFrom } from "@/lib/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Stamp one card from the counter. The page calls stampByCode through a
 * Server Action; this route is the same function with a JSON in and out, for
 * the check script and for a future scanner or offline queue.
 */
export async function POST(request: Request) {
  const session = await currentStaff();
  if (!session) return Response.json({ error: "not_signed_in" }, { status: 401 });

  let body: { memberCode?: unknown; code?: unknown; locationId?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const state = await stampByCode({
    session,
    memberCode: String(body.memberCode ?? ""),
    code: String(body.code ?? ""),
    baseUrl: baseUrlFrom(request.headers),
    locationId: body.locationId ? String(body.locationId) : null,
  });

  return Response.json(state, { status: state.error ? 422 : 200 });
}
