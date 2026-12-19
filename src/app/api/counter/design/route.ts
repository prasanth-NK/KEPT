import { revalidatePath } from "next/cache";
import { currentStaff } from "@/lib/auth";
import { applyShopChange } from "@/lib/counter";
import { couponConfig } from "@/lib/coupon";
import {
  deleteShopAsset,
  getShopAssets,
  LOGO_SIZE,
  MAX_ASSET_BYTES,
  PHOTO_HEIGHT,
  PHOTO_WIDTH,
  saveShopAsset,
  shopAssetUrl,
  type ShopAssetKind,
} from "@/lib/design";
import { pointsConfig } from "@/lib/points";
import { decodePng } from "@/lib/png";
import { baseUrlFrom, readJsonBody } from "@/lib/request";
import { listLocations, updateShop } from "@/lib/shops";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_JSON_BYTES = 3_500_000;

const HEX = /^#[0-9a-f]{6}$/i;

type Picture = { png: Buffer; width: number; height: number } | null | undefined;

function readPng(value: unknown): { png: Buffer; width: number; height: number } {
  if (typeof value !== "string") throw new Error("That image is not a PNG.");
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!match) throw new Error("Upload a PNG image.");
  const png = Buffer.from(match[1], "base64");
  if (png.length > MAX_ASSET_BYTES) {
    throw new Error("That image is too large. Use a smaller photo.");
  }
  const image = decodePng(png);
  return { png, width: image.width, height: image.height };
}

/** undefined = leave it, null = remove it, a value = replace it. */
function readPicture(value: unknown, kind: ShopAssetKind): Picture {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const picture = readPng(value);
  if (kind === "logo" && (picture.width !== LOGO_SIZE || picture.height !== LOGO_SIZE)) {
    throw new Error(`The logo must be ${LOGO_SIZE} by ${LOGO_SIZE} pixels.`);
  }
  if (kind === "photo" && (picture.width !== PHOTO_WIDTH || picture.height !== PHOTO_HEIGHT)) {
    throw new Error(`The photo must be ${PHOTO_WIDTH} by ${PHOTO_HEIGHT} pixels.`);
  }
  return picture;
}

/**
 * Save the card design: colours, a logo and one photo. The design page makes
 * both pictures in the browser at fixed sizes, so this route never scales an
 * upload. Every card of the shop gets a new version and a push.
 */
export async function POST(request: Request) {
  const session = await currentStaff();
  if (!session) return Response.json({ error: "not_signed_in" }, { status: 401 });
  if (session.staff.role !== "owner" && session.staff.role !== "manager") {
    return Response.json({ error: "Only the owner or a manager can change the design." }, { status: 403 });
  }

  const parsed = await readJsonBody(request, MAX_JSON_BYTES);
  if (!parsed.ok) {
    return Response.json({ error: parsed.error }, { status: parsed.status });
  }
  const body = parsed.data as { colors?: unknown; logo?: unknown; photo?: unknown };

  const current = session.shop;
  let colors = current.colors;
  if (body.colors !== undefined) {
    const raw = (body.colors ?? {}) as Record<string, unknown>;
    const next = {
      background: String(raw.background ?? "").trim().toLowerCase(),
      foreground: String(raw.foreground ?? "").trim().toLowerCase(),
      accent: String(raw.accent ?? "").trim().toLowerCase(),
    };
    if (![next.background, next.foreground, next.accent].every((color) => HEX.test(color))) {
      return Response.json(
        { error: "Each colour needs a six-digit hex value, like #C9F25A." },
        { status: 400 },
      );
    }
    colors = next;
  }

  let logo: Picture;
  let photo: Picture;
  try {
    logo = readPicture(body.logo, "logo");
    photo = readPicture(body.photo, "photo");
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not read the image." },
      { status: 400 },
    );
  }

  const shop = await updateShop(current.id, {
    name: current.name,
    reward: current.reward,
    stampsNeeded: current.stamps_needed,
    colors,
    welcomeStamp: current.welcome_stamp,
    quietStart: current.quiet_start,
    quietEnd: current.quiet_end,
    messagesPerWeek: current.messages_per_week,
    timezone: current.timezone,
    halfwayGift: current.halfway_gift,
    birthdayBonus: current.birthday_bonus,
    winback: current.winback,
    googleReviewUrl: current.google_review_url ?? "",
    reviewAfterVisits: current.review_after_visits,
    referralStamps: current.referral_stamps,
  });
  if (!shop) return Response.json({ error: "Could not save the design." }, { status: 500 });

  if (logo !== undefined) {
    if (logo === null) await deleteShopAsset(shop.id, "logo");
    else await saveShopAsset(shop.id, "logo", logo.png, logo.width, logo.height);
  }
  if (photo !== undefined) {
    if (photo === null) await deleteShopAsset(shop.id, "photo");
    else await saveShopAsset(shop.id, "photo", photo.png, photo.width, photo.height);
  }

  let cards = 0;
  let pushed = 0;
  try {
    const locations = await listLocations(shop.id);
    const report = await applyShopChange(shop, locations, baseUrlFrom(request.headers));
    cards = report.cards;
    pushed = report.pushed;
  } catch {
    // The design is saved even when a pass rebuild fails.
  }

  revalidatePath("/counter/design");
  revalidatePath("/counter/shop");
  revalidatePath("/counter");
  revalidatePath(`/join/${shop.slug}`);

  const assets = await getShopAssets(shop.id);
  return Response.json({
    ok: true,
    colors: shop.colors,
    logoUrl: shopAssetUrl(shop, "logo", assets.logo),
    photoUrl: shopAssetUrl(shop, "photo", assets.photo),
    cards,
    pushed,
    note:
      cards > 0
        ? `Saved. ${cards} card(s) rebuild with the new design.`
        : "Saved. New cards will use this design.",
  });
}
