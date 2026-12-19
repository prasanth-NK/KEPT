"use client";

import { useEffect, useRef, useState } from "react";
import type { CardFace } from "@/lib/cards/engine";

const WINDOW_MS = 20_000;

/** Wait longer after each failure. The last value repeats. */
const RETRY_SECONDS = [2, 4, 8, 15, 30];

type Props = {
  url: string;
  initialCode: string;
  initialEndsAt: number;
  initialServerMs: number;
  shopName: string;
  memberName: string;
  memberCode: string;
  face: CardFace;
};

export default function MemberCode(props: Props) {
  const [code, setCode] = useState(props.initialCode);
  const [remaining, setRemaining] = useState(
    Math.max(0, props.initialEndsAt - props.initialServerMs),
  );
  const [error, setError] = useState("");
  const [retryIn, setRetryIn] = useState(0);
  const endsRef = useRef(props.initialEndsAt);
  const skewRef = useRef(props.initialServerMs - Date.now());
  const retryAtRef = useRef(0);
  const attemptRef = useRef(0);
  const fatalRef = useRef(false);

  useEffect(() => {
    let stopped = false;
    let loading = false;

    const retryNow = () => {
      retryAtRef.current = 0;
      attemptRef.current = 0;
      setRetryIn(0);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") retryNow();
    };

    window.addEventListener("online", retryNow);
    document.addEventListener("visibilitychange", onVisible);

    const timer = setInterval(async () => {
      if (fatalRef.current) return;

      const left = endsRef.current - (Date.now() + skewRef.current);
      setRemaining(Math.max(0, left));

      const wait = Math.max(0, Math.ceil((retryAtRef.current - Date.now()) / 1000));
      setRetryIn(wait);

      if (left > 0 || loading || wait > 0) return;

      loading = true;
      try {
        const response = await fetch(props.url, { cache: "no-store" });
        if (stopped) return;

        if (response.status === 404) {
          fatalRef.current = true;
          setError("This code link is no longer active. Ask the shop for help.");
          return;
        }
        if (!response.ok) throw new Error("refresh failed");

        const data = (await response.json()) as { code: string; stepEndsAt: number; serverMs: number };
        if (stopped) return;

        skewRef.current = data.serverMs - Date.now();
        endsRef.current = data.stepEndsAt;
        setCode(data.code);
        setRemaining(Math.max(0, data.stepEndsAt - (Date.now() + skewRef.current)));
        setError("");
        setRetryIn(0);
        attemptRef.current = 0;
        retryAtRef.current = 0;
      } catch {
        if (stopped) return;
        const seconds = RETRY_SECONDS[Math.min(attemptRef.current, RETRY_SECONDS.length - 1)];
        attemptRef.current += 1;
        retryAtRef.current = Date.now() + seconds * 1000;
        setRetryIn(seconds);
        setError(`Could not refresh. Retrying in ${seconds}s.`);
      } finally {
        loading = false;
      }
    }, 300);

    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("online", retryNow);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [props.url]);

  const progress = Math.max(0, Math.min(100, (remaining / WINDOW_MS) * 100));

  return (
    <div className="mx-auto w-full max-w-sm space-y-4">
      <div className="overflow-hidden rounded-[28px] border border-white/10 bg-shopink p-6 text-wall shadow-[0_26px_54px_-26px_rgba(20,20,16,0.48)]">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-lime">
            <span className="h-1.5 w-1.5 rounded-full bg-lime" aria-hidden="true" />
            Live check-in code
          </span>
          <span className="font-mono text-[11px] text-wall/75">{props.memberCode}</span>
        </div>

        <div
          data-testid="member-code"
          className="mt-6 text-center font-mono text-[46px] font-semibold leading-none tracking-[0.16em] text-wall tabular-nums"
        >
          {code}
        </div>

        <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-white/12">
          <div
            className="h-full rounded-full bg-lime transition-[width] duration-300 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="mt-2.5 text-center font-mono text-[11px] text-wall/70">
          {error && retryIn > 0 ? `Retrying in ${retryIn}s` : `New code in ${Math.ceil(remaining / 1000)}s`}
        </div>

        {error ? (
          <p role="alert" aria-live="polite" className="mt-3 text-center text-[11.5px] leading-relaxed text-[#ffd1c9]">
            {error}
          </p>
        ) : null}
      </div>

      <div className="rounded-[26px] border border-shopink/14 bg-sheet p-5 shadow-[0_16px_38px_-26px_rgba(20,20,16,0.18)]">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-display text-[16px] font-medium text-shopink">{props.memberName}</span>
          <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted">{props.shopName}</span>
        </div>

        {props.face.coupon ? (
          <div className="mt-3">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">{props.face.label}</span>
              <span className={`font-mono text-[11px] font-semibold ${props.face.ready ? "text-bottledeep" : "text-muted"}`}>
                {props.face.status}
              </span>
            </div>
            <div className="mt-2 font-display text-[22px] font-medium leading-snug">{props.face.reward}</div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-quiet">{props.face.details}</p>
            {props.face.endsMs > 0 ? (
              <div className="mt-3 border-t border-shopink/10 pt-3 text-[12px] text-quiet">
                Valid until{" "}
                {new Date(props.face.endsMs).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  timeZone: "UTC",
                })}
              </div>
            ) : null}
          </div>
        ) : (
          <>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-display text-[32px] font-semibold leading-none tracking-[-0.03em] tabular-nums">
                {props.face.value}
              </span>
              <span className="text-[12.5px] text-quiet">
                {props.face.target} {props.face.unit}
              </span>
            </div>

            {props.face.dots ? (
              <div className="mt-3.5 flex flex-wrap gap-1.5">
                {Array.from({ length: props.face.total }).map((_, index) => (
                  <span
                    key={index}
                    className={`h-3 w-3 rounded-full ${index < props.face.earned ? "border border-shopink bg-lime" : "border border-shopink/25 bg-wall"}`}
                  />
                ))}
              </div>
            ) : (
              <div className="mt-2 text-[12px] text-quiet">{props.face.toGo}</div>
            )}

            <div className="mt-3.5 border-t border-shopink/10 pt-3 text-[13px] font-medium text-shopink">
              {props.face.reward}
            </div>
            {props.face.details ? (
              <div className="mt-1 text-[11.5px] text-quiet">{props.face.details}</div>
            ) : null}
            {props.face.endsMs > 0 ? (
              <div className="mt-2 text-[11.5px] text-muted">
                {props.face.kind === "membership" ? "Renews" : "Valid until"}{" "}
                {new Date(props.face.endsMs).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  timeZone: "UTC",
                })}
              </div>
            ) : null}
          </>
        )}
      </div>

      <p className="text-center text-[12px] leading-relaxed text-quiet">
        {props.face.coupon
          ? "Show this screen at the counter. The coupon works once."
          : props.face.kind === "points"
            ? "Show this screen at the counter. One visit adds your points. The number changes every 20 seconds."
            : "Show this screen at the counter. The number changes every 20 seconds."}
      </p>
    </div>
  );
}
