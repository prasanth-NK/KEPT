import { currentStaff } from "@/lib/auth";
import { shopDashboard } from "@/lib/dashboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The dashboard numbers as JSON. The page uses the same function. */
export async function GET(request: Request) {
  const session = await currentStaff();
  if (!session) return Response.json({ error: "not_signed_in" }, { status: 401 });

  const days = Number(new URL(request.url).searchParams.get("days") ?? 30);
  return Response.json(await shopDashboard(session.shop, days));
}
