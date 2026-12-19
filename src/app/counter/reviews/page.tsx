import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { listReviews, reviewSummary } from "@/lib/reviews";
import { ensureSeed } from "@/lib/seed";
import CounterPageHeader from "@/components/counter/CounterPageHeader";

export const dynamic = "force-dynamic";

function shortDate(ms: number): string {
  return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function Stars({ rating }: { rating: number }) {
  return (
    <span role="img" aria-label={`${rating} of 5 stars`} className="text-[14px] tracking-[0.08em]">
      {[1, 2, 3, 4, 5].map((star) => (
        <span key={star} aria-hidden="true" className={star <= rating ? "text-shopink" : "text-muted"}>
          {star <= rating ? "★" : "☆"}
        </span>
      ))}
    </span>
  );
}

export default async function ReviewsPage() {
  await ensureSeed();
  const { shop } = await requireStaff();
  const [reviews, summary] = await Promise.all([listReviews(shop.id), reviewSummary(shop.id)]);

  return (
    <>
      <CounterPageHeader
        eyebrow="Reviews"
        title="Reviews"
        description={
          summary.count === 0
            ? "No rating yet."
            : `${summary.count} private ${summary.count === 1 ? "rating" : "ratings"} · ${summary.average.toFixed(1)} of 5 on average.`
        }
      >
        <Link
          href="/counter/shop"
          className="rounded-full border border-shopink/15 bg-bg px-4 py-2.5 text-[14px] font-medium text-shopink transition hover:bg-sandstone"
        >
          Google link settings
        </Link>
      </CounterPageHeader>

      {!shop.google_review_url ? (
        <div className="mt-4 rounded-2xl border border-warning/30 bg-warning-bg px-4 py-3">
          <p className="text-[14px] leading-relaxed text-warning">
            Add your Google review link on the Shop page. Until then, no rating invite goes out.
          </p>
        </div>
      ) : null}

      {reviews.length === 0 ? (
        <div className="mt-4 rounded-[24px] bg-surface p-6">
          <p className="text-[14px] text-paper/90">No one has rated a visit yet.</p>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
            After {shop.review_after_visits} visits, the card asks for a private rating.
          </p>
        </div>
      ) : (
        <ul className="mt-5 space-y-3">
          {reviews.map((review) => (
            <li key={review.id} className="rounded-[36px] bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Stars rating={review.rating} />
                  {review.rating <= 3 ? (
                    <span className="rounded-full border border-warning/30 bg-warning-bg px-2 py-0.5 text-[10px] uppercase tracking-[0.12em] text-warning">
                      Private
                    </span>
                  ) : null}
                </div>
                <span className="text-[12px] text-muted">{shortDate(review.createdMs)}</span>
              </div>

              <div className="mt-2 text-[14px] text-paper/90">
                {review.memberName}
                <span className="ml-2 font-mono text-[12px] text-muted">{review.memberCode}</span>
              </div>

              {review.comment ? (
                <p className="mt-2 rounded-xl border border-line bg-ink/50 px-3 py-2.5 text-[14px] leading-relaxed text-muted">
                  {review.comment}
                </p>
              ) : (
                <p className="mt-2 text-[14px] text-muted">No note.</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
