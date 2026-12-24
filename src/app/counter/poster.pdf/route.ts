import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { currentStaff } from "@/lib/auth";
import { brand, supportEmail } from "@/lib/brand";
import { pointsConfig } from "@/lib/points";
import { buildPosterPdf } from "@/lib/pdf";
import { baseUrlFrom } from "@/lib/request";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeed();
  const session = await currentStaff();
  if (!session) {
    return new NextResponse("Sign in to download the poster.", { status: 401 });
  }

  const { shop } = session;
  const points = shop.card_type === "points";
  const coupon = shop.card_type === "coupon";
  const total = Math.max(
    1,
    points ? pointsConfig(shop).rewardPoints : coupon ? 1 : shop.stamps_needed,
  );
  const joinUrl = `${baseUrlFrom(await headers())}/join/${shop.slug}?src=poster`;

  const headline =
    shop.card_type === "points"
      ? "Get your points card"
      : coupon
        ? "Get your coupon"
        : shop.card_type === "prepaid"
          ? "Get your prepaid card"
          : shop.card_type === "membership"
            ? "Get your membership card"
            : shop.card_type === "pack"
              ? "Get your visit pack"
              : "Get your stamp card";

  const unit =
    shop.card_type === "points"
      ? "points"
      : coupon
        ? "coupon"
        : shop.card_type === "prepaid" ||
            shop.card_type === "membership" ||
            shop.card_type === "pack"
          ? "visits"
          : "stamps";

  const pdf = buildPosterPdf({
    shopName: shop.name,
    headline,
    subline: "No app. Scan, type your name, done.",
    reward: shop.reward,
    total,
    unit,
    accent: shop.colors.accent,
    joinUrl,
    brandName: brand.name,
    supportEmail: supportEmail(),
  });

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": 'inline; filename="kept-poster.pdf"',
      "cache-control": "no-store",
    },
  });
}
