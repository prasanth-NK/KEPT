import { currentStaff } from "@/lib/auth";
import { marketingData } from "@/lib/marketing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The marketing numbers as JSON. The page uses the same function. */
export async function GET() {
  const session = await currentStaff();
  if (!session) return Response.json({ error: "not_signed_in" }, { status: 401 });

  return Response.json(await marketingData(session.shop));
}
