import type { Metadata } from "next";
import AuthShell from "@/components/staff/AuthShell";
import ForgotForm from "@/components/staff/ForgotForm";
import { brand } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Forgot password · ${brand.name}`,
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function ForgotPage({
  searchParams,
}: {
  searchParams: Promise<{ slow?: string }>;
}) {
  const query = await searchParams;
  return (
    <AuthShell
      title="Forgot the password?"
      description="Enter the email on the login. If it has an account, we send one reset link."
    >
      {query.slow === "1" ? (
        <p role="alert" className="mb-4 rounded-xl border border-warning/30 bg-warning-bg px-4 py-3 text-[12px] text-warning">
          Too many tries. Wait a minute and try again.
        </p>
      ) : null}
      <ForgotForm />
    </AuthShell>
  );
}
