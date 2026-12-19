"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { allowanceFor } from "@/lib/billing/allowance";
import { devCancel } from "@/lib/billing/dev";
import { billingProvider } from "@/lib/billing/provider";
import { baseUrlFrom } from "@/lib/request";

function back(query = ""): never {
  redirect(`/counter/plan${query}`);
}

function afterPlanChange(): void {
  revalidatePath("/counter/plan");
  revalidatePath("/counter");
  revalidatePath("/counter/customers");
}

/** Start a checkout. In dev it sets Unlimited at once. */
export async function startCheckoutAction(formData: FormData): Promise<void> {
  const { staff, shop } = await requireStaff();
  if (staff.role !== "owner") back("?error=owner");

  const period = String(formData.get("period") ?? "") === "year" ? "year" : "month";
  const baseUrl = baseUrlFrom(await headers());
  const result = await billingProvider().checkout({
    shopId: shop.id,
    email: staff.email,
    period,
    returnUrl: `${baseUrl}/counter/plan`,
  });

  if (!result.ok) back("?error=payment");

  afterPlanChange();
  redirect(result.url);
}

/** Cancel at the end of the paid period. Dev only; Dodo cancels in its portal. */
export async function cancelPlanAction(): Promise<void> {
  const { staff, shop } = await requireStaff();
  if (staff.role !== "owner") back("?error=owner");
  if (billingProvider().id !== "dev") back("?error=payment");

  await devCancel(shop.id);
  afterPlanChange();
  back();
}

/** Open the payment service's own billing page. */
export async function openPortalAction(): Promise<void> {
  const { staff, shop } = await requireStaff();
  if (staff.role !== "owner") back("?error=owner");

  const allowance = await allowanceFor(shop.id);
  const result = await billingProvider().portal({
    customerId: allowance.customerId,
    returnUrl: `${baseUrlFrom(await headers())}/counter/plan`,
  });

  if (!result.ok) back("?error=payment");

  revalidatePath("/counter/plan");
  redirect(result.url);
}
