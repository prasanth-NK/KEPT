import type { Metadata } from "next";
import Link from "next/link";
import AuthShell from "@/components/staff/AuthShell";
import { brand } from "@/lib/brand";
import { peekStaffToken } from "@/lib/staff-tokens";
import { verifyEmailAction } from "../actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Verify email · ${brand.name}`,
  robots: { index: false, follow: false },
};

export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; done?: string; expired?: string }>;
}) {
  const query = await searchParams;

  if (query.done === "1") {
    return (
      <AuthShell
        title="Email verified."
        description="Your address is confirmed. You can recover the login and invite staff."
      >
        <p className="text-[13px] leading-relaxed text-muted">
          Open the counter, or sign in if this is a new device.
        </p>
        <Link
          href="/counter"
          className="mt-4 block rounded-full bg-lime px-4 py-3 text-center text-[14px] font-semibold text-shopink"
        >
          Open the counter
        </Link>
        <Link
          href="/staff/login"
          className="mt-3 block text-center text-[12.5px] text-muted underline-offset-4 hover:text-shopink hover:underline"
        >
          Sign in on this device
        </Link>
      </AuthShell>
    );
  }

  const raw = query.token ?? "";
  const row = query.expired === "1" || !raw ? null : await peekStaffToken(raw, "verify");

  if (!row) {
    return (
      <AuthShell
        title="This link is old."
        description="Verification links work once and expire in 24 hours."
      >
        <p className="text-[13px] leading-relaxed text-muted">
          Sign in and press <span className="text-paper">Resend email</span> on the counter banner,
          or request a new link from the login page.
        </p>
        <Link
          href="/staff/login"
          className="mt-4 block rounded-full bg-lime px-4 py-3 text-center text-[14px] font-semibold text-shopink"
        >
          Go to sign in
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Confirm your email."
      description={`Verify ${row.email} for ${row.shop_name ?? "your shop"}.`}
    >
      <form action={verifyEmailAction} className="space-y-4">
        <input type="hidden" name="token" value={raw} />
        <button
          type="submit"
          className="w-full rounded-full bg-lime px-4 py-3 text-[14px] font-semibold text-shopink transition hover:bg-accent-hover"
        >
          Verify email
        </button>
      </form>
    </AuthShell>
  );
}
