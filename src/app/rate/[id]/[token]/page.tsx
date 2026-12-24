import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ReviewForm from "@/components/ReviewForm";
import { getInvite } from "@/lib/reviews";
import { googleAction } from "./actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Rate your visit · Kept",
  robots: { index: false, follow: false },
};

export default async function RatePage({
  params,
}: {
  params: Promise<{ id: string; token: string }>;
}) {
  const { id, token } = await params;
  const invite = await getInvite(id, token);
  if (!invite) notFound();

  const expired = invite.usedMs === null && invite.expiresMs <= Date.now();

  return (
    <div className="min-h-screen bg-wall text-shopink">
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-10">
        <div className="mb-6 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-shopink/12 bg-sheet px-3.5 py-1 text-[10px] font-medium uppercase tracking-[0.22em] text-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-lime" />
            Private rating
          </div>
          <h1 className="mt-3 font-display text-[30px] leading-[1.02] font-medium tracking-[-0.04em]">
            {invite.shopName}
          </h1>
        </div>

        {invite.usedMs !== null ? (
          <div className="rounded-[26px] border border-shopink/14 bg-sheet p-6 shadow-[0_18px_40px_-28px_rgba(20,20,16,0.18)]">
            <h2 className="font-display text-[22px] tracking-[-0.03em]">You already rated this visit.</h2>
            {invite.rating ? (
              <p className="mt-2 text-[14px] leading-relaxed text-muted">You gave {invite.rating} of 5.</p>
            ) : null}

            {invite.rating && invite.googleReviewUrl ? (
              <form action={googleAction} className="mt-5">
                <input type="hidden" name="id" value={invite.id} />
                <input type="hidden" name="token" value={invite.token} />
                <button
                  type="submit"
                  className="press w-full rounded-full bg-lime px-4 py-3 text-[13.5px] font-semibold text-shopink transition hover:bg-accent-hover"
                >
                  Open Google review
                </button>
                <p className="mt-2.5 text-center text-[11.5px] text-muted">
                  Copy your words on the Google page. Two taps.
                </p>
              </form>
            ) : (
              <p className="mt-3 rounded-xl border border-shopink/10 bg-wall/70 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-muted">
                The owner can read it. It is not public.
              </p>
            )}
          </div>
        ) : expired ? (
          <div className="rounded-[26px] border border-shopink/14 bg-sheet p-6 shadow-[0_18px_40px_-28px_rgba(20,20,16,0.18)]">
            <h2 className="font-display text-[22px] tracking-[-0.03em]">This link has expired.</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">
              Ask the shop for a new card or a new link.
            </p>
          </div>
        ) : (
          <ReviewForm
            id={invite.id}
            token={invite.token}
            shopName={invite.shopName}
            memberName={invite.memberName}
            googleUrl={invite.googleReviewUrl ?? ""}
          />
        )}

        <Link href="/" className="mt-7 flex items-center justify-center gap-2 text-[12px] text-muted transition hover:text-shopink">
          <span className="h-2 w-2 rounded-full bg-lime" />
          Kept. · loyalty cards
        </Link>
      </main>
    </div>
  );
}
