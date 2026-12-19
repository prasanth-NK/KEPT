"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { requireStaff } from "@/lib/auth";
import { inviteMessage, sendEmail } from "@/lib/email";
import type { FormState } from "@/lib/forms";
import { baseUrlFrom } from "@/lib/request";
import { findStaffByEmail } from "@/lib/shops";
import { createStaffToken, needsVerification } from "@/lib/staff-tokens";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export async function inviteStaffAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const { staff, shop } = await requireStaff();
  if (staff.role !== "owner") {
    return { error: "Only the owner can invite staff.", ok: "" };
  }
  if (await needsVerification(staff)) {
    return { error: "Verify your own email before you invite staff.", ok: "" };
  }

  const email = text(formData, "email").toLowerCase();
  const role = text(formData, "role") === "manager" ? "manager" : "staff";

  if (!EMAIL.test(email)) {
    return { error: "Enter a valid email address.", ok: "" };
  }
  if (await findStaffByEmail(email)) {
    return { error: "That email already has a login.", ok: "" };
  }

  const { raw } = await createStaffToken({
    shopId: shop.id,
    staffId: staff.id,
    email,
    kind: "invite",
    role,
  });
  const message = inviteMessage({
    baseUrl: baseUrlFrom(await headers()),
    token: raw,
    shopName: shop.name,
    role,
  });
  await sendEmail({ to: email, ...message, kind: "invite" });

  revalidatePath("/counter/team");
  return { error: "", ok: `Invite sent to ${email}.` };
}
