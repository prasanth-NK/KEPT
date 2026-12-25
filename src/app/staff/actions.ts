"use server";

import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { hashPassword, requireStaff, setStaffPassword } from "@/lib/auth";
import { brand } from "@/lib/brand";
import { db } from "@/lib/db";
import { inviteMessage, passwordResetMessage, sendEmail, verificationMessage } from "@/lib/email";
import type { FormState } from "@/lib/forms";
import { baseUrlFrom } from "@/lib/request";
import { take } from "@/lib/rate-limit";
import { findStaffByEmail } from "@/lib/shops";
import {
  consumeStaffToken,
  createStaffToken,
  markStaffVerified,
  needsVerification,
} from "@/lib/staff-tokens";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

const RESET_LIMIT = 5;
const RESET_WINDOW_MS = 15 * 60 * 1000;

/** A bounded guard. It stops a loop from sending many reset mails. */
async function allowReset(email: string): Promise<boolean> {
  return (await take(`reset:${email}`, RESET_LIMIT, RESET_WINDOW_MS)).ok;
}

export async function verifyEmailAction(formData: FormData): Promise<void> {
  const token = text(formData, "token");
  const row = token ? await consumeStaffToken(token, "verify") : null;
  if (!row?.staff_id) {
    redirect("/staff/verify?expired=1");
  }
  await markStaffVerified(row.staff_id);
  redirect("/staff/verify?done=1");
}

export async function resendVerificationAction(
  _previous: FormState,
  _formData: FormData,
): Promise<FormState> {
  const { staff, shop } = await requireStaff();
  if (!(await needsVerification(staff))) {
    return { error: "", ok: "Your email is already verified." };
  }

  const { raw } = await createStaffToken({
    shopId: shop.id,
    staffId: staff.id,
    email: staff.email,
    kind: "verify",
  });
  const message = verificationMessage(baseUrlFrom(await headers()), raw);
  await sendEmail({ to: staff.email, ...message, kind: "verify" });

  return { error: "", ok: "Verification email sent. Check your inbox." };
}

export async function forgotPasswordAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const email = text(formData, "email").toLowerCase();
  if (!EMAIL.test(email)) {
    return { error: "Enter a valid email address.", ok: "" };
  }

  const generic = {
    error: "",
    ok: "If that email has a login, a reset link is on its way.",
  };

  if (!(await allowReset(email))) return generic;

  const staff = await findStaffByEmail(email);
  if (!staff) return generic;

  try {
    const { raw } = await createStaffToken({
      shopId: staff.shop_id,
      staffId: staff.id,
      email: staff.email,
      kind: "reset",
    });
    const message = passwordResetMessage(baseUrlFrom(await headers()), raw);
    await sendEmail({ to: staff.email, ...message, kind: "reset" });
  } catch (error) {
    console.error("Password reset email failed:", error);
  }

  return generic;
}

export async function resetPasswordAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const token = text(formData, "token");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (password.length < 8) {
    return { error: "Use at least 8 characters for the password.", ok: "" };
  }
  if (password.length > 200) {
    return { error: "Use 200 characters or fewer.", ok: "" };
  }
  if (password !== confirm) {
    return { error: "The two passwords do not match.", ok: "" };
  }

  const row = await consumeStaffToken(token, "reset");
  if (!row?.staff_id) {
    return { error: "This reset link is no longer valid. Request a new one.", ok: "" };
  }

  await setStaffPassword(row.staff_id, password);
  redirect("/staff/login?reset=1");
}

export async function acceptInviteAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const token = text(formData, "token");
  const name = text(formData, "name").replace(/\s+/g, " ");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (name.length < 2 || name.length > 60) {
    return { error: "Enter your name, 2 to 60 letters.", ok: "" };
  }
  if (password.length < 8) {
    return { error: "Use at least 8 characters for the password.", ok: "" };
  }
  if (password.length > 200) {
    return { error: "Use 200 characters or fewer.", ok: "" };
  }
  if (password !== confirm) {
    return { error: "The two passwords do not match.", ok: "" };
  }

  const row = await consumeStaffToken(token, "invite");
  if (!row) {
    return { error: "This invite is no longer valid. Ask the owner for a new one.", ok: "" };
  }
  if (await findStaffByEmail(row.email)) {
    return { error: "A login already uses this email. Sign in instead.", ok: "" };
  }

  const role = row.role === "manager" ? "manager" : "staff";
  const passwordHash = await hashPassword(password);
  const pg = await db();
  const id = randomUUID();
  const inserted = await pg.query<{ id: string }>(
    `insert into staff
       (id, shop_id, email, name, role, password_hash, created_ms, email_verified_ms, invited_by)
     values ($1, $2, $3, $4, $5, $6, $7, $7, $8)
     on conflict (email) do nothing
     returning id`,
    [id, row.shop_id, row.email, name, role, passwordHash, Date.now(), row.staff_id],
  );
  if (!inserted.rows[0]) {
    return { error: "A login already uses this email. Sign in instead.", ok: "" };
  }

  redirect("/staff/login?invite=1");
}
