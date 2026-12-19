import type { Metadata } from "next";
import Link from "next/link";
import AuthShell from "@/components/staff/AuthShell";
import ResetForm from "@/components/staff/ResetForm";
import { brand } from "@/lib/brand";
import { peekStaffToken } from "@/lib/staff-tokens";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Set a password · ${brand.name}`,
  robots: { index: false, follow: false },
};

export default async function ResetPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const raw = (await searchParams).token ?? "";
  const row = raw ? await peekStaffToken(raw, "reset") : null;

  if (!row) {
    return (
      <AuthShell
        title="This link is old."
        description="Reset links work once and expire in 30 minutes."
      >
        <p className="text-[13px] leading-relaxed text-muted">
          Request a new link and use it on the same device.
        </p>
        <Link
          href="/staff/forgot"
          className="mt-4 block rounded-full bg-lime px-4 py-3 text-center text-[14px] font-semibold text-shopink"
        >
          Request a new link
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Set a new password."
      description="This signs out every other device on the login."
    >
      <ResetForm token={raw} />
    </AuthShell>
  );
}
