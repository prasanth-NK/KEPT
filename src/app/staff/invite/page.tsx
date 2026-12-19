import type { Metadata } from "next";
import Link from "next/link";
import AuthShell from "@/components/staff/AuthShell";
import InviteForm from "@/components/staff/InviteForm";
import { brand } from "@/lib/brand";
import { peekStaffToken } from "@/lib/staff-tokens";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Join the team · ${brand.name}`,
  robots: { index: false, follow: false },
};

export default async function InvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const raw = (await searchParams).token ?? "";
  if (!raw) {
    return (
      <AuthShell
        title="Open your invite."
        description="The link in your email sets up your login in one step."
      >
        <p className="text-[13px] leading-relaxed text-muted">
          Open the newest invite email from the shop. If it is missing, ask the owner to send it
          again from the Team page.
        </p>
      </AuthShell>
    );
  }

  const row = await peekStaffToken(raw, "invite");

  if (!row) {
    return (
      <AuthShell
        title="This invite is closed."
        description="Invites work once and expire in 7 days."
      >
        <p className="text-[13px] leading-relaxed text-muted">
          Ask the shop owner to invite this email again from the Team page.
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
      title="Join the team."
      description="Set your own name and password. The shop sees you as the person on every stamp."
    >
      <InviteForm
        token={raw}
        email={row.email}
        role={row.role === "manager" ? "manager" : "staff"}
        shopName={row.shop_name ?? "the shop"}
      />
    </AuthShell>
  );
}
