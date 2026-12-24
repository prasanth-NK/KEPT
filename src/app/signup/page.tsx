import type { Metadata } from "next";
import SignupForm from "@/components/SignupForm";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { isSignupKind, type SignupKind } from "@/lib/signup-kinds";
import { prepaidEnabled } from "@/lib/cards/prepaid-switch";

export const metadata: Metadata = {
  title: "Start your shop · Kept",
  description:
    prepaidEnabled()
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
    <div className="min-h-screen overflow-x-clip bg-wall text-shopink">
      <SiteHeader />

      <main className="specimen-grid">
        <div className="mx-auto w-full max-w-[1160px] px-5 pt-10 pb-16 sm:px-8 sm:pt-14">
          <SignupForm initialKind={initialKind} slow={query.slow === "1"} prepaidEnabled={prepaid} />
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
