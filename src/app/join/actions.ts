"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { JoinState } from "@/lib/forms";
import { joinShop } from "@/lib/join";
import { ensureSeed } from "@/lib/seed";
import { getShopBySlug } from "@/lib/shops";

function cardCookieName(slug: string): string {
  return `kept_card_${slug.replace(/[^a-z0-9_-]/gi, "_")}`;
}

function parseCardCookie(value: string | undefined): { serial: string; token: string } | undefined {
  if (!value) return undefined;
  const dot = value.lastIndexOf(".");
  if (dot <= 0 || dot === value.length - 1) return undefined;
  const serial = value.slice(0, dot).trim();
  const token = value.slice(dot + 1).trim();
  if (!serial || !token) return undefined;
  return { serial, token };
}

export async function joinAction(_previous: JoinState, formData: FormData): Promise<JoinState> {
  await ensureSeed();

  // A bot fills the hidden field or posts in under 1.5 seconds.
  const startedAt = Number(formData.get("startedAt") ?? 0);
  if (
    String(formData.get("companyWebsite") ?? "").trim() !== "" ||
    (startedAt > 0 && Date.now() - startedAt < 1500)
  ) {
    return { error: "Please fill the form by hand and try again." };
  }

  const slug = String(formData.get("slug") ?? "").trim();
  if (!slug) return { error: "This join link is not complete. Ask the shop for a new one." };

  const shop = await getShopBySlug(slug);
  if (!shop) return { error: "This shop is not taking cards right now." };

  const cookieStore = await cookies();
  const existingCard = parseCardCookie(cookieStore.get(cardCookieName(shop.slug))?.value);
  const rawOptIn = formData.get("marketingOptIn");
  const marketingOptIn = rawOptIn === "1" || rawOptIn === "on" || rawOptIn === "true";

  const result = await joinShop({
    shop,
    firstName: String(formData.get("name") ?? ""),
    birthMonth: String(formData.get("birthMonth") ?? ""),
    birthDay: String(formData.get("birthDay") ?? ""),
    ref: String(formData.get("ref") ?? ""),
    src: String(formData.get("src") ?? ""),
    marketingOptIn,
    existingCard,
  });
  if (!result.ok) return { error: result.error };

  const token = result.card.code_token;
  if (!token) return { error: "The card was made, but the code link is missing. Ask the shop for help." };

  cookieStore.set(cardCookieName(shop.slug), `${result.card.serial}.${token}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: `/join/${shop.slug}`,
    maxAge: 365 * 24 * 60 * 60,
  });

  redirect(`/join/${shop.slug}/joined/${result.card.serial}/${token}`);
}
