import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ReviewForm from "@/components/ReviewForm";
import { Badge } from "@/components/ui/Badge";
import { BrandMark } from "@/components/ui/BrandWordmark";
import { brand } from "@/lib/brand";
import { getInvite } from "@/lib/reviews";
import { googleAction } from "./actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Rate your visit · ${brand.displayName}`,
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
  const initials =
    invite.shopName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "SP";

  return (
    <div className="min-h-screen bg-[var(--kept-surface)] text-[var(--kept-ink)]">
      <main className="mx-auto flex min-h-screen w-full max-w-[430px] flex-col justify-center px-5 py-10">
        <div className="mb-6 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-[14px] bg-[var(--kept-ink)] text-[15px] font-extrabold text-white">
            {initials}
          </div>
          <h1 className="mt-3 text-[22px] font-extrabold tracking-tight text-[var(--kept-ink)]">
            {invite.shopName}
          </h1>
          <p className="mt-1 m-0 text-[13.5px] text-[var(--kept-ink-muted)]">Private visit rating</p>
        </div>

        {invite.usedMs !== null ? (
          <div className="rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-6 shadow-[var(--kept-shadow-sm)]">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success">✓ Rating sent</Badge>
              {invite.rating ? <Badge variant="neutral">{invite.rating} of 5 stars</Badge> : null}
            </div>
            <h2 className="mt-4 text-[24px] font-bold leading-tight tracking-[-0.03em]">
              You already rated this visit.
            </h2>
            {invite.rating ? (
              <p className="mt-2 text-[15px] leading-[22px] text-[var(--kept-ink-muted)]">
                You gave {invite.rating} of 5. The shop owner can read your note. It is not public.
              </p>
            ) : null}

            {invite.rating && invite.googleReviewUrl ? (
              <div className="mt-5 border-t border-[var(--kept-border)] pt-5">
                <h3 className="m-0 text-[16px] font-bold text-[var(--kept-ink)]">
                  Leave a Google review
                </h3>
                <p className="mt-1.5 text-[14px] leading-[20px] text-[var(--kept-ink-muted)]">
                  If you would like to share your experience publicly, you can post a review on
                  Google.
                </p>
                <form action={googleAction} className="mt-4">
                  <input type="hidden" name="id" value={invite.id} />
                  <input type="hidden" name="token" value={invite.token} />
                  <button type="submit" className="kept-btn kept-btn-primary kept-btn-lg w-full">
                    Open Google review →
                  </button>
                  <p className="mt-2.5 text-center text-[13px] text-[var(--kept-ink-muted)]">
                    Copy your words on the Google page. Two taps.
                  </p>
                </form>
              </div>
            ) : (
              <p className="mt-4 rounded-[14px] border border-[var(--kept-border)] bg-[var(--kept-surface)] px-4 py-3 text-[14px] leading-[20px] text-[var(--kept-ink-muted)]">
                The owner can read it. It is not public.
              </p>
            )}
          </div>
        ) : expired ? (
          <div className="rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-6 text-center shadow-[var(--kept-shadow-sm)]">
            <h2 className="m-0 text-[22px] font-bold tracking-[-0.03em]">
              This link has expired.
            </h2>
            <p className="mt-2 text-[14.5px] leading-[21px] text-[var(--kept-ink-muted)]">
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

        <Link
          href="/"
          className="mt-7 flex items-center justify-center gap-2 text-[13px] text-[var(--kept-ink-muted)] transition-colors hover:text-[var(--kept-ink)]"
        >
          <BrandMark size="sm" />
          <span>{brand.name} · loyalty cards</span>
        </Link>
      </main>
    </div>
  );
}
