"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { counterAction, toggleDoubleStampsAction } from "@/app/counter/actions";
import CounterAnimatedCard, { CounterRewardBanner } from "@/components/counter/CounterAnimatedCard";
import StampList from "@/components/counter/StampList";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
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
  const [walletRequestKey, setWalletRequestKey] = useState("");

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

  useEffect(() => {
    const nextKey =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    setWalletRequestKey(nextKey);
  }, [state.at, prepaidAmount]);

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

  const justStamped = Boolean(member && face && !state.error && !face.coupon && state.at > 0 && state.at !== dismissedAt);
  const currentBadge =
    cards.length === 0 && !member
      ? { label: "No cards yet", variant: "neutral" as const }
      : pending
        ? { label: "Checking…", variant: "neutral" as const }
        : state.error && member
          ? { label: "Not stamped", variant: "danger" as const }
          : member
            ? { label: ready ? "Reward ready" : "Stamped", variant: "success" as const }
            : { label: "Waiting", variant: "neutral" as const };

  return (
    <div className="mt-5 space-y-5">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
        {/* Left: Crisp white Scan / Key in card */}
        <form
          ref={entryRef}
          action={action}
          className={`flex-col scroll-mt-4 rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-5 text-[var(--kept-ink)] shadow-[var(--kept-shadow-sm)] sm:p-6 ${
            view === "card" ? "hidden lg:flex" : "flex"
          }`}
        >
          <input type="hidden" name="locationId" value={locationId} />
          <input type="hidden" name="serial" value={member?.serial ?? ""} />

          {scanError ? (
            <Alert variant="error" className="mb-4">
              {scanError}
            </Alert>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="m-0 text-[22px] tracking-[-0.025em]">
              {scanning ? (
                <>
                  <span className="font-light">Scan the</span>{" "}
                  <span className="font-extrabold">customer&apos;s card</span>
                </>
              ) : (
                <>
                  <span className="font-light">{canScan ? "Scan or" : "Key in"}</span>{" "}
                  <span className="font-extrabold">{canScan ? "key in" : "the card"}</span>
                </>
              )}
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              {locations.length > 0 ? (
                <select
                  aria-label="Counter branch"
                  value={locationId}
                  onChange={(event) => changeLocation(event.target.value)}
                  disabled={paused || pending}
                  className="h-11 rounded-full border border-[var(--kept-border-strong)] bg-[var(--kept-surface)] px-3.5 text-[13px] font-semibold text-[var(--kept-ink)] disabled:opacity-50"
                >
                  {locations.length > 1 ? <option value="">Branch: Any</option> : null}
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              ) : null}

              {scheduledHappyHour && !doubleStamps && (kind === "stamps" || kind === "spin" || kind === "points") ? (
                <Badge variant="green">Scheduled 2x ON</Badge>
              ) : null}

              {canManage && (kind === "stamps" || kind === "spin" || kind === "points") ? (
                <button
                  type="button"
                  onClick={() => void toggleDouble()}
                  disabled={paused || pending || doubleBusy}
                  aria-pressed={doubleStamps}
                  className={`kept-btn kept-btn-sm ${
                    doubleStamps ? "kept-btn-primary" : "kept-btn-secondary"
                  }`}
                >
                  {doubleStamps ? "2x Happy Hour ON" : "2x Stamps"}
                </button>
              ) : null}

              {canScan ? (
                <button
                  type="button"
                  onClick={() => (scanning ? stopScan() : void startScan())}
                  disabled={paused || pending}
                  className={`kept-btn ${scanning ? "kept-btn-dark" : "kept-btn-secondary"}`}
                >
                  <CameraIcon />
                  {scanning ? "Stop camera" : "Scan card"}
                </button>
              ) : null}
            </div>
          </div>

          {topMessage ? (
            <div className="mt-4">
              <Alert variant="error">
                <span>{topMessage}</span>
              </Alert>
            </div>
          ) : null}

          {scanning ? (
            <div className="mt-5">
              <div className="relative overflow-hidden rounded-[20px] border border-[var(--kept-border)] bg-[#141612]">
                <video
                  ref={scanVideoRef}
                  muted
                  playsInline
                  autoPlay
                  className="h-[280px] w-full object-cover sm:h-[320px]"
                />
                <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(0,0,0,0.55)_100%)]" />
                  <div className="absolute left-1/2 top-1/2 h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-[26px] border border-[var(--kept-green)]/70 sm:h-52 sm:w-52">
                    <span className="absolute -left-px -top-px h-6 w-6 rounded-tl-[24px] border-l-2 border-t-2 border-[var(--kept-green)]" />
                    <span className="absolute -right-px -top-px h-6 w-6 rounded-tr-[24px] border-r-2 border-t-2 border-[var(--kept-green)]" />
                    <span className="absolute -bottom-px -left-px h-6 w-6 rounded-bl-[24px] border-b-2 border-l-2 border-[var(--kept-green)]" />
                    <span className="absolute -bottom-px -right-px h-6 w-6 rounded-br-[24px] border-b-2 border-r-2 border-[var(--kept-green)]" />
                    <span className="counter-scan-line absolute left-4 right-4 top-1/2 h-[2px] rounded-full bg-[var(--kept-green)]" />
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
                <div className="flex items-center justify-between gap-3 bg-[#111612]/90 px-4 py-3 text-[13px] font-semibold text-white">
                  <span>Hold the QR inside the frame.</span>
                  <button
                    type="button"
                    onClick={stopScan}
                    className="min-h-[36px] rounded-full border border-white/25 px-3 text-[12px] font-semibold text-white hover:bg-white/10"
                  >
                    Stop camera
                  </button>
                </div>
              </div>
              <p className="mt-3 text-[13px] text-[var(--kept-ink-muted)]">
                Tap Stop camera to go back to typing both codes.
              </p>
            </div>
          ) : (
            <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,1fr)_224px] md:items-start">
              <div className="min-w-0 space-y-4">
                <div>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <label htmlFor="counter-member-code" className="text-[14px] font-bold">
                      Member code
                    </label>
                    <span className="text-[13px] text-[var(--kept-ink-muted)]">
                      {cards.length > 0 ? "Type, scan or tap below" : "On their card"}
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      id="counter-member-code"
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
                      className="kept-input h-14 font-mono text-[20px] font-semibold tracking-[0.14em] uppercase placeholder:normal-case placeholder:tracking-normal pr-10"
                    />
                    {memberCode ? (
                      <button
                        type="button"
                        onClick={() => {
                          setMemberCode("");
                          memberRef.current?.focus();
                        }}
                        aria-label="Clear member code"
                        className="absolute right-2.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-[13px] text-[var(--kept-ink-muted)] hover:bg-[var(--kept-surface)] hover:text-[var(--kept-ink)]"
                      >
                        ✕
                      </button>
                    ) : null}
                  </div>

                  {cards.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[12px] font-semibold text-[var(--kept-ink-muted)]">
                        Quick pick
                      </span>
                      {cards.slice(0, 4).map((card) => (
                        <button
                          key={card.serial}
                          type="button"
                          onClick={() => pickMemberCode(card.memberCode)}
                          disabled={paused || pending}
                          className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-semibold transition-colors disabled:opacity-40 ${
                            memberCode === card.memberCode
                              ? "border-[var(--kept-ink)] bg-[var(--kept-ink)] text-white"
                              : "border-[var(--kept-border-strong)] bg-[var(--kept-surface)] text-[var(--kept-ink)] hover:border-[var(--kept-ink)]"
                          }`}
                        >
                          <span className="max-w-[9ch] truncate">{card.memberName}</span>
                          <span className="font-mono text-[11px] opacity-75">{card.memberCode}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <span className="text-[14px] font-bold">6-digit code</span>
                    <span className="font-mono text-[12.5px] text-[var(--kept-ink-muted)]">
                      {code.length}/6 · every 20s
                    </span>
                  </div>
                  <label className="relative block rounded-[12px] focus-within:ring-2 focus-within:ring-[var(--kept-focus-ring)] focus-within:ring-offset-2">
                    <span aria-hidden="true" className="grid grid-cols-6 gap-1.5">
                      {CODE_SLOTS.map((index) => {
                        const digit = code[index];
                        const active = index === Math.min(code.length, 5);
                        return (
                          <span
                            key={index}
                            className={`grid h-14 place-items-center rounded-[10px] border-2 font-mono text-[22px] font-semibold ${
                              state.error && member
                                ? "border-[var(--kept-danger)] bg-[#fffbfa] text-[var(--kept-danger)]"
                                : active
                                  ? "border-[var(--kept-ink)] bg-[var(--kept-bg)] text-[var(--kept-ink)]"
                                  : digit
                                    ? "border-[var(--kept-border-input)] bg-[var(--kept-bg)] text-[var(--kept-ink)]"
                                    : "border-[var(--kept-border)] bg-[var(--kept-surface)] text-[var(--kept-ink-muted)]"
                            }`}
                          >
                            {digit ?? ""}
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
                  <Alert variant="warning">
                    The counter is paused. New visits and rewards are closed until the shop
                    subscribes.
                  </Alert>
                ) : null}

                {state.error && !scanFailureIsCurrent ? (
                  <Alert variant="error">
                    <span>{state.error}</span>
                  </Alert>
                ) : null}

                <div className="space-y-2.5 pt-1">
                  <button
                    ref={submitRef}
                    type="submit"
                    name="intent"
                    value={wallet ? "open" : "stamp"}
                    disabled={paused || pending || memberCode.length < 4 || code.length !== 6}
                    aria-busy={pending}
                    className="kept-btn kept-btn-primary kept-btn-counter w-full"
                  >
                    {pending
                      ? "Adding stamp…"
                      : wallet
                        ? "Open card"
                        : (face?.actionLabel ?? fallbackLabel)}
                  </button>

                  {member && !ready ? (
                    <button
                      type="button"
                      onClick={startNextCard}
                      className="kept-btn kept-btn-dark kept-btn-counter w-full"
                    >
                      Next customer
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Keypad */}
              <div className="min-w-0">
                <div className="mb-1.5 flex items-center justify-between gap-2 text-[13px]">
                  <span className="font-bold text-[var(--kept-ink)]">Keypad</span>
                  <span className="text-[var(--kept-ink-muted)]">6 digits</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => addDigit(key)}
                      disabled={paused || pending}
                      className="h-14 cursor-pointer rounded-[12px] border border-[var(--kept-border)] bg-[var(--kept-surface)] font-mono text-[22px] font-semibold text-[var(--kept-ink)] transition-colors hover:bg-[var(--kept-surface-sunken)] disabled:opacity-40"
                    >
                      {key}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setCode("")}
                    disabled={paused || pending}
                    className="h-14 cursor-pointer rounded-[12px] border border-[var(--kept-border)] bg-[var(--kept-bg)] text-[14px] font-bold text-[var(--kept-ink)] transition-colors hover:bg-[var(--kept-surface)] disabled:opacity-40"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => addDigit("0")}
                    disabled={paused || pending}
                    className="h-14 cursor-pointer rounded-[12px] border border-[var(--kept-border)] bg-[var(--kept-surface)] font-mono text-[22px] font-semibold text-[var(--kept-ink)] transition-colors hover:bg-[var(--kept-surface-sunken)] disabled:opacity-40"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={() => setCode(code.slice(0, -1))}
                    disabled={paused || pending}
                    aria-label="Delete one digit"
                    className="h-14 cursor-pointer rounded-[12px] border border-[var(--kept-border)] bg-[var(--kept-bg)] text-[18px] font-semibold text-[var(--kept-ink)] transition-colors hover:bg-[var(--kept-surface)] disabled:opacity-40"
                  >
                    ⌫
                  </button>
                </div>
              </div>
            </div>
          )}

          {!scanning ? (
            <div className="mt-auto pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--kept-border)] pt-3.5 text-[13px] text-[var(--kept-ink-muted)]">
                <p className="m-0">{footnote}</p>
                <button
                  type="button"
                  onClick={toggleSound}
                  aria-pressed={soundOn}
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border border-[var(--kept-border)] bg-[var(--kept-surface)] px-3 text-[12px] font-semibold text-[var(--kept-ink)]"
                >
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${soundOn ? "bg-[var(--kept-green)]" : "bg-[var(--kept-border-input)]"}`}
                  />
                  {soundOn ? "Sound on" : "Muted"}
                </button>
              </div>
            </div>
          ) : null}
        </form>

        {/* Right: Current card panel */}
        <section
          ref={cardRef}
          tabIndex={-1}
          aria-labelledby="current-card-heading"
          className={`counter-card flex-col rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-5 text-[var(--kept-ink)] shadow-[var(--kept-shadow-sm)] sm:p-6 ${
            view === "entry" ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              {view === "card" ? (
                <button
                  type="button"
                  onClick={startNextCard}
                  className="kept-btn kept-btn-secondary kept-btn-sm lg:hidden"
                >
                  <ChevronLeftIcon />
                  New card
                </button>
              ) : null}
              <h2
                id="current-card-heading"
                className="m-0 text-[18px] font-extrabold tracking-tight"
              >
                Current card
              </h2>
            </div>

            <div className="flex items-center gap-2">
              {member ? (
                <button
                  type="button"
                  onClick={startNextCard}
                  className="hidden min-h-[34px] cursor-pointer rounded-full border border-[var(--kept-border-strong)] bg-[var(--kept-bg)] px-3 text-[12.5px] font-semibold text-[var(--kept-ink)] hover:bg-[var(--kept-surface)] lg:inline-flex lg:items-center"
                >
                  Clear
                </button>
              ) : null}
              <Badge variant={currentBadge.variant}>{currentBadge.label}</Badge>
            </div>
          </div>

          {member && face ? (
            <div className="mt-4 flex flex-1 flex-col">
              <CounterAnimatedCard
                actionAt={state.at}
                shopName={shopName}
                memberName={member.name}
                memberCode={member.code}
                face={face}
                colors={colors}
                justStamped={justStamped}
              />

              {state.error ? (
                <Alert variant="error" className="mt-3">
                  <div>
                    <div className="font-bold">{state.error}</div>
                    <div className="text-[13px]">
                      Ask the member to refresh the code on their card, then try again. No stamp was
                      added.
                    </div>
                  </div>
                </Alert>
              ) : ready ? (
                <CounterRewardBanner
                  actionAt={state.at}
                  message={state.note || face.toGo}
                  reward={face.reward}
                  justTriggered={justStamped}
                />
              ) : state.note ? (
                <Alert variant="success" className="mt-3">
                  {state.note}
                </Alert>
              ) : null}

              {state.push ? (
                <p className="mt-2 m-0 px-1 text-[12.5px] text-[var(--kept-ink-muted)]">
                  {state.push}
                </p>
              ) : null}

              <div className="mt-4 space-y-2.5">
                {ready ? (
                  <form action={action}>
                    <input type="hidden" name="intent" value="redeem" />
                    <input type="hidden" name="serial" value={member.serial} />
                    <button
                      type="submit"
                      formNoValidate
                      disabled={paused || pending}
                      className="kept-btn kept-btn-primary kept-btn-counter w-full"
                    >
                      {redeemLabel}
                    </button>
                  </form>
                ) : null}

                {face.kind === "prepaid" ? (
                  <form
                    action={action}
                    className="rounded-[16px] border border-[var(--kept-border)] bg-[var(--kept-surface)] p-4"
                  >
                    <input type="hidden" name="serial" value={member.serial} />
                    <input type="hidden" name="requestKey" value={walletRequestKey} />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[13px] font-bold">Amount in pounds (£)</span>
                      <div className="flex flex-wrap gap-1">
                        {PREPAID_AMOUNTS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setPrepaidAmount(preset)}
                            className={`min-h-[32px] cursor-pointer rounded-full px-3 font-mono text-[12px] font-semibold ${
                              prepaidAmount === preset
                                ? "bg-[var(--kept-ink)] text-white"
                                : "border border-[var(--kept-border)] bg-[var(--kept-bg)] text-[var(--kept-ink)]"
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
                      className="kept-input mt-2.5 font-mono"
                    />
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      {prepaidEnabled ? (
                        <button
                          type="submit"
                          name="intent"
                          value="topup"
                          disabled={pending}
                          className="kept-btn kept-btn-primary"
                        >
                          Top up
                        </button>
                      ) : (
                        <p className="m-0 flex items-center text-[12.5px] text-[var(--kept-ink-muted)]">
                          Prepaid cards aren&apos;t available yet.
                        </p>
                      )}
                      <button
                        type="submit"
                        name="intent"
                        value="charge"
                        disabled={paused || pending}
                        className="kept-btn kept-btn-secondary"
                      >
                        Charge
                      </button>
                    </div>
                  </form>
                ) : null}

                {face.kind === "membership" ? (
                  <form action={action} className="grid grid-cols-2 gap-2.5">
                    <input type="hidden" name="serial" value={member.serial} />
                    <input type="hidden" name="requestKey" value={walletRequestKey} />
                    <button
                      type="submit"
                      name="intent"
                      value="usevisit"
                      disabled={paused || pending}
                      className="kept-btn kept-btn-primary kept-btn-counter"
                    >
                      Use one visit
                    </button>
                    <button
                      type="submit"
                      name="intent"
                      value="renew"
                      disabled={pending}
                      className="kept-btn kept-btn-secondary kept-btn-counter"
                    >
                      Start / renew
                    </button>
                  </form>
                ) : null}

                {face.kind === "pack" ? (
                  <form action={action} className="grid grid-cols-2 gap-2.5">
                    <input type="hidden" name="serial" value={member.serial} />
                    <input type="hidden" name="requestKey" value={walletRequestKey} />
                    <button
                      type="submit"
                      name="intent"
                      value="usevisit"
                      disabled={paused || pending}
                      className="kept-btn kept-btn-primary kept-btn-counter"
                    >
                      Use one visit
                    </button>
                    <button
                      type="submit"
                      name="intent"
                      value="sellpack"
                      disabled={pending}
                      className="kept-btn kept-btn-secondary kept-btn-counter"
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
                  className="mt-3.5 inline-flex w-fit items-center gap-1.5 text-[13.5px] font-semibold text-[var(--kept-ink-muted)] underline underline-offset-4 hover:text-[var(--kept-ink)]"
                >
                  Open the member code
                  <ArrowUpRightIcon />
                </Link>
              ) : null}

              {state.undo ? (
                <form
                  action={action}
                  className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[var(--kept-border)] bg-[var(--kept-surface)] px-4 py-3"
                >
                  <input type="hidden" name="intent" value="undo" />
                  <input type="hidden" name="stampId" value={state.undo.id} />
                  <input type="hidden" name="serial" value={member.serial} />
                  <p className="m-0 max-w-[26ch] text-[13px] leading-[18px] text-[var(--kept-ink-muted)]">
                    Wrong card? You can undo this visit for 10 minutes.
                  </p>
                  <button
                    type="submit"
                    disabled={pending}
                    className="kept-btn kept-btn-danger"
                  >
                    Undo visit
                  </button>
                </form>
              ) : null}
            </div>
          ) : cards.length === 0 ? (
            /* Empty state: zero cards in shop (24-counter-tablet-empty.png) */
            <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-[18px] border border-dashed border-[var(--kept-border-strong)] bg-[var(--kept-surface)] px-6 py-12 text-center">
              <div className="text-[18px] font-extrabold text-[var(--kept-ink)]">
                No customer cards yet
              </div>
              <p className="mt-1.5 max-w-[30ch] text-[14px] leading-[20px] text-[var(--kept-ink-muted)]">
                When a customer joins from your poster, their card can be stamped here.
              </p>
              <Link href="/counter/poster" className="kept-btn kept-btn-dark kept-btn-lg mt-4">
                Print poster
              </Link>
            </div>
          ) : (
            /* Waiting state (20-counter-tablet-ready.png) */
            <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-[18px] border border-dashed border-[var(--kept-border-strong)] bg-[var(--kept-surface)] px-6 py-10 text-center">
              <div
                className="w-full max-w-[260px] rounded-[18px] p-4 text-left shadow-[var(--kept-shadow-card)]"
                style={{ background: colors.background, color: colors.foreground }}
              >
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-bold">{shopName}</span>
                  <span className="opacity-70">Wallet</span>
                </div>
                <div className="mt-5 text-[18px] font-extrabold leading-tight">0 / 8</div>
                <div className="mt-3 flex gap-1.5">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <span
                      key={i}
                      className="h-3.5 w-3.5 rounded-full"
                      style={{
                        border: "1px solid color-mix(in srgb, currentColor 32%, transparent)",
                      }}
                    />
                  ))}
                </div>
              </div>
              <div className="mt-5 text-[17px] font-extrabold text-[var(--kept-ink)]">
                {scanning ? "Waiting for the scan" : "Waiting for the next card"}
              </div>
              <p className="mt-1 m-0 text-[13.5px] text-[var(--kept-ink-muted)]">
                The customer&apos;s card appears here.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Bottom row: Test cards + Latest stamps */}
      <div
        className={`grid gap-5 lg:items-stretch ${
          hasTestCards ? "lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)]" : ""
        }`}
      >
        {hasTestCards ? (
          <section className="rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-5 text-[var(--kept-ink)] shadow-[var(--kept-shadow-sm)] sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="m-0 text-[15px] font-extrabold">Test cards</h2>
                <p className="mt-1 m-0 text-[13px] text-[var(--kept-ink-muted)]">
                  Open a card on this tablet or phone. The code changes every 20 seconds.
                </p>
              </div>
              <Badge variant="neutral" className="font-mono">
                {withToken.length}
              </Badge>
            </div>

            {withToken.length > 6 ? (
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Find a card by name or code"
                aria-label="Find a test card"
                className="kept-input mt-4"
              />
            ) : null}

            <div className="mt-4 flex flex-wrap gap-2">
              {visibleCards.map((card) => (
                <Link
                  key={card.serial}
                  href={`/card/${card.serial}/${card.codeToken}`}
                  target="_blank"
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[var(--kept-border-strong)] bg-[var(--kept-surface)] px-3.5 text-[13px] font-semibold text-[var(--kept-ink)] transition-colors hover:bg-[var(--kept-green-soft)]"
                >
                  <span>{card.memberName}</span>
                  <span className="font-mono text-[11.5px] text-[var(--kept-ink-muted)]">
                    {card.memberCode}
                  </span>
                  <ArrowUpRightIcon />
                </Link>
              ))}
            </div>

            {matchedCards.length === 0 ? (
              <p className="mt-3 text-[13px] text-[var(--kept-ink-muted)]">
                No card matches that name or code.
              </p>
            ) : null}
          </section>
        ) : null}

        <section className="rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-5 text-[var(--kept-ink)] shadow-[var(--kept-shadow-sm)] sm:p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="m-0 text-[15px] font-extrabold">{latest}</h2>
            <span className="text-[12.5px] text-[var(--kept-ink-muted)]">This shop</span>
          </div>
          <StampList rows={stamps} kind={kind} />
        </section>
      </div>
    </div>
  );
}
