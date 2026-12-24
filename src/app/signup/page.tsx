import type { Metadata } from "next";
import Link from "next/link";
import SignupForm from "@/components/SignupForm";
import SiteFooter from "@/components/SiteFooter";
import { BrandWordmark } from "@/components/ui/BrandWordmark";
import { brand } from "@/lib/brand";
import { prepaidEnabled } from "@/lib/cards/prepaid-switch";
import { isSignupKind, type SignupKind } from "@/lib/signup-kinds";

export const metadata: Metadata = {
  title: `Start your shop · ${brand.displayName}`,
  description: prepaidEnabled()
    ? "Pick from eight card kinds, name your shop and open your join page."
    : "Pick from seven card kinds, name your shop and open your join page.",
};

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; slow?: string }>;
}) {
  const query = await searchParams;
  const prepaid = prepaidEnabled();
  const initialKind: SignupKind =
    isSignupKind(query.kind) && (prepaid || query.kind !== "prepaid") ? query.kind : "stamps";

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[var(--kept-surface)] text-[var(--kept-ink)]">
      <header className="border-b border-[var(--kept-border)] bg-[var(--kept-bg)]">
        <div className="mx-auto flex max-w-[var(--kept-max-width)] items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <BrandWordmark href="/" />
          <div className="text-[14px] text-[var(--kept-ink-muted)]">
            Already have a shop?{" "}
            <Link
              href="/staff/login"
              className="font-bold text-[var(--kept-ink)] underline underline-offset-4"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <div className="mx-auto w-full max-w-[var(--kept-max-width)] px-5 pt-8 pb-16 sm:px-8 sm:pt-12">
          <SignupForm initialKind={initialKind} slow={query.slow === "1"} prepaidEnabled={prepaid} />
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
