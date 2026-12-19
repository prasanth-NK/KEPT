"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { signInStaff } from "@/lib/auth";
import { sendEmail, verificationMessage } from "@/lib/email";
import type { SignupState } from "@/lib/forms";
import { baseUrlFrom } from "@/lib/request";
import { ensureSeed } from "@/lib/seed";
import { findStaffByEmail } from "@/lib/shops";
import { createShopWithOwner } from "@/lib/signup";
import { createStaffToken } from "@/lib/staff-tokens";

export async function signupAction(
  _previous: SignupState,
  formData: FormData,
): Promise<SignupState> {
  await ensureSeed();

  // A bot fills the hidden field or posts in under 1.5 seconds. A person does
  // not see either field.
  const startedAt = Number(formData.get("startedAt") ?? 0);
  if (
    String(formData.get("companyWebsite") ?? "").trim() !== "" ||
    (startedAt > 0 && Date.now() - startedAt < 1500)
  ) {
    return { error: "Please fill the form by hand and try again." };
  }

  const input = {
    shopName: String(formData.get("shopName") ?? ""),
    ownerName: String(formData.get("ownerName") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
    kind: String(formData.get("kind") ?? ""),
    reward: String(formData.get("reward") ?? ""),
  };

  const result = await createShopWithOwner(input).catch((error) => {
    console.error("Signup failed:", error);
    return null;
  });

  if (!result) return { error: "Could not make the shop. Try again." };
  if (!result.ok) return { error: result.error };

  // The shop is live before the email arrives. A failed message must not
  // undo a signup; the owner can resend it from the counter banner.
  try {
    const owner = await findStaffByEmail(input.email);
    if (owner) {
      const { raw } = await createStaffToken({
        shopId: owner.shop_id,
        staffId: owner.id,
        email: owner.email,
        kind: "verify",
      });
      const message = verificationMessage(baseUrlFrom(await headers()), raw);
      await sendEmail({ to: owner.email, ...message, kind: "verify" });
    }
  } catch (error) {
    console.error("Verification email failed:", error);
  }

  // The owner is signed in at once, so the new join page can show the setup
  // links and the counter is ready.
  const signedIn = await signInStaff(input.email, input.password);
  if (!signedIn.ok) redirect("/staff/login");

  redirect(`/join/${result.shop.slug}?new=1`);
}
