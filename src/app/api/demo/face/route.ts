import { faceForCard } from "@/lib/cards/engine";
import { getCard } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Dev only: read the shared CardFace for one card. The check script and the
 * browser can use it to confirm that every screen gets the same copy.
 */
export async function GET(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "not_available" }, { status: 404 });
  }

  const serial = new URL(request.url).searchParams.get("serial") ?? "";
  if (!serial) return Response.json({ error: "serial_required" }, { status: 400 });

  const card = await getCard(serial);
  if (!card) return Response.json({ error: "not_found" }, { status: 404 });

  return Response.json(faceForCard(card));
}
