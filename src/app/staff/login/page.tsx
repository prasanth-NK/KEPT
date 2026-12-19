import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import LoginForm from "@/components/LoginForm";
import { currentStaff } from "@/lib/auth";
import { brand } from "@/lib/brand";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Sign in · ${brand.name}`,
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ slow?: string; reset?: string; invite?: string; verified?: string }>;
}) {
  const query = await searchParams;
  await ensureSeed();
  if (await currentStaff()) redirect("/counter");

  const note =
    query.reset === "1"
      ? "Password changed. Sign in with the new one."
      : query.invite === "1"
        ? "You are on the team. Sign in with your new password."
        : query.verified === "1"
          ? "Email verified. Sign in to continue."
          : "";

  return (
    <main className="specimen-grid grid min-h-screen place-items-center bg-wall px-5 py-10 text-shopink">
      <div className="w-full max-w-sm">
        <Link href="/" className="inline-flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-[14px] bg-lime shadow-[inset_0_-1px_0_rgba(20,20,16,0.12)]">
            <span className="h-2.5 w-2.5 rounded-full bg-shopink" />
          </span>
          <span className="font-display text-[18px] font-medium tracking-[-0.03em]">{brand.name}</span>
          <span className="rounded-full border border-shopink/12 bg-sheet px-2.5 py-0.5 text-[10.5px] font-medium text-muted">
            staff
          </span>
        </Link>

        <h1 className="mt-8 font-display text-[44px] leading-[0.95] font-medium tracking-[-0.05em]">
          Sign in
        </h1>
        <p className="mt-1.5 text-[13.5px] text-muted">Open the counter on the shop tablet.</p>

        {query.slow === "1" ? (
          <p role="alert" className="mt-4 rounded-xl border border-warning/30 bg-warning-bg px-4 py-3 text-[12px] text-warning">
            Too many tries. Wait a minute and try again.
          </p>
        ) : null}
        {note ? (
          <p role="status" className="mt-4 rounded-xl border border-lime/35 bg-lime/[0.12] px-4 py-3 text-[12px] leading-relaxed text-shopink">
            {note}
          </p>
        ) : null}

        <div className="mt-6 rounded-[28px] border border-shopink/14 bg-sheet p-5 shadow-[0_24px_54px_-32px_rgba(20,20,16,0.2)] sm:p-6">
          <LoginForm />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-muted">
          <Link href="/staff/forgot" className="transition hover:text-shopink">
            Forgot password?
          </Link>
          <Link href="/staff/invite" className="transition hover:text-shopink">
            Have an invite?
          </Link>
        </div>

        <Link
          href="/signup"
          className="press mt-3 flex items-center justify-between gap-3 rounded-[22px] border border-lime bg-sheet px-4 py-3 text-[12.5px] text-shopink shadow-[0_12px_28px_-20px_rgba(20,20,16,0.16)] transition hover:bg-lime/15"
        >
          <span>
            New shop? <span className="text-muted">Pick a kind and open a join page.</span>
          </span>
          <span className="shrink-0 font-semibold text-shopink">Create →</span>
        </Link>

        {process.env.NODE_ENV !== "production" ? (
          <Link href="/staff/outbox" className="mt-3 block text-[11.5px] text-muted transition hover:text-shopink">
            Local email outbox
          </Link>
        ) : null}

        <Link href="/" className="mt-6 block text-[12px] text-muted transition hover:text-shopink">
          ← Back to the site
        </Link>
      </div>
    </main>
  );
}
