import { db } from "./db";
import type { Shop } from "./shops";

/**
 * The two pictures a shop can put on its card. Both are PNGs the design page
 * makes in the browser, at a fixed size, so the server never handles an
 * arbitrary image.
 *
 * - logo: 660x660, transparent, with a 15% margin. Google needs 660 or more.
 * - photo: 750x246, the same shape as the Apple strip.
 */
export const LOGO_SIZE = 660;
export const PHOTO_WIDTH = 750;
export const PHOTO_HEIGHT = 246;
export const MAX_ASSET_BYTES = 1_200_000;

export type ShopAssetKind = "logo" | "photo";

export type ShopAsset = {
  png: Buffer;
  width: number;
  height: number;
  updatedMs: number;
};

export type ShopAssets = {
  logo: ShopAsset | null;
  photo: ShopAsset | null;
};

type AssetRow = {
  png_base64: string;
  width: number;
  height: number;
  updated_ms: number;
};

function toAsset(row: AssetRow): ShopAsset {
  return {
    png: Buffer.from(row.png_base64, "base64"),
    width: row.width,
    height: row.height,
    updatedMs: row.updated_ms,
  };
}

export async function getShopAsset(shopId: string, kind: ShopAssetKind): Promise<ShopAsset | null> {
  const pg = await db();
  const res = await pg.query<AssetRow>(
    "select png_base64, width, height, updated_ms from shop_assets where shop_id = $1 and kind = $2",
    [shopId, kind],
  );
  return res.rows[0] ? toAsset(res.rows[0]) : null;
}

export async function getShopAssets(shopId: string): Promise<ShopAssets> {
  const [logo, photo] = await Promise.all([
    getShopAsset(shopId, "logo"),
    getShopAsset(shopId, "photo"),
  ]);
  return { logo, photo };
}

export async function saveShopAsset(
  shopId: string,
  kind: ShopAssetKind,
  png: Buffer,
  width: number,
  height: number,
): Promise<ShopAsset> {
  const pg = await db();
  const now = Date.now();
  await pg.query(
    `insert into shop_assets (shop_id, kind, png_base64, width, height, updated_ms)
     values ($1, $2, $3, $4, $5, $6)
     on conflict (shop_id, kind) do update
       set png_base64 = excluded.png_base64,
           width = excluded.width,
           height = excluded.height,
           updated_ms = excluded.updated_ms`,
    [shopId, kind, png.toString("base64"), width, height, now],
  );
  return { png, width, height, updatedMs: now };
}

export async function deleteShopAsset(shopId: string, kind: ShopAssetKind): Promise<void> {
  const pg = await db();
  await pg.query("delete from shop_assets where shop_id = $1 and kind = $2", [shopId, kind]);
}

/** A public address for one picture, versioned so a change is not cached. */
export function shopAssetUrl(
  shop: Pick<Shop, "slug">,
  kind: ShopAssetKind,
  asset: ShopAsset | null,
): string | null {
  if (!asset) return null;
  return `/api/shop-assets/${encodeURIComponent(shop.slug)}/${kind}?v=${asset.updatedMs}`;
}
