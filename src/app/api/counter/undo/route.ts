import { currentStaff } from "@/lib/auth";
import { undoStamp } from "@/lib/counter";
import { baseUrlFrom } from "@/lib/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Take back a recent visit. The counter button and the check script use it. */
export async function POST(request: Request) {
  const session = await currentStaff();
  if (!session) return Response.json({ error: "not_signed_in" }, { status: 401 });

  let body: { stampId?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const state = await undoStamp({
    session,
    stampId: String(body.stampId ?? ""),
    baseUrl: baseUrlFrom(request.headers),
  });

  return Response.json(state, { status: state.error ? 422 : 200 });
}
