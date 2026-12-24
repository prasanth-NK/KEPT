"use client";

import { useActionState, useState } from "react";
import { googleAction, rateAction } from "@/app/rate/[id]/[token]/actions";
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
      <div className="rounded-[26px] border border-shopink/14 bg-sheet p-6 shadow-[0_18px_40px_-28px_rgba(20,20,16,0.18)]">
        <div className="text-[10.5px] font-medium uppercase tracking-[0.2em] text-muted">{shopName}</div>
        <h2 className="mt-2 font-display text-[24px] tracking-[-0.03em]">Thank you, {memberName}.</h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
          You rated this visit {state.rating} of 5. The owner can read it. It is not public.
        </p>

        {googleUrl ? (
          <form action={googleAction} className="mt-5">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="token" value={token} />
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
          <p className="mt-4 rounded-xl border border-shopink/10 bg-wall/70 px-3.5 py-3 text-[12.5px] leading-relaxed text-muted">
            Your rating stays private. The shop sees it and can make it right.
          </p>
        )}
      </div>
    );
  }

  return (
    <form action={action} className="rounded-[26px] border border-shopink/14 bg-sheet p-6 shadow-[0_18px_40px_-28px_rgba(20,20,16,0.18)]">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="token" value={token} />

      <div className="text-[10.5px] font-medium uppercase tracking-[0.2em] text-muted">{shopName}</div>
      <h2 className="mt-2 font-display text-[23px] leading-[1.12] tracking-[-0.03em]">
        How was your visit, {memberName}?
      </h2>

      <fieldset className="mt-5">
        <legend className="sr-only">Rating from 1 to 5 stars</legend>
        <div className="grid grid-cols-5 gap-2">
          {STARS.map((star) => {
            const active = star <= rating;
            return (
              <label
                key={star}
                className={`press flex cursor-pointer items-center justify-center rounded-2xl border py-2.5 transition ${
                  active
                    ? "border-shopink bg-lime/25 text-shopink shadow-[0_8px_18px_-12px_rgba(20,20,16,0.4)]"
                    : "border-shopink/12 bg-wall/70 text-muted hover:border-shopink/30 hover:text-shopink"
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
                <span aria-hidden="true" className="text-[26px] leading-none">
                  {active ? "★" : "☆"}
                </span>
                <span className="sr-only">{star} stars</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <label className="mt-5 block">
        <span className="text-[10.5px] font-medium uppercase tracking-[0.2em] text-muted">
          A note for the owner (optional)
        </span>
        <textarea
          name="comment"
          rows={3}
          maxLength={500}
          placeholder="What was good? What could be better?"
          className="mt-2 w-full resize-none rounded-2xl border border-shopink/16 bg-wall/65 px-3.5 py-2.5 text-[14px] leading-relaxed text-shopink outline-none transition placeholder:text-muted/65 focus:border-shopink focus:bg-sheet"
        />
      </label>

      {state.error ? (
        <p role="alert" className="mt-3 text-[12.5px] text-danger">
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending || rating === 0}
        className="press mt-5 w-full rounded-full bg-lime px-4 py-3 text-[14px] font-semibold text-shopink transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-45"
      >
        {pending ? "Sending…" : "Send rating"}
      </button>

      <p className="mt-3 text-center text-[11.5px] leading-relaxed text-muted">
        Your rating is private.{googleUrl ? " You can also review the shop on Google." : ""}
      </p>
    </form>
  );
}
