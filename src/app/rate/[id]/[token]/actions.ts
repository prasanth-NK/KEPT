"use server";

import { redirect } from "next/navigation";
import { emptyRateState, type RateState } from "@/lib/forms";
import { getInvite, markGoogleClick, submitReview } from "@/lib/reviews";

export async function rateAction(_previous: RateState, formData: FormData): Promise<RateState> {
  const id = String(formData.get("id") ?? "");
  const token = String(formData.get("token") ?? "");
  const rating = Number(formData.get("rating") ?? 0);
  const comment = String(formData.get("comment") ?? "");

  const result = await submitReview({ id, token, rating, comment, now: Date.now() });
  if (!result.ok) return { ...emptyRateState, error: result.error };
  return { error: "", done: true, rating: result.rating };
}

export async function googleAction(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  const token = String(formData.get("token") ?? "");
  const invite = await getInvite(id, token);

  if (!invite || !invite.googleReviewUrl || (invite.rating ?? 0) < 4) {
    redirect(`/rate/${encodeURIComponent(id)}/${encodeURIComponent(token)}`);
  }

  await markGoogleClick({ id, token, now: Date.now() });
  redirect(invite.googleReviewUrl);
}
