"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { counterAction, toggleDoubleStampsAction } from "@/app/counter/actions";
import StampList from "@/components/counter/StampList";
import type { CardKind } from "@/lib/cards/kind";
import { emptyCounterState } from "@/lib/forms";

type CardHint = {
  serial: string;
  memberCode: string;
  memberName: string;
  codeToken: string | null;
};

type StampRow = {
  id: string;
  memberName: string;
  staffName: string | null;
  code: string;
  createdMs: number;
};

type ShopColors = {
  background: string;
  foreground: string;
  accent: string;
};

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

type QrReaderModule = typeof import("@zxing/browser");
let qrReaderLoads = 0;
let qrReaderFailed = false;

/**
 * Load the fallback QR reader. A failed dynamic import can stay cached under
 * its own URL, so after a failure the next try loads the same chunk again
 * with a new query, which the browser treats as a new download.
 */
async function loadQrReader(): Promise<QrReaderModule> {
  if (!qrReaderFailed) {
    try {
      return await import("@zxing/browser");
    } catch (error) {
      qrReaderFailed = true;
      throw error;
    }
  }
  qrReaderLoads += 1;
  const chunks = performance
    .getEntriesByType("resource")
    .map((entry) => entry.name)
    .filter((name) => /\/_next\/static\/chunks\/.*zxing.*\.js(\?.*)?$/.test(name));
  const chunk = chunks[chunks.length - 1];
  if (!chunk) {
    // Nothing to reload by URL. Try the normal import again.
    return import("@zxing/browser");
  }
  const url = new URL(chunk);
  url.searchParams.set("retry", String(qrReaderLoads));
  const loaded = (await import(/* webpackIgnore: true */ url.href)) as QrReaderModule;
  qrReaderFailed = false;
  return loaded;
}
/** A wallet QR holds only the card serial: the shop slug, a dash, 12 hex characters. */
const WALLET_SERIAL = /^[a-z0-9][a-z0-9-]{0,60}-[0-9a-f]{12}$/i;
const CODE_SLOTS = [0, 1, 2, 3, 4, 5];
const PREPAID_AMOUNTS = ["5.00", "10.00", "25.00", "50.00"];

type DetectedBarcode = { rawValue: string };
type BarcodeDetectorLike = { detect(source: CanvasImageSource): Promise<DetectedBarcode[]> };
type BarcodeDetectorCtor = new (options: { formats: string[] }) => BarcodeDetectorLike;

function CameraIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-4 w-4"
    >
      <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1-1.6h6.6l1 1.6h1.2A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5Z" />
      <circle cx="12" cy="12.5" r="3.2" />
    </svg>
  );
}

function ArrowIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

function ChevronLeftIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-3.5 w-3.5"
    >
      <path d="m14 6-6 6 6 6" />
    </svg>
  );
}

function CheckIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="m5 12 4.5 4.5L19 7" />
    </svg>
  );
}

function ArrowUpRightIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-3.5 w-3.5"
    >
      <path d="M7 17 17 7" />
      <path d="M8 7h9v9" />
    </svg>
  );
}

function playCounterChime(ok: boolean) {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = ok ? "sine" : "triangle";
    osc.frequency.setValueAtTime(ok ? 587.33 : 240, now);
    if (ok) osc.frequency.setValueAtTime(880, now + 0.075);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
    window.setTimeout(() => void ctx.close().catch(() => {}), 260);
  } catch {
    // Browser blocked Web Audio before gesture or lacks audio output; ignore safely.
  }
}

export default function CounterPanel({
  cards,
  stamps,
  latest,
  shopName,
  colors,
  kind = "stamps",
  paused = false,
  prepaidEnabled = false,
  initialDoubleStamps = false,
  scheduledHappyHour = false,
  locations = [],
  canManage = false,
}: {
  cards: CardHint[];
  stamps: StampRow[];
  latest: string;
  shopName: string;
  colors: ShopColors;
  kind?: CardKind;
  paused?: boolean;
  /** False hides the top-up button while prepaid is off for the trial. */
  prepaidEnabled?: boolean;
  initialDoubleStamps?: boolean;
  scheduledHappyHour?: boolean;
  locations?: Array<{ id: string; name: string }>;
  canManage?: boolean;
}) {
  const [state, action, pending] = useActionState(counterAction, emptyCounterState);
  const [memberCode, setMemberCode] = useState("");
  const [code, setCode] = useState("");
  const [prepaidAmount, setPrepaidAmount] = useState("10.00");
  const [view, setView] = useState<"entry" | "card">("entry");
  const [dismissedAt, setDismissedAt] = useState(0);
  const [query, setQuery] = useState("");
  const memberRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const entryRef = useRef<HTMLFormElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const autoSentRef = useRef(false);
  const prevCodeLenRef = useRef(0);
  const scanVideoRef = useRef<HTMLVideoElement>(null);
  const scanStreamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const scanSentRef = useRef(false);
  const scanRunRef = useRef(0);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState("");
  const [scanPreparing, setScanPreparing] = useState(false);
  const [scanFailure, setScanFailure] = useState<{ at: number; message: string } | null>(null);
  const scanSubmitRef = useRef(false);
  const lastResultWasScanRef = useRef(false);
  const [canScan, setCanScan] = useState(false);
  const [doubleStamps, setDoubleStamps] = useState(initialDoubleStamps);
  const [doubleBusy, setDoubleBusy] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const soundOnRef = useRef(true);
  const [locationId, setLocationId] = useState(locations.length === 1 ? locations[0].id : "");

  async function toggleDouble() {
    if (doubleBusy) return;
    setDoubleBusy(true);
    const target = !doubleStamps;
    setDoubleStamps(target);
    try {
      const res = await toggleDoubleStampsAction(target);
      setDoubleStamps(res.doubleStamps);
    } catch {
      setDoubleStamps(!target);
    } finally {
      setDoubleBusy(false);
    }
  }

  useEffect(() => {
    // Browsers without BarcodeDetector, such as Safari on iPhone and iPad,
    // still get the button. They load a QR reader only when the camera opens.
    setCanScan(Boolean(navigator.mediaDevices?.getUserMedia));
    try {
      const saved = window.localStorage.getItem("kept_counter_sound");
      if (saved === "off") {
        setSoundOn(false);
        soundOnRef.current = false;
      }
      const savedBranch = window.localStorage.getItem("kept_counter_location");
      if (savedBranch && locations.some((loc) => loc.id === savedBranch)) {
        setLocationId(savedBranch);
      } else if (locations.length === 1) {
        setLocationId(locations[0].id);
      }
    } catch {
      // Ignore storage errors in restricted contexts.
    }
  }, [locations]);

  function changeLocation(nextId: string) {
    setLocationId(nextId);
    try {
      window.localStorage.setItem("kept_counter_location", nextId);
    } catch {
      // Ignore storage errors.
    }
  }

  function toggleSound() {
    setSoundOn((prev) => {
      const next = !prev;
      soundOnRef.current = next;
      try {
        window.localStorage.setItem("kept_counter_sound", next ? "on" : "off");
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }

  // A result moves the phone view to the card. A failed lookup returns to the
  // keypad and focuses the field most likely to need a fix.
  useEffect(() => {
    if (state.at === 0) return;
    const fromScan = scanSubmitRef.current;
    scanSubmitRef.current = false;
    lastResultWasScanRef.current = fromScan;
    if (fromScan && state.error) setScanFailure({ at: state.at, message: state.error });
    else setScanFailure(null);

    if (soundOnRef.current) playCounterChime(Boolean(!state.error && state.member));
    setCode("");
    if (!state.error) setMemberCode("");
    if (state.member) {
      setView("card");
    } else {
      setView("entry");
      if (state.error && !fromScan) codeRef.current?.focus();
      else memberRef.current?.focus();
    }
  }, [state.at, state.error, state.member]);

  // The card can only take focus once that view has rendered. Move focus to
  // the card on a phone, or back to the till on a counter keyboard (the code
  // field when a code was wrong, the member field otherwise).
  useEffect(() => {
    if (state.at === 0 || view !== "card" || typeof window === "undefined") return;
    if (window.matchMedia("(min-width: 1024px)").matches) {
      if (state.error && !lastResultWasScanRef.current) codeRef.current?.focus({ preventScroll: true });
      else memberRef.current?.focus({ preventScroll: true });
    } else {
      cardRef.current?.focus({ preventScroll: true });
    }
  }, [state.at, view, state.error, state.member]);

  // When the sixth code digit lands and a member code is already there, send
  // once. A code typed before the member code waits for the submit button, so a
  // half-typed member code can never fire a lookup.
  useEffect(() => {
    const hadFullCode = prevCodeLenRef.current >= 6;
    prevCodeLenRef.current = code.length;
    if (code.length < 6 || memberCode.length < 4) autoSentRef.current = false;
    if (hadFullCode || paused || pending || autoSentRef.current) return;
    if (code.length !== 6 || memberCode.length < 4) return;
    const button = submitRef.current;
    if (!button || button.disabled) return;
    autoSentRef.current = true;
    button.form?.requestSubmit(button);
  }, [code, memberCode, pending, paused]);

  // On a phone the active card is the only panel in view. Put its top at the
  // top of the screen after a lookup, and return to the till for the next card.
  useEffect(() => {
    if (view !== "card" || typeof window === "undefined") return;
    if (!window.matchMedia("(max-width: 1023px)").matches) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    cardRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [view]);

  function startNextCard() {
    stopScan();
    setScanError("");
    setScanFailure(null);
    setDismissedAt(state.at);
    setView("entry");
    window.requestAnimationFrame(() => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      entryRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      memberRef.current?.focus({ preventScroll: true });
    });
  }

  function pickMemberCode(nextMemberCode: string) {
    setScanError("");
    setScanFailure(null);
    setMemberCode(nextMemberCode);
    setCode("");
    window.requestAnimationFrame(() => {
      codeRef.current?.focus({ preventScroll: true });
    });
  }

  function addDigit(digit: string) {
    if (code.length >= 6) return;
    setScanFailure(null);
    setCode(code + digit);
  }

  function stopScan() {
    scanRunRef.current += 1;
    setScanPreparing(false);
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    scanStreamRef.current?.getTracks().forEach((track) => track.stop());
    scanStreamRef.current = null;
    setScanning(false);
  }

  function sendScan(raw: string) {
    setScanError("");
    setScanFailure(null);
    scanSubmitRef.current = true;
    const data = new FormData();
    data.set("intent", "scan");
    data.set("scan", raw);
    data.set("serial", "");
    if (locationId) data.set("locationId", locationId);
    action(data);
  }

  async function startScan() {
    setScanError("");
    setScanFailure(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setScanError("This browser can't use the camera. Type both codes instead.");
      return;
    }

    // Ask for the camera straight from the tap. iPhone and iPad only allow it
    // inside a user gesture, so nothing is awaited before this call.
    const run = ++scanRunRef.current;
    scanSentRef.current = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (run !== scanRunRef.current) {
        // The counter left the page, or the camera was closed, while it opened.
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      scanStreamRef.current = stream;
      setScanning(true);
    } catch (error) {
      if (run !== scanRunRef.current) return;
      const name = error instanceof DOMException ? error.name : "";
      if (name === "NotFoundError" || name === "OverconstrainedError") {
        setScanError("No camera found. Type both codes instead.");
      } else if (name === "NotReadableError") {
        setScanError("Another app is using the camera. Close it, or type both codes.");
      } else {
        setScanError("The camera is blocked. Allow camera access in your browser settings, or type both codes.");
      }
    }
  }

  useEffect(() => {
    const stopTracks = () => {
      scanRunRef.current += 1;
      scanStreamRef.current?.getTracks().forEach((track) => track.stop());
      scanStreamRef.current = null;
      if (scanTimerRef.current !== null) {
        window.clearTimeout(scanTimerRef.current);
        scanTimerRef.current = null;
      }
    };
    // Leaving the page, or putting the browser in the background, turns the
    // camera light off.
    const onHidden = () => {
      if (document.visibilityState === "hidden") {
        stopTracks();
        setScanning(false);
      }
    };
    window.addEventListener("pagehide", stopTracks);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("pagehide", stopTracks);
      document.removeEventListener("visibilitychange", onHidden);
      stopTracks();
    };
  }, []);

  useEffect(() => {
    if (!scanning) return;
    const video = scanVideoRef.current;
    const stream = scanStreamRef.current;
    if (!video || !stream) return;

    // iPhone and iPad play the preview inline only with these attributes.
    video.setAttribute("playsinline", "true");
    video.setAttribute("webkit-playsinline", "true");
    video.muted = true;
    video.srcObject = stream;
    void video.play().catch(() => {});
    let stopped = false;

    // One QR read sends one scan, even if later frames read it again.
    const finish = (value: string) => {
      if (stopped || scanSentRef.current) return;
      scanSentRef.current = true;
      stopped = true;
      stopScan();
      sendScan(value);
    };

    const later = (tick: () => void) => {
      scanTimerRef.current = window.setTimeout(tick, 350);
    };

    const startNative = (Ctor: BarcodeDetectorCtor): boolean => {
      let detector: BarcodeDetectorLike;
      try {
        detector = new Ctor({ formats: ["qr_code"] });
      } catch {
        return false;
      }
      setScanPreparing(false);
      const tick = async () => {
        if (stopped) return;
        try {
          const found = await detector.detect(video);
          const value = found[0]?.rawValue;
          if (value) {
            finish(value);
            return;
          }
        } catch {
          // A frame that cannot be read is normal. Try the next one.
        }
        if (!stopped) later(() => void tick());
      };
      void tick();
      return true;
    };

    const startFallback = async () => {
      let reader: { decodeFromCanvas(canvas: HTMLCanvasElement): { getText(): string } };
      try {
        const { BrowserQRCodeReader } = await loadQrReader();
        reader = new BrowserQRCodeReader();
      } catch {
        if (stopped) return;
        stopScan();
        setScanError("The scanner didn't load. Try again, or type both codes.");
        return;
      }
      if (stopped) return;
      setScanPreparing(false);
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      const tick = () => {
        if (stopped) return;
        if (context && video.readyState >= 2 && video.videoWidth > 0) {
          // Large frames are scaled down so each read stays quick on a phone.
          const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
          canvas.width = Math.round(video.videoWidth * scale);
          canvas.height = Math.round(video.videoHeight * scale);
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          try {
            const value = reader.decodeFromCanvas(canvas).getText();
            if (value) {
              finish(value);
              return;
            }
          } catch {
            // No QR in this frame. Try the next one.
          }
        }
        later(tick);
      };
      tick();
    };

    const Ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    if (!Ctor || !startNative(Ctor)) {
      setScanPreparing(true);
      void startFallback();
    }

    return () => {
      stopped = true;
      if (scanTimerRef.current !== null) {
        window.clearTimeout(scanTimerRef.current);
        scanTimerRef.current = null;
      }
    };
  }, [scanning]);

  const scanFailureIsCurrent = Boolean(
    scanFailure && scanFailure.at === state.at && state.error && !(state.at !== dismissedAt && state.member),
  );
  const topMessage = scanError || (scanFailureIsCurrent && scanFailure ? scanFailure.message : "");

  const coupon = kind === "coupon";
  const points = kind === "points";
  const levels = kind === "levels";
  const spin = kind === "spin";
  const wallet = kind === "prepaid" || kind === "membership" || kind === "pack";
  const fallbackLabel = coupon
    ? "Use coupon"
    : points
      ? "Add points"
      : levels
        ? "Add visit"
        : spin
          ? "Add stamp"
          : wallet
            ? "Open card"
            : "Add stamp";
  const activeMember = state.at !== dismissedAt ? state.member : null;
  const member = activeMember;
  const face = member?.face ?? null;
  const ready = Boolean(member && face && !face.coupon && face.ready && (!spin || face.prize));
  const redeemLabel =
    face?.kind === "points"
      ? "Redeem reward and keep the rest"
      : face?.kind === "spin"
        ? "Redeem prize and restart the card"
        : "Redeem reward and restart the card";
  const footnote = coupon
    ? "A coupon works once. A code works once."
    : wallet
      ? "Open the card with the 20-second code, then use the buttons on the card."
      : levels
        ? "One visit per card every 3 hours. Every visit counts."
        : "One visit per card every 3 hours. A code works once.";

  const withToken = cards.filter(
    (card): card is CardHint & { codeToken: string } => Boolean(card.codeToken),
  );
  const trimmedQuery = query.trim().toLowerCase();
  const matchedCards = trimmedQuery
    ? withToken.filter((card) =>
        `${card.memberName} ${card.memberCode}`.toLowerCase().includes(trimmedQuery),
      )
    : withToken;
  const visibleCards = matchedCards.slice(0, 8);
  const hasTestCards = withToken.length > 0;

  return (
    <div className="mt-6 space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
        <form
          ref={entryRef}
          action={action}
          className={`counter-till relative flex-col scroll-mt-4 overflow-hidden rounded-[32px] border border-white/10 p-5 text-white shadow-[0_36px_80px_-52px_rgba(20,22,15,0.85)] sm:p-7 ${
            view === "card" ? "hidden lg:flex" : "flex"
          }`}
          style={{
            backgroundColor: "#1b1d19",
            backgroundImage:
              "radial-gradient(900px 420px at 100% -10%, rgba(142,212,98,0.20), transparent 60%), radial-gradient(600px 400px at -10% 110%, rgba(43,160,255,0.10), transparent 55%)",
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.035]"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,0.9) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.9) 1px, transparent 1px)",
              backgroundSize: "32px 32px",
            }}
          />

          <div className="relative flex flex-1 flex-col">
            <input type="hidden" name="locationId" value={locationId} />
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-lime">
                  New visit
                </p>
                <h2 className="mt-1.5 font-display text-[25px] leading-none font-medium tracking-[-0.04em] text-white sm:text-[28px]">
                  {canScan ? "Scan or key in" : "Key in the card"}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {locations.length > 0 ? (
                  <div className="relative inline-flex items-center">
                    <select
                      aria-label="Counter branch"
                      value={locationId}
                      onChange={(event) => changeLocation(event.target.value)}
                      disabled={paused || pending}
                      className="till-field h-11! min-h-11! max-w-[180px] appearance-none! truncate rounded-full! border! border-white/15! bg-white/[0.06]! pl-3.5! pr-8! py-0! text-[12px] font-medium text-white/90! transition hover:border-white/35! focus:border-lime! disabled:opacity-50"
                    >
                      {locations.length > 1 ? (
                        <option value="" className="bg-[#1b1d19] text-white">
                          Branch: Any
                        </option>
                      ) : null}
                      {locations.map((loc) => (
                        <option key={loc.id} value={loc.id} className="bg-[#1b1d19] text-white">
                          {loc.name}
                        </option>
                      ))}
                    </select>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="pointer-events-none absolute right-3 h-3.5 w-3.5 text-white/60"
                    >
                      <path d="m4.5 6.5 3.5 3.5 3.5-3.5" />
                    </svg>
                  </div>
                ) : null}
                {scheduledHappyHour && !doubleStamps && (kind === "stamps" || kind === "spin" || kind === "points") ? (
                  <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-lime/45 bg-lime/15 px-3.5 text-[12px] font-semibold text-lime">
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-lime" />
                    Scheduled 2x ON
                  </span>
                ) : null}
                {canManage && (kind === "stamps" || kind === "spin" || kind === "points") ? (
                  <button
                    type="button"
                    onClick={() => void toggleDouble()}
                    disabled={paused || pending || doubleBusy}
                    aria-pressed={doubleStamps}
                    className={`press inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold transition disabled:opacity-50 ${
                      doubleStamps
                        ? "border-lime bg-lime text-shopink"
                        : "border-white/15 bg-white/[0.06] text-white/75 hover:border-white/35 hover:text-white"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${doubleStamps ? "bg-shopink" : "bg-white/40"}`}
                    />
                    {doubleStamps ? "2x Happy Hour ON" : "2x Stamps"}
                  </button>
                ) : null}
                {canScan ? (
                  <button
                    type="button"
                    onClick={() => (scanning ? stopScan() : void startScan())}
                    disabled={paused || pending}
                    className="press inline-flex min-h-11 items-center gap-2 rounded-full border border-lime/35 bg-lime/10 px-4 text-[13px] font-semibold text-lime transition hover:border-lime/60 hover:bg-lime/15 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <CameraIcon />
                    {scanning ? "Stop camera" : "Scan card"}
                  </button>
                ) : null}
              </div>
            </div>

            {topMessage ? (
              <p
                role="alert"
                className="mt-4 rounded-xl border border-coral/40 bg-coral/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-[#ffd1c9]"
              >
                {topMessage}
              </p>
            ) : null}

            {scanning ? (
              <div className="relative mt-5 overflow-hidden rounded-[24px] border border-white/10 bg-black">
                <video
                  ref={scanVideoRef}
                  muted
                  playsInline
                  autoPlay
                  className="h-[280px] w-full object-cover sm:h-[340px]"
                />
                <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(0,0,0,0.55)_100%)]" />
                  <div className="absolute left-1/2 top-1/2 h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-[26px] border border-lime/60 sm:h-52 sm:w-52">
                    <span className="absolute -left-px -top-px h-6 w-6 rounded-tl-[24px] border-l-2 border-t-2 border-lime" />
                    <span className="absolute -right-px -top-px h-6 w-6 rounded-tr-[24px] border-r-2 border-t-2 border-lime" />
                    <span className="absolute -bottom-px -left-px h-6 w-6 rounded-bl-[24px] border-b-2 border-l-2 border-lime" />
                    <span className="absolute -bottom-px -right-px h-6 w-6 rounded-br-[24px] border-b-2 border-r-2 border-lime" />
                    <span className="counter-scan-line absolute left-4 right-4 top-1/2 h-[2px] rounded-full bg-lime shadow-[0_0_18px_4px_rgba(142,212,98,0.5)]" />
                  </div>
                </div>
                {scanPreparing ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-center px-4"
                  >
                    <span className="rounded-full bg-white px-5 py-3 text-[13px] font-semibold text-shopink shadow-lg">
                      Getting the scanner ready…
                    </span>
                  </div>
                ) : null}
                <div className="relative border-t border-white/10 bg-black/70 px-4 py-3 text-[11.5px] text-white/70">
                  <span>Hold the QR inside the frame.</span>
                </div>
              </div>
            ) : null}
            <div className={scanning ? "lg:hidden" : "contents"}>
              <div className="mt-6 grid gap-6 md:grid-cols-[minmax(0,1fr)_200px] md:gap-x-5 md:gap-y-4">
                <div className="min-w-0 md:col-start-1 md:row-start-1">
                  <label className="block">
                    <span className="flex items-center justify-between gap-3 text-[10px] font-medium uppercase tracking-[0.2em] text-white/60">
                      <span className="flex items-center gap-1.5">
                        Member code
                        {memberCode.length >= 4 ? (
                          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-lime text-shopink">
                            <CheckIcon className="h-2.5 w-2.5" />
                          </span>
                        ) : null}
                      </span>
                      <span className="text-[10px] font-normal normal-case tracking-normal text-white/65">
                        {cards.length > 0 ? "Type or tap below" : "On their card page"}
                      </span>
                    </span>
                    <div className="relative mt-2">
                      <input
                        ref={memberRef}
                        name="memberCode"
                        value={memberCode}
                        onPaste={(event) => {
                          const pasted = event.clipboardData?.getData("text") ?? "";
                          if (
                            /\/card\/[^/\s]+\/[^/\s]+/i.test(pasted) ||
                            /^https?:\/\//i.test(pasted.trim()) ||
                            WALLET_SERIAL.test(pasted.trim())
                          ) {
                            event.preventDefault();
                            stopScan();
                            sendScan(pasted.trim());
                          }
                        }}
                        onChange={(event) => {
                          setScanFailure(null);
                          const raw = event.target.value;
                          if (/\/card\/[^/\s]+\/[^/\s]+/i.test(raw) || WALLET_SERIAL.test(raw.trim())) {
                            stopScan();
                            sendScan(raw.trim());
                            return;
                          }
                          setMemberCode(
                            raw
                              .toUpperCase()
                              .replace(/[^A-Z0-9]/g, "")
                              .slice(0, 8),
                          );
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && memberCode.length >= 4) {
                            event.preventDefault();
                            codeRef.current?.focus();
                          }
                        }}
                        autoCapitalize="characters"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="K4M8TA or USB scan"
                        className="till-field h-14 w-full rounded-[14px]! border-white/15! bg-white/[0.06]! pl-4 pr-11 font-mono text-[20px] tracking-[0.16em] text-white! uppercase placeholder:text-white/30 focus-visible:border-lime/85!"
                      />
                      {memberCode ? (
                        <button
                          type="button"
                          onClick={() => {
                            setMemberCode("");
                            memberRef.current?.focus();
                          }}
                          aria-label="Clear member code"
                          className="absolute right-2.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-[13px] text-white/60 transition hover:bg-white/10 hover:text-white"
                        >
                          ✕
                        </button>
                      ) : null}
                    </div>
                  </label>

                  {cards.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[10px] uppercase tracking-[0.14em] text-white/45">
                        Quick pick
                      </span>
                      {cards.slice(0, 4).map((card) => (
                        <button
                          key={card.serial}
                          type="button"
                          onClick={() => pickMemberCode(card.memberCode)}
                          disabled={paused || pending}
                          className={`inline-flex min-h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] transition disabled:opacity-40 ${
                            memberCode === card.memberCode
                              ? "border-lime bg-lime/20 text-lime"
                              : "border-white/12 bg-white/[0.05] text-white/75 hover:border-white/30 hover:text-white"
                          }`}
                        >
                          <span className="max-w-[9ch] truncate">{card.memberName}</span>
                          <span className="font-mono text-[10px] opacity-70">{card.memberCode}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <div className="mt-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[10px] font-medium uppercase tracking-[0.2em] text-white/60">
                        20-second code
                      </span>
                      <span className="font-mono text-[10px] font-normal text-white/65">
                        {code.length}/6 · {memberCode.length >= 4 ? "auto-submits on 6th digit" : "changes every 20s"}
                      </span>
                    </div>
                    <label className="relative mt-2 block rounded-[16px] focus-within:ring-2 focus-within:ring-lime/70 focus-within:ring-offset-2 focus-within:ring-offset-[#1b1d19]">
                      <span aria-hidden="true" className="grid grid-cols-6 gap-1.5">
                        {CODE_SLOTS.map((index) => {
                          const digit = code[index];
                          const active = index === Math.min(code.length, 5);
                          return (
                            <span
                              key={index}
                              className={`grid h-14 place-items-center rounded-[12px] border font-mono text-[24px] font-medium ${
                                digit
                                  ? "border-lime/60 bg-white/[0.10] text-white"
                                  : active
                                    ? "border-lime/45 bg-white/[0.06] text-white"
                                    : "border-white/10 bg-white/[0.03] text-white/25"
                              }`}
                            >
                              {digit ?? (
                                active ? (
                                  <span className="h-1.5 w-1.5 rounded-full bg-lime" />
                                ) : (
                                  <span className="h-1 w-3 rounded-full bg-white/15" />
                                )
                              )}
                            </span>
                          );
                        })}
                      </span>
                      <input
                        ref={codeRef}
                        name="code"
                        value={code}
                        onChange={(event) => {
                          setScanFailure(null);
                          setCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                        }}
                        inputMode="none"
                        autoComplete="one-time-code"
                        maxLength={6}
                        aria-label="20-second code"
                        className="absolute inset-0 z-10 h-full w-full cursor-text opacity-0"
                      />
                    </label>
                  </div>

                  {paused ? (
                    <p className="mt-4 rounded-xl border border-warning/30 bg-warning-bg px-3.5 py-2.5 text-[12.5px] leading-relaxed text-warning">
                      The counter is paused. New visits and rewards are closed until the shop
                      subscribes.
                    </p>
                  ) : null}

                  {state.error && !member && !scanFailureIsCurrent ? (
                    <p
                      role="alert"
                      className="mt-4 rounded-xl border border-coral/40 bg-coral/10 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#ffd1c9]"
                    >
                      {state.error}
                    </p>
                  ) : null}
                </div>

                <div className="min-w-0 md:col-start-2 md:row-span-2 md:row-start-1 md:self-start">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-medium uppercase tracking-[0.2em] text-white/60">
                    <span>Keypad</span>
                    <span className="font-normal tracking-normal text-white/65">6 digits</span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {KEYS.map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => addDigit(key)}
                        disabled={paused || pending}
                        className="press h-14 rounded-[16px] border border-white/10 bg-white/[0.055] font-mono text-[22px] font-medium text-white transition hover:border-lime/40 hover:bg-white/[0.09] disabled:opacity-40"
                      >
                        {key}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setCode("")}
                      disabled={paused || pending}
                      className="press h-14 rounded-[16px] border border-white/10 text-[10.5px] font-medium uppercase tracking-[0.16em] text-white/65 transition hover:border-white/25 hover:text-white disabled:opacity-40"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => addDigit("0")}
                      disabled={paused || pending}
                      className="press h-14 rounded-[16px] border border-white/10 bg-white/[0.055] font-mono text-[22px] font-medium text-white transition hover:border-lime/40 hover:bg-white/[0.09] disabled:opacity-40"
                    >
                      0
                    </button>
                    <button
                      type="button"
                      onClick={() => setCode(code.slice(0, -1))}
                      disabled={paused || pending}
                      aria-label="Delete one digit"
                      className="press h-14 rounded-[16px] border border-white/10 text-[18px] text-white/65 transition hover:border-white/25 hover:text-white disabled:opacity-40"
                    >
                      ⌫
                    </button>
                  </div>
                </div>

                <div className="min-w-0 md:col-start-1 md:row-start-2">
                  <button
                    ref={submitRef}
                    type="submit"
                    name="intent"
                    value={wallet ? "open" : "stamp"}
                    disabled={paused || pending || memberCode.length < 4 || code.length !== 6}
                    aria-busy={pending}
                    className="press flex min-h-[56px] w-full items-center justify-between rounded-full bg-lime px-5 text-left text-[14px] font-semibold text-shopink transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/35"
                  >
                    <span>
                      {pending
                        ? "Working…"
                        : wallet
                          ? "Open card"
                          : (face?.actionLabel ?? fallbackLabel)}
                    </span>
                    <ArrowIcon />
                  </button>
                </div>
              </div>
            </div>

            {!scanning ? (
              <div className="mt-auto pt-7">
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <p className="text-[11.5px] leading-relaxed text-white/65">{footnote}</p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleSound}
                      aria-pressed={soundOn}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-white/75 transition hover:border-white/35 hover:text-white"
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${soundOn ? "bg-lime" : "bg-white/30"}`}
                      />
                      {soundOn ? "Sound on" : "Muted"}
                    </button>
                    <span className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1.5 text-[9.5px] font-medium uppercase tracking-[0.16em] text-white/65">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-lime"
                      />
                      Ready for the next card
                    </span>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <input type="hidden" name="serial" value={member?.serial ?? ""} />
        </form>

        <section
          ref={cardRef}
          tabIndex={-1}
          aria-labelledby="current-card-heading"
          className={`counter-card relative scroll-mt-4 flex-col overflow-hidden rounded-[32px] border border-shopink/10 bg-surface p-5 text-shopink sm:p-6 ${
            view === "entry" ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              {view === "card" ? (
                <button
                  type="button"
                  onClick={startNextCard}
                  className="press inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-shopink/15 bg-bg px-3.5 text-[11.5px] font-medium text-shopink transition hover:border-shopink/35 lg:hidden"
                >
                  <ChevronLeftIcon />
                  New card
                </button>
              ) : null}
              <h2
                id="current-card-heading"
                className="truncate text-[10px] font-medium uppercase tracking-[0.22em] text-muted"
              >
                Current card
              </h2>
            </div>
            <span className="flex items-center gap-2">
              {member ? (
                <button
                  type="button"
                  onClick={startNextCard}
                  className="hidden rounded-full border border-shopink/12 bg-bg px-2.5 py-1 text-[11px] font-medium text-muted transition hover:text-shopink lg:inline-flex"
                >
                  Clear
                </button>
              ) : null}
              <span className="inline-flex shrink-0 items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-muted">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${member ? "bg-lime" : "bg-shopink/20"}`}
                />
                {member ? "Live" : "Waiting"}
              </span>
            </span>
          </div>

          {member && face ? (
            <div className="mt-4 flex flex-1 flex-col">
              <div
                key={state.at}
                className="counter-pop relative overflow-hidden rounded-[26px] p-5"
                style={{
                  background: colors.background,
                  color: colors.foreground,
                  boxShadow: "0 28px 60px -36px rgba(20,22,15,0.55)",
                  border: "1px solid color-mix(in srgb, currentColor 12%, transparent)",
                }}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full"
                  style={{ background: colors.accent, opacity: 0.12 }}
                />

                <div className="relative flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-full"
                      style={{ background: colors.accent }}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ background: colors.background }}
                      />
                    </span>
                    <span className="truncate text-[13px] font-medium tracking-tight">
                      {shopName}
                    </span>
                  </span>
                  <span className="shrink-0 text-[9px] uppercase tracking-[0.22em] opacity-65">
                    {face.label}
                  </span>
                </div>

                <div className="relative mt-5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[9px] uppercase tracking-[0.2em] opacity-60">Member</div>
                    <div className="mt-1 truncate font-display text-[26px] leading-none font-medium tracking-[-0.04em]">
                      {member.name}
                    </div>
                  </div>
                  <span
                    className="shrink-0 rounded-full border px-2.5 py-1 font-mono text-[11px]"
                    style={{ borderColor: "color-mix(in srgb, currentColor 22%, transparent)" }}
                  >
                    {member.code}
                  </span>
                </div>

                {face.coupon ? (
                  <div className="relative mt-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="rounded-full px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-[0.12em]"
                        style={{ background: colors.accent, color: colors.background }}
                      >
                        {face.status}
                      </span>
                      <span className="text-[11px] opacity-65">{face.toGo}</span>
                    </div>
                    <div className="mt-3 text-[22px] leading-snug">{face.reward}</div>
                    <p className="mt-1.5 text-[12px] leading-relaxed opacity-70">{face.details}</p>
                    <div
                      className="mt-5 flex items-end justify-between border-t pt-3"
                      style={{ borderColor: "color-mix(in srgb, currentColor 14%, transparent)" }}
                    >
                      <div>
                        <div className="text-[9px] uppercase tracking-[0.18em] opacity-60">
                          Valid until
                        </div>
                        <div className="mt-1 text-[12px]">
                          {new Date(face.endsMs).toLocaleDateString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            timeZone: "UTC",
                          })}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[9px] uppercase tracking-[0.18em] opacity-60">
                          Use
                        </div>
                        <div className="mt-1 text-[12px]">Once</div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="relative mt-4">
                    <div className="flex items-end justify-between gap-3">
                      <div className="flex min-w-0 items-baseline gap-2">
                        <span
                          className={`font-display leading-[0.9] font-medium tracking-[-0.04em] tabular-nums ${
                            face.value.length > 5 ? "text-[34px]" : "text-[46px]"
                          }`}
                        >
                          {face.value}
                        </span>
                        <span className="text-[13px] opacity-70">{face.target}</span>
                      </div>
                      <div className="shrink-0 text-right text-[12px] leading-snug opacity-75">
                        {face.toGo}
                      </div>
                    </div>

                    {face.dots ? (
                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {Array.from({ length: face.total }).map((_, index) => (
                          <span
                            key={index}
                            className="h-3.5 w-3.5 rounded-full transition-colors duration-300"
                            style={{
                              background: index < face.earned ? colors.accent : "transparent",
                              border:
                                index < face.earned
                                  ? "none"
                                  : "1.5px solid color-mix(in srgb, currentColor 28%, transparent)",
                            }}
                          />
                        ))}
                      </div>
                    ) : null}

                    <div className="mt-4 text-[13px] leading-snug">
                      <span className="opacity-60">Reward · </span>
                      {face.reward}
                    </div>
                    {face.details ? (
                      <p className="mt-1.5 text-[11.5px] leading-relaxed opacity-65">
                        {face.details}
                      </p>
                    ) : null}

                    <div
                      className="mt-4 flex items-center gap-2 border-t pt-3 text-[12px]"
                      style={{ borderColor: "color-mix(in srgb, currentColor 14%, transparent)" }}
                    >
                      <span className="text-[9px] uppercase tracking-[0.18em] opacity-60">
                        Status
                      </span>
                      <span className="font-medium">{face.status}</span>
                    </div>
                  </div>
                )}
              </div>

              {state.error ? (
                <p
                  role="alert"
                  className="mt-4 rounded-[16px] border border-danger/20 bg-danger-bg px-3.5 py-3 text-[13px] leading-relaxed text-danger"
                >
                  {state.error}
                </p>
              ) : state.note ? (
                <p
                  aria-live="polite"
                  className="mt-4 flex items-start gap-2 rounded-[16px] border border-success/15 bg-success-bg px-3.5 py-3 text-[13px] leading-relaxed text-success"
                >
                  <CheckIcon className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{state.note}</span>
                </p>
              ) : null}

              {state.push ? (
                <p className="mt-2 px-1 text-[12px] leading-relaxed text-muted">{state.push}</p>
              ) : null}

              <div className="mt-4 space-y-2">
                {ready ? (
                  <form action={action}>
                    <input type="hidden" name="intent" value="redeem" />
                    <input type="hidden" name="serial" value={member.serial} />
                    <button
                      type="submit"
                      formNoValidate
                      disabled={paused || pending}
                      className="press flex min-h-[52px] w-full items-center justify-between rounded-full bg-shopink px-5 text-left text-[13.5px] font-semibold text-white transition hover:bg-bottledeep disabled:opacity-50"
                    >
                      <span>{redeemLabel}</span>
                      <ArrowIcon />
                    </button>
                  </form>
                ) : null}

                {face.kind === "prepaid" ? (
                  <form action={action} className="rounded-[18px] border border-shopink/10 bg-bg/70 p-3.5">
                    <input type="hidden" name="serial" value={member.serial} />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[9.5px] font-medium uppercase tracking-[0.18em] text-muted">
                        Amount in pounds (£)
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {PREPAID_AMOUNTS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setPrepaidAmount(preset)}
                            className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] transition ${
                              prepaidAmount === preset
                                ? "bg-shopink text-white"
                                : "border border-shopink/12 bg-surface text-shopink hover:bg-sandstone"
                            }`}
                          >
                            £{preset.replace(".00", "")}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      name="amount"
                      inputMode="decimal"
                      aria-label="Amount in pounds"
                      value={prepaidAmount}
                      onChange={(event) => setPrepaidAmount(event.target.value)}
                      className="mt-2 w-full px-3 py-2 font-mono text-[15px]"
                    />
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      {prepaidEnabled ? (
                      <button
                        type="submit"
                        name="intent"
                        value="topup"
                        disabled={pending}
                        className="press min-h-11 rounded-full bg-lime px-3 text-[12.5px] font-semibold text-shopink transition hover:bg-accent-hover disabled:opacity-50"
                      >
                        Top up
                      </button>
                      ) : (
                        <p className="flex items-center text-[11.5px] text-muted">Prepaid cards aren't available yet.</p>
                      )}
                      <button
                        type="submit"
                        name="intent"
                        value="charge"
                        disabled={paused || pending}
                        className="press min-h-11 rounded-full border border-shopink/15 bg-surface px-3 text-[12.5px] font-medium text-shopink transition hover:border-shopink/35 disabled:opacity-50"
                      >
                        Charge
                      </button>
                    </div>
                  </form>
                ) : null}

                {face.kind === "membership" ? (
                  <form action={action} className="grid grid-cols-2 gap-2">
                    <input type="hidden" name="serial" value={member.serial} />
                    <button
                      type="submit"
                      name="intent"
                      value="usevisit"
                      disabled={paused || pending}
                      className="press min-h-12 rounded-full bg-lime px-3 text-[12.5px] font-semibold text-shopink transition hover:bg-accent-hover disabled:opacity-50"
                    >
                      Use one visit
                    </button>
                    <button
                      type="submit"
                      name="intent"
                      value="renew"
                      disabled={pending}
                      className="press min-h-12 rounded-full border border-shopink/15 bg-surface px-3 text-[12.5px] font-medium text-shopink transition hover:border-shopink/35 disabled:opacity-50"
                    >
                      Start / renew
                    </button>
                  </form>
                ) : null}

                {face.kind === "pack" ? (
                  <form action={action} className="grid grid-cols-2 gap-2">
                    <input type="hidden" name="serial" value={member.serial} />
                    <button
                      type="submit"
                      name="intent"
                      value="usevisit"
                      disabled={paused || pending}
                      className="press min-h-12 rounded-full bg-lime px-3 text-[12.5px] font-semibold text-shopink transition hover:bg-accent-hover disabled:opacity-50"
                    >
                      Use one visit
                    </button>
                    <button
                      type="submit"
                      name="intent"
                      value="sellpack"
                      disabled={pending}
                      className="press min-h-12 rounded-full border border-shopink/15 bg-surface px-3 text-[12.5px] font-medium text-shopink transition hover:border-shopink/35 disabled:opacity-50"
                    >
                      Sell a pack
                    </button>
                  </form>
                ) : null}
              </div>

              {member.codeUrl ? (
                <Link
                  href={member.codeUrl}
                  target="_blank"
                  className="mt-4 inline-flex w-fit items-center gap-2 text-[12.5px] text-muted underline decoration-line underline-offset-4 transition hover:text-shopink"
                >
                  Open the member code
                  <ArrowUpRightIcon />
                </Link>
              ) : null}

              {state.undo ? (
                <form
                  action={action}
                  className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-shopink/10 bg-bg/60 px-3.5 py-3"
                >
                  <input type="hidden" name="intent" value="undo" />
                  <input type="hidden" name="stampId" value={state.undo.id} />
                  <input type="hidden" name="serial" value={member.serial} />
                  <p className="max-w-[26ch] text-[11.5px] leading-relaxed text-muted">
                    Wrong card? You can undo this visit for 10 minutes.
                  </p>
                  <button
                    type="submit"
                    disabled={pending}
                    className="press min-h-11 shrink-0 rounded-full border border-shopink/15 bg-surface px-3.5 text-[12px] font-medium text-shopink transition hover:border-shopink/35 disabled:opacity-50"
                  >
                    Undo visit
                  </button>
                </form>
              ) : null}
            </div>
          ) : (
            <div className="mt-4 flex flex-1 flex-col">
              <div className="relative flex min-h-[240px] flex-1 items-center justify-center overflow-hidden rounded-[24px] border border-dashed border-shopink/15 bg-bg/50 p-6">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-50"
                  style={{
                    backgroundImage:
                      "radial-gradient(circle at 1px 1px, rgba(44,46,42,0.16) 1px, transparent 0)",
                    backgroundSize: "18px 18px",
                  }}
                />
                <div className="relative w-full max-w-[280px]">
                  <div
                    aria-hidden="true"
                    className="absolute left-5 right-5 top-3 h-[170px] rotate-[4deg] rounded-[24px] border border-shopink/10 bg-surface/70"
                  />
                  <div className="relative rounded-[24px] border border-shopink/15 bg-surface p-5 shadow-[0_24px_48px_-32px_rgba(20,22,15,0.35)]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-full"
                          style={{ background: colors.accent }}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ background: colors.background }}
                          />
                        </span>
                        <span className="truncate text-[12.5px] font-medium text-shopink">
                          {shopName}
                        </span>
                      </span>
                      <span className="shrink-0 text-[8px] uppercase tracking-[0.2em] text-muted">
                        Wallet
                      </span>
                    </div>
                    <div className="mt-8 flex items-end justify-between gap-3">
                      <div>
                        <div className="text-[8.5px] uppercase tracking-[0.2em] text-muted">
                          Waiting for
                        </div>
                        <div className="mt-1.5 font-display text-[22px] leading-none font-medium tracking-[-0.04em] text-shopink">
                          the next card
                        </div>
                      </div>
                      <span className="relative flex h-3 w-3 shrink-0" aria-hidden="true">
                        <span className="absolute inline-flex h-full w-full rounded-full bg-lime opacity-60 motion-safe:animate-ping" />
                        <span className="relative inline-flex h-3 w-3 rounded-full bg-lime" />
                      </span>
                    </div>
                    <div className="mt-6 flex gap-1.5">
                      {Array.from({ length: 8 }).map((_, index) => (
                        <span
                          key={index}
                          className={`h-2.5 w-2.5 rounded-full ${
                            index === 0 ? "" : "border border-shopink/15"
                          }`}
                          style={index === 0 ? { background: colors.accent } : undefined}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                {[
                  ["01", "Member code"],
                  ["02", "6-digit code"],
                  ["03", "Card appears here"],
                ].map(([number, label]) => (
                  <div key={number} className="rounded-[14px] border border-shopink/10 bg-bg/50 px-2.5 py-2.5">
                    <div className="font-mono text-[9px] text-muted">{number}</div>
                    <div className="mt-1 text-[10.5px] leading-tight font-medium text-shopink">
                      {label}
                    </div>
                  </div>
                ))}
              </div>

              <p className="mt-3 text-[12px] leading-relaxed text-muted">
                The card shows the member, their progress and the next action. No phone? Ask for
                the member code and the 6-digit code on their screen.
              </p>
            </div>
          )}
        </section>
      </div>

      <div
        className={`grid gap-4 lg:items-stretch ${
          hasTestCards ? "lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)]" : ""
        }`}
      >
        {hasTestCards ? (
          <section className="rounded-[32px] border border-shopink/10 bg-surface p-5 text-shopink sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[10px] font-medium uppercase tracking-[0.22em] text-muted">
                  Test cards
                </h2>
                <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                  Open a card on this tablet or phone. The code changes every 20 seconds.
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-shopink/10 bg-bg px-2.5 py-1 font-mono text-[10.5px] text-muted">
                {withToken.length}
              </span>
            </div>

            {withToken.length > 6 ? (
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Find a card by name or code"
                aria-label="Find a test card"
                className="mt-4 w-full px-3.5 py-2 text-[12.5px]"
              />
            ) : null}

            <div className="mt-4 flex flex-wrap gap-2">
              {visibleCards.map((card) => (
                <Link
                  key={card.serial}
                  href={`/card/${card.serial}/${card.codeToken}`}
                  target="_blank"
                  className="press inline-flex min-h-10 items-center gap-2 rounded-full border border-shopink/12 bg-bg/60 px-3.5 text-[12.5px] text-shopink transition hover:border-shopink/30 hover:bg-lime/25"
                >
                  <span>{card.memberName}</span>
                  <span className="font-mono text-[10.5px] text-muted">{card.memberCode}</span>
                  <ArrowUpRightIcon />
                </Link>
              ))}
            </div>

            {matchedCards.length === 0 ? (
              <p className="mt-3 text-[12px] text-muted">No card matches that name or code.</p>
            ) : null}

            {matchedCards.length > visibleCards.length ? (
              <p className="mt-3 text-[11.5px] text-muted">
                Showing {visibleCards.length} of {matchedCards.length}. Search to narrow the list.
              </p>
            ) : null}
          </section>
        ) : null}

        <section className="rounded-[32px] border border-shopink/10 bg-surface p-5 text-shopink sm:p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[10px] font-medium uppercase tracking-[0.22em] text-muted">
              {latest}
            </h2>
            <span className="text-[10px] uppercase tracking-[0.16em] text-muted">This shop</span>
          </div>
          <StampList rows={stamps} kind={kind} />
        </section>
      </div>
    </div>
  );
}
