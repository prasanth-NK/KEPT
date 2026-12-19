"use server";

import { redirect } from "next/navigation";
import type { JoinState } from "@/lib/forms";
import { joinShop } from "@/lib/join";
import { ensureSeed } from "@/lib/seed";
import { getShopBySlug } from "@/lib/shops";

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

  const result = await joinShop({
    shop,
    firstName: String(formData.get("name") ?? ""),
    birthMonth: String(formData.get("birthMonth") ?? ""),
    birthDay: String(formData.get("birthDay") ?? ""),
    ref: String(formData.get("ref") ?? ""),
    src: String(formData.get("src") ?? ""),
  });
  if (!result.ok) return { error: result.error };

  const token = result.card.code_token;
  if (!token) return { error: "The card was made, but the code link is missing. Ask the shop for help." };

  redirect(`/join/${shop.slug}/joined/${result.card.serial}/${token}`);
}
