import { currentStaff } from "@/lib/auth";
import { campaignProgress } from "@/lib/messages/campaigns";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Live counts for one campaign, for the progress bar on the page. */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await currentStaff();
  if (!session) return Response.json({ error: "not_signed_in" }, { status: 401 });

  const { id } = await ctx.params;
  const progress = await campaignProgress(session.shop.id, id);
  if (!progress) return Response.json({ error: "not_found" }, { status: 404 });

  return Response.json(progress, { headers: { "cache-control": "no-store" } });
}
