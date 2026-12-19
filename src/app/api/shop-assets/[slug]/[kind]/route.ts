import { getShopAsset, type ShopAssetKind } from "@/lib/design";
import { getShopBySlug } from "@/lib/shops";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The shop logo and photo, for the card preview and for Google Wallet, which
 * fetches its logo from a public HTTPS URL. Only PNG bytes are served.
 */
export async function GET(
  request: Request,
  ctx: { params: Promise<{ slug: string; kind: string }> },
) {
  const { slug, kind } = await ctx.params;
  if (kind !== "logo" && kind !== "photo") {
    return new Response(null, { status: 404 });
  }

  const shop = await getShopBySlug(slug);
  if (!shop) return new Response(null, { status: 404 });

  const asset = await getShopAsset(shop.id, kind as ShopAssetKind);
  if (!asset) return new Response(null, { status: 404 });

  // A ?v= address points at one version forever. Without it, allow a refresh.
  const versioned = new URL(request.url).searchParams.has("v");

  return new Response(new Uint8Array(asset.png), {
    headers: {
      "content-type": "image/png",
      "content-length": String(asset.png.length),
      "cache-control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=300",
      "x-content-type-options": "nosniff",
    },
  });
}
