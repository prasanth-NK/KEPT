import { joinShop } from "@/lib/join";
import { isMarketingOptedIn } from "@/lib/marketing-consent";
import { DEMO_SHOP_SLUG, ensureSeed } from "@/lib/seed";
import { getShopBySlug } from "@/lib/shops";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dev only: make a card through the real join path. */
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "not_available" }, { status: 404 });
  }

  let body: {
    name?: unknown;
    ref?: unknown;
    src?: unknown;
    shop?: unknown;
    birthMonth?: unknown;
    birthDay?: unknown;
    marketingOptIn?: unknown;
    existingSerial?: unknown;
    existingToken?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  await ensureSeed();
  const shopSlug = typeof body.shop === "string" && body.shop ? body.shop : DEMO_SHOP_SLUG;
  const shop = await getShopBySlug(shopSlug);
  if (!shop) return Response.json({ error: "no_shop" }, { status: 500 });

  const existingCard =
    typeof body.existingSerial === "string" &&
    typeof body.existingToken === "string" &&
    body.existingSerial &&
    body.existingToken
      ? { serial: body.existingSerial, token: body.existingToken }
      : undefined;

  const result = await joinShop({
    shop,
    firstName: String(body.name ?? "Test Friend"),
    birthMonth: body.birthMonth !== undefined ? String(body.birthMonth) : "",
    birthDay: body.birthDay !== undefined ? String(body.birthDay) : "",
    ref: typeof body.ref === "string" ? body.ref : "",
    src: typeof body.src === "string" ? body.src : "",
    marketingOptIn: body.marketingOptIn === true,
    existingCard,
  });
  if (!result.ok) return Response.json(result, { status: 422 });

  return Response.json({
    ok: true,
    serial: result.card.serial,
    token: result.card.code_token,
    memberCode: result.card.content.memberCode,
    kind: result.card.card_type,
    marketingOptIn: isMarketingOptedIn(result.card),
  });
}
