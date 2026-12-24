"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { googleAction, rateAction } from "@/app/rate/[id]/[token]/actions";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { emptyRateState } from "@/lib/forms";

type Props = {
  id: string;
  token: string;
  shopName: string;
  memberName: string;
  googleUrl: string;
};

const STARS = [1, 2, 3, 4, 5];

export default function ReviewForm({ id, token, shopName, memberName, googleUrl }: Props) {
  const [state, action, pending] = useActionState(rateAction, emptyRateState);
  const [rating, setRating] = useState(0);

  if (state.done) {
    return (
      <div className="rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-6 shadow-[var(--kept-shadow-sm)]">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="success">✓ Rating sent</Badge>
          <Badge variant="neutral">{state.rating} of 5 stars</Badge>
        </div>

        <h2 className="mt-4 text-[26px] leading-tight tracking-[-0.03em]">
          <span className="font-light">Thank you,</span>{" "}
          <span className="font-extrabold">{memberName}.</span>
        </h2>
        <p className="mt-2 text-[15px] leading-[22px] text-[var(--kept-ink-muted)]">
          You rated this visit {state.rating} of 5. The shop owner can read your note. It is not
          public.
        </p>

        {googleUrl ? (
          <div className="mt-5 border-t border-[var(--kept-border)] pt-5">
            <h3 className="m-0 text-[16px] font-bold text-[var(--kept-ink)]">
              Leave a Google review
            </h3>
            <p className="mt-1.5 text-[14px] leading-[20px] text-[var(--kept-ink-muted)]">
              If you would like to share your experience publicly, you can post a review on Google.
            </p>
            <form action={googleAction} className="mt-4">
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="token" value={token} />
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
            Your rating stays private. {shopName} sees it and can make it right.
          </p>
        )}

        <div className="mt-5 text-center">
          <Link
            href="/"
            className="text-[14px] font-semibold text-[var(--kept-ink)] underline underline-offset-4"
          >
            Done
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      action={action}
      className="rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-6 shadow-[var(--kept-shadow-sm)]"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="token" value={token} />

      <h2 className="m-0 text-[26px] leading-[1.12] tracking-[-0.03em]">
        <span className="font-light">How was your visit,</span>
        <br />
        <span className="font-extrabold">{memberName}?</span>
      </h2>
      <p className="mt-2 text-[14.5px] text-[var(--kept-ink-muted)]">Tap a score from 1 to 5.</p>

      <fieldset className="mt-4">
        <legend className="sr-only">Rating from 1 to 5 stars</legend>
        <div className="grid grid-cols-5 gap-2">
          {STARS.map((star) => {
            const selected = star <= rating;
            return (
              <label
                key={star}
                className={`flex min-h-[60px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[14px] border-2 transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--kept-focus-ring)] ${
                  selected
                    ? "border-[var(--kept-ink)] bg-[var(--kept-green-soft)] text-[var(--kept-ink)]"
                    : "border-[var(--kept-border)] bg-[var(--kept-bg)] text-[var(--kept-ink-muted)] hover:border-[var(--kept-border-strong)] hover:text-[var(--kept-ink)]"
                }`}
              >
                <input
                  type="radio"
                  name="rating"
                  value={star}
                  required
                  checked={rating === star}
                  onChange={() => setRating(star)}
                  className="sr-only"
                />
                <span aria-hidden="true" className="text-[20px] leading-none">
                  {selected ? "★" : "☆"}
                </span>
                <span className="text-[13px] font-bold">{star}</span>
                <span className="sr-only">{star} stars</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-5">
        <label htmlFor="review-comment" className="kept-field-label">
          A note for the shop <span className="font-normal text-[var(--kept-ink-muted)]">(optional)</span>
        </label>
        <textarea
          id="review-comment"
          name="comment"
          rows={3}
          maxLength={500}
          placeholder="What was good? What could be better?"
          className="kept-input min-h-[96px] resize-none"
        />
      </div>

      {state.error ? (
        <Alert variant="error" className="mt-4">
          {state.error}
        </Alert>
      ) : null}

      <button
        type="submit"
        disabled={pending || rating === 0}
        className="kept-btn kept-btn-primary kept-btn-lg mt-5 w-full"
      >
        {pending ? "Sending…" : "Send rating →"}
      </button>

      <p className="mt-3 m-0 text-center text-[13px] leading-[19px] text-[var(--kept-ink-muted)]">
        Your rating is private and goes to the shop.
        {googleUrl ? " You can also review the shop on Google." : ""}
      </p>
    </form>
  );
}
