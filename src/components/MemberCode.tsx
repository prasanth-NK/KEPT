"use client";

import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import type { CardFace } from "@/lib/cards/engine";
import { prefersReducedMotion } from "@/lib/motion/spring";

const WINDOW_MS = 20_000;
const RETRY_SECONDS = [2, 4, 8, 15, 30];
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const EASE_IN_OUT = "cubic-bezier(0.65, 0, 0.35, 1)";

type Props = {
  url: string;
  initialCode: string;
  initialEndsAt: number;
  initialServerMs: number;
  shopName: string;
  memberName: string;
  memberCode: string;
  face: CardFace;
  appleWalletUrl?: string;
  googleWalletUrl?: string;
  cardBg?: string;
  cardFg?: string;
  cardAccent?: string;
  cardAccentText?: string;
  qrSvg?: string;
};

export default function MemberCode(props: Props) {
  const [code, setCode] = useState(props.initialCode);
  const [remaining, setRemaining] = useState(
    Math.max(0, props.initialEndsAt - props.initialServerMs),
  );
  const [error, setError] = useState("");
  const [retryIn, setRetryIn] = useState(0);
  const [showQr, setShowQr] = useState(false);

  const endsRef = useRef(props.initialEndsAt);
  const skewRef = useRef(props.initialServerMs - Date.now());
  const retryAtRef = useRef(0);
  const attemptRef = useRef(0);
  const fatalRef = useRef(false);

  const ringRef = useRef<HTMLSpanElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLSpanElement>(null);
  const lastSlotRef = useRef<HTMLDivElement>(null);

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

        const data = (await response.json()) as {
          code: string;
          stepEndsAt: number;
          serverMs: number;
        };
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

  // Trigger restrained Stamp landing / Reward ready feedback when earned stamps increase
  // or when opening a newly ready card, respecting prefers-reduced-motion.
  useEffect(() => {
    if (!props.face.dots) return;
    const key = `kept_seen_${props.memberCode}`;
    const prevRaw = typeof window !== "undefined" ? sessionStorage.getItem(key) : null;
    const prev = prevRaw !== null ? Number(prevRaw) : null;
    try {
      sessionStorage.setItem(key, String(props.face.earned));
    } catch {
      // Ignore storage failures
    }

    const increased = prev !== null && props.face.earned > prev;
    if (!increased && !props.face.ready) return;
    if (prefersReducedMotion()) {
      bannerRef.current?.animate([{ opacity: 0.4 }, { opacity: 1 }], {
        duration: 200,
        easing: EASE_OUT,
      });
      return;
    }

    if (increased && lastSlotRef.current) {
      lastSlotRef.current.animate(
        [{ transform: "scale(0.82)", opacity: 0.6 }, { transform: "scale(1)", opacity: 1 }],
        { duration: 220, easing: EASE_OUT },
      );
    }

    if (props.face.ready) {
      ringRef.current?.animate(
        [
          { transform: "scale(0.8)", opacity: 0.7 },
          { transform: "scale(1.9)", opacity: 0 },
        ],
        { duration: 620, easing: EASE_OUT },
      );
      bannerRef.current?.animate(
        [
          { transform: "translateY(8px)", opacity: 0 },
          { transform: "translateY(0px)", opacity: 1 },
        ],
        { duration: 360, easing: EASE_OUT, delay: 60 },
      );
      sheenRef.current?.animate(
        [
          { transform: "translateX(-110%)", opacity: 0 },
          { transform: "translateX(60%)", opacity: 0.55, offset: 0.4 },
          { transform: "translateX(260%)", opacity: 0 },
        ],
        { duration: 700, easing: EASE_IN_OUT, delay: 260 },
      );
    }
  }, [props.face.dots, props.face.earned, props.face.ready, props.memberCode]);

  const progress = Math.max(0, Math.min(100, (remaining / WINDOW_MS) * 100));
  const bg = props.cardBg || "#3B2A20";
  const fg = props.cardFg || "#FBF6EC";
  const accent = props.cardAccent || "#E8D3AE";
  const accentText = props.cardAccentText || "#3B2A20";

  return (
    <div className="mx-auto w-full max-w-[430px] space-y-4">
      {/* Check-in code card */}
      <div
        className="overflow-hidden rounded-[24px] p-5 shadow-[var(--kept-shadow-card)]"
        style={{ background: bg, color: fg }}
      >
        <div className="flex items-center justify-between gap-2 text-[13px]">
          <span className="inline-flex items-center gap-2 font-semibold">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: accent }}
              aria-hidden="true"
            />
            Live check-in code
          </span>
          <span className="opacity-80">Show at counter</span>
        </div>

        <div
          data-testid="member-code"
          className="mt-5 text-center font-mono text-[44px] font-semibold leading-none tracking-[0.14em] tabular-nums"
        >
          {code}
        </div>

        <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full transition-[width] duration-300 ease-linear"
            style={{ width: `${progress}%`, backgroundColor: accent }}
          />
        </div>

        <div className="mt-3.5 flex items-center justify-between gap-3">
          <span className="text-[13px] opacity-85">
            {error && retryIn > 0
              ? `Retrying in ${retryIn}s`
              : `New code in ${Math.ceil(remaining / 1000)}s`}
          </span>
          {props.qrSvg ? (
            <button
              type="button"
              onClick={() => setShowQr((v) => !v)}
              aria-expanded={showQr}
              className="min-h-[38px] cursor-pointer rounded-full bg-white/15 px-3.5 py-1.5 text-[13px] font-semibold transition-colors hover:bg-white/25"
              style={{ color: fg }}
            >
              {showQr ? "Hide QR code" : "Show QR code"}
            </button>
          ) : null}
        </div>

        {props.qrSvg ? (
          <div
            hidden={!showQr}
            className="mt-4 flex flex-col items-center rounded-[16px] bg-white p-4 text-center text-[var(--kept-ink)]"
          >
            <div
              className="w-[170px] [&_svg]:h-auto [&_svg]:w-full"
              aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: props.qrSvg }}
            />
            <p className="mt-2 m-0 text-[12.5px] text-[var(--kept-ink-muted)]">
              Show this to staff to stamp.
            </p>
          </div>
        ) : null}

        {error ? (
          <Alert variant="error" className="mt-3">
            {error}
          </Alert>
        ) : null}
      </div>

      {/* Main customer card progress box */}
      <div className="rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-5 shadow-[var(--kept-shadow-sm)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[14px] font-semibold text-[var(--kept-ink-muted)]">
              {props.memberName}
            </div>
            {props.face.coupon ? (
              <div className="mt-1 text-[24px] font-extrabold leading-tight tracking-tight text-[var(--kept-ink)]">
                {props.face.status}
              </div>
            ) : (
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-[32px] font-extrabold leading-none tracking-[-0.03em] tabular-nums text-[var(--kept-ink)]">
                  {props.face.value}
                </span>
                <span className="text-[15px] text-[var(--kept-ink-muted)]">
                  {props.face.target} {props.face.unit}
                </span>
              </div>
            )}
          </div>
          {props.face.toGo ? (
            <span
              className="rounded-full px-3 py-1 text-[13px] font-bold"
              style={
                props.face.ready
                  ? { backgroundColor: "var(--kept-green)", color: "var(--kept-ink)" }
                  : { backgroundColor: accent, color: accentText }
              }
            >
              {props.face.ready ? "Reward ready" : props.face.toGo}
            </span>
          ) : null}
        </div>

        {props.face.dots ? (
          <div className="mt-4 grid grid-cols-4 gap-2.5 sm:grid-cols-8">
            {Array.from({ length: props.face.total }).map((_, index) => {
              const filled = index < props.face.earned;
              const isLastFilled = filled && index === props.face.earned - 1;
              const isFinalSlot = index === props.face.total - 1;
              return (
                <div
                  key={index}
                  ref={isLastFilled ? lastSlotRef : undefined}
                  className="relative grid h-9 w-9 place-items-center rounded-full text-[13px] font-bold"
                  style={
                    filled
                      ? { backgroundColor: accent, color: accentText }
                      : {
                          border: isFinalSlot
                            ? "1.5px dashed var(--kept-border-input)"
                            : "1.5px solid var(--kept-border-strong)",
                          color: "var(--kept-ink-muted)",
                        }
                  }
                >
                  {isFinalSlot ? (
                    <span
                      ref={ringRef}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-full border-2 border-[var(--kept-green)] opacity-0"
                    />
                  ) : null}
                  {filled ? "✓" : isFinalSlot ? "★" : index + 1}
                </div>
              );
            })}
          </div>
        ) : null}

        {/* Reward banner */}
        <div
          ref={bannerRef}
          className="relative mt-4 overflow-hidden rounded-[14px] px-4 py-3 text-[14px]"
          style={
            props.face.ready
              ? { backgroundColor: accent, color: accentText }
              : { backgroundColor: "var(--kept-surface)", color: "var(--kept-ink)" }
          }
        >
          <span
            ref={sheenRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-2/5 opacity-0"
            style={{
              background:
                "linear-gradient(100deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.55) 50%, rgba(255,255,255,0) 100%)",
            }}
          />
          <span className="opacity-80">Next reward:</span>{" "}
          <strong className="font-bold">{props.face.reward}</strong>
        </div>

        {props.face.details ? (
          <p className="mt-2.5 m-0 text-[13px] text-[var(--kept-ink-muted)]">
            {props.face.details}
          </p>
        ) : null}
        {props.face.endsMs > 0 ? (
          <p className="mt-1.5 m-0 text-[12.5px] text-[var(--kept-ink-muted)]">
            {props.face.kind === "membership" ? "Renews" : "Valid until"}{" "}
            {new Date(props.face.endsMs).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
              timeZone: "UTC",
            })}
          </p>
        ) : null}

        {props.appleWalletUrl || props.googleWalletUrl ? (
          <div className="mt-4 space-y-2">
            {props.appleWalletUrl ? (
              <a
                href={props.appleWalletUrl}
                className="kept-btn kept-btn-dark kept-btn-lg w-full"
              >
                Add to Apple Wallet
              </a>
            ) : null}
            {props.googleWalletUrl ? (
              <a
                href={props.googleWalletUrl}
                className="kept-btn kept-btn-secondary w-full"
              >
                Add to Google Wallet
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
