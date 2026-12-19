import { currentStaff } from "@/lib/auth";
import { redeemReward } from "@/lib/counter";
import { baseUrlFrom } from "@/lib/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Staff redeem as JSON, for the check script and a future native client. */
export async function POST(request: Request) {
  const session = await currentStaff();
  if (!session) return Response.json({ error: "not_signed_in" }, { status: 401 });

  let body: { serial?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await redeemReward({
    session,
    serial: String(body.serial ?? ""),
    baseUrl: baseUrlFrom(request.headers),
  });
  return Response.json(result, { status: result.error ? 422 : 200 });
}
