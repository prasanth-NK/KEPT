"use server";

import { revalidatePath } from "next/cache";
import { deleteCard } from "@/lib/cards/delete";
import { setCardMarketingChoice } from "@/lib/marketing-consent";

export type DeleteState = { ok: boolean; error: string };

export async function deleteCardAction(
  _previous: DeleteState,
  formData: FormData,
): Promise<DeleteState> {
  const serial = String(formData.get("serial") ?? "");
  const token = String(formData.get("token") ?? "");
  const result = await deleteCard(serial, token);
  return result.ok ? { ok: true, error: "" } : { ok: false, error: result.error };
}

export type MarketingPreferenceState = {
  optedIn: boolean;
  saved: boolean;
  error: string;
};

export async function updateMarketingPreferenceAction(
  previous: MarketingPreferenceState,
  formData: FormData,
): Promise<MarketingPreferenceState> {
  const serial = String(formData.get("serial") ?? "");
  const token = String(formData.get("token") ?? "");
  const raw = String(formData.get("optedIn") ?? "");
  const optedIn = raw === "1" || raw === "true" || raw === "on";

  const result = await setCardMarketingChoice({
    serial,
    token,
    optedIn,
    source: "card_page",
  });
  if (!result.ok) {
    return { optedIn: previous.optedIn, saved: false, error: result.error };
  }
  revalidatePath(`/card/${serial}/${token}`);
  return { optedIn: result.optedIn, saved: true, error: "" };
}
