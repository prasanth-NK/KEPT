"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { emptyFormState, type FormState } from "@/lib/forms";
import { formatInZone } from "@/lib/messages/quiet";
import { announceOffer, createOffer, endOffer, markOfferUsed } from "@/lib/offers";

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export async function createOfferAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireStaff();
  if (session.staff.role !== "owner" && session.staff.role !== "manager") {
    return { ...emptyFormState, error: "Only the owner or a manager can create an offer." };
  }
  const shop = session.shop;
  const now = Date.now();

  const result = await createOffer({
    shop,
    title: text(formData, "title"),
    details: text(formData, "details"),
    endsOn: text(formData, "endsOn"),
    staffId: session.staff.id,
    now,
  });
  if (!result.ok) return { ...emptyFormState, error: result.error };

  const dateLabel = new Date(result.offer.ends_ms).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: shop.timezone,
  });
  let ok = `Offer live until ${dateLabel}.`;

  if (formData.get("announce") === "on") {
    try {
      const campaign = await announceOffer({
        shop,
        offer: result.offer,
        staffId: session.staff.id,
        now,
      });
      if (campaign.send_at_ms <= now + 2000) {
        ok += " Message sending now. Follow it on the Messages page.";
      } else {
        ok += ` Message queued for ${formatInZone(campaign.send_at_ms, shop.timezone)}.`;
      }
    } catch {
      ok += " The offer is live, but the message did not send.";
    }
  }

  revalidatePath("/counter/offers");
  revalidatePath("/counter/messages");
  revalidatePath("/counter/marketing");
  return { error: "", ok };
}

export async function markUsedAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireStaff();
  const result = await markOfferUsed({
    shop: session.shop,
    memberCode: text(formData, "memberCode"),
    staffId: session.staff.id,
    now: Date.now(),
  });

  revalidatePath("/counter/offers");
  revalidatePath("/counter/marketing");
  if (!result.ok) return { ...emptyFormState, error: result.error };
  return { error: "", ok: `Marked used for ${result.card.content.memberName}.` };
}

export async function endOfferAction(formData: FormData): Promise<void> {
  const session = await requireStaff();
  if (session.staff.role !== "owner" && session.staff.role !== "manager") return;
  const id = text(formData, "id");
  if (!id) return;
  await endOffer(session.shop.id, id, Date.now());
  revalidatePath("/counter/offers");
  revalidatePath("/counter/marketing");
}
