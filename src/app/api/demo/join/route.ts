import { joinShop } from "@/lib/join";
import { DEMO_SHOP_SLUG, ensureSeed } from "@/lib/seed";
import { getShopBySlug } from "@/lib/shops";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dev only: make a card through the real join path. */
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "not_available" }, { status: 404 });
  }

  let body: { name?: unknown; ref?: unknown; src?: unknown; shop?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  await ensureSeed();
  const shopSlug = typeof body.shop === "string" && body.shop ? body.shop : DEMO_SHOP_SLUG;
  const shop = await getShopBySlug(shopSlug);
  if (!shop) return Response.json({ error: "no_shop" }, { status: 500 });

  const result = await joinShop({
    shop,
    firstName: String(body.name ?? "Test Friend"),
    ref: typeof body.ref === "string" ? body.ref : "",
    src: typeof body.src === "string" ? body.src : "",
  });
  if (!result.ok) return Response.json(result, { status: 422 });

  return Response.json({
    ok: true,
    serial: result.card.serial,
    token: result.card.code_token,
    memberCode: result.card.content.memberCode,
    kind: result.card.card_type,
  });
}
