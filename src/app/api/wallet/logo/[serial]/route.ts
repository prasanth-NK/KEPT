import { getShopAsset } from "@/lib/design";
import { buildGoogleLogo } from "@/lib/pass/images";
import { decodePng, type Canvas } from "@/lib/png";
import { getCard } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Program logo for the Google Wallet class.
 *
 * Google fetches this URL itself. It must be a direct 200 on HTTPS, with no
 * redirect, and a square PNG of at least 660x660 px. The save link adds ?v=
 * with the card version, so Google refreshes the image when the colours change.
 */
export async function GET(request: Request, ctx: { params: Promise<{ serial: string }> }) {
  const { serial } = await ctx.params;
  const card = await getCard(serial);
  if (!card) return new Response(null, { status: 404 });

  const version = new URL(request.url).searchParams.get("v");

  // A shop logo wins. It is 660x660 with a 15% margin, which is what Google
  // asks for. A broken file falls back to the drawn mark.
  let picture: Canvas | undefined;
  if (card.shop_id) {
    const asset = await getShopAsset(card.shop_id, "logo");
    if (asset) {
      try {
        picture = decodePng(asset.png);
      } catch {
        picture = undefined;
      }
    }
  }

  const png = buildGoogleLogo(card.content, 1024, picture);

  return new Response(new Uint8Array(png), {
    headers: {
      "content-type": "image/png",
      "content-length": String(png.length),
      "cache-control": version
        ? "public, max-age=31536000, immutable"
        : "public, max-age=300",
    },
  });
}
