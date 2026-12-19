"use server";

import { deleteCard } from "@/lib/cards/delete";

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
