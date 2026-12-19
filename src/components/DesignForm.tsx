"use client";

import { useState } from "react";
import type { CardKind } from "@/lib/cards/kind";
import { MATERIAL_PRESETS, materialForShopColors } from "@/lib/cards/materials";
import type { CardColors } from "@/lib/pass/types";

type Picture = { src: string | null; changed: boolean };

type Props = {
  name: string;
  reward: string;
  kind: string;
  initialColors: CardColors;
  initialLogoUrl: string | null;
  initialPhotoUrl: string | null;
  earned: number;
  total: number;
  toGo: string;
  canEdit: boolean;
};

const PRESETS = MATERIAL_PRESETS;

const COLOR_FIELDS = [
  { key: "background", label: "Card" },
  { key: "foreground", label: "Text" },
  { key: "accent", label: "Accent" },
] as const;

const LOGO_SIZE = 660;
const PHOTO_WIDTH = 750;
const PHOTO_HEIGHT = 246;

function message(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}

async function readImage(file: File): Promise<ImageBitmap> {
  if (!file.type.startsWith("image/")) throw new Error("That file is not an image.");
  if (file.size > 12 * 1024 * 1024) throw new Error("That file is too large. Use one under 12 MB.");
  try {
    return await createImageBitmap(file);
  } catch {
    throw new Error("That image could not be read. Try a PNG or a JPG.");
  }
}

function checkSize(dataUrl: string): string {
  if (dataUrl.length > 1_600_000) throw new Error("That image is too large. Try a smaller one.");
  return dataUrl;
}

/** A square logo on a transparent canvas, with a margin for Google's circle. */
async function makeLogo(file: File): Promise<string> {
  const image = await readImage(file);
  const canvas = document.createElement("canvas");
  canvas.width = LOGO_SIZE;
  canvas.height = LOGO_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot change the image.");
  const pad = Math.round(LOGO_SIZE * 0.15);
  const box = LOGO_SIZE - pad * 2;
  const scale = Math.min(box / image.width, box / image.height);
  const width = Math.round(image.width * scale);
  const height = Math.round(image.height * scale);
  ctx.drawImage(image, Math.round((LOGO_SIZE - width) / 2), Math.round((LOGO_SIZE - height) / 2), width, height);
  return checkSize(canvas.toDataURL("image/png"));
}

/** The photo fills the strip, cropped from the middle. */
async function makePhoto(file: File): Promise<string> {
  const image = await readImage(file);
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_WIDTH;
  canvas.height = PHOTO_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot change the image.");
  const scale = Math.max(PHOTO_WIDTH / image.width, PHOTO_HEIGHT / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  ctx.drawImage(image, (PHOTO_WIDTH - width) / 2, (PHOTO_HEIGHT - height) / 2, width, height);
  return checkSize(canvas.toDataURL("image/png"));
}

export default function DesignForm({
  name,
  reward,
  kind,
  initialColors,
  initialLogoUrl,
  initialPhotoUrl,
  earned,
  total,
  toGo,
  canEdit,
}: Props) {
  const [colors, setColors] = useState<CardColors>(initialColors);
  const [savedColors, setSavedColors] = useState<CardColors>(initialColors);
  const [logo, setLogo] = useState<Picture>({ src: initialLogoUrl, changed: false });
  const [photo, setPhoto] = useState<Picture>({ src: initialPhotoUrl, changed: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const coupon = kind === "coupon";
  const points = kind === "points";
  const dirty =
    logo.changed ||
    photo.changed ||
    COLOR_FIELDS.some((field) => colors[field.key] !== savedColors[field.key]);

  function setColor(key: keyof CardColors, value: string) {
    setColors((current) => ({ ...current, [key]: value }));
    setNote("");
  }

  async function chooseLogo(file: File | undefined) {
    if (!file) return;
    setError("");
    setNote("");
    try {
      setLogo({ src: await makeLogo(file), changed: true });
    } catch (problem) {
      setError(message(problem));
    }
  }

  async function choosePhoto(file: File | undefined) {
    if (!file) return;
    setError("");
    setNote("");
    try {
      setPhoto({ src: await makePhoto(file), changed: true });
    } catch (problem) {
      setError(message(problem));
    }
  }

  async function save() {
    setBusy(true);
    setError("");
    setNote("");
    try {
      const payload: Record<string, unknown> = { colors };
      if (logo.changed) payload.logo = logo.src;
      if (photo.changed) payload.photo = photo.src;

      const response = await fetch("/api/counter/design", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.ok) {
        throw new Error(body.error || "Could not save the design.");
      }

      setLogo({ src: body.logoUrl ?? null, changed: false });
      setPhoto({ src: body.photoUrl ?? null, changed: false });
      setColors(body.colors ?? colors);
      setSavedColors(body.colors ?? colors);
      setNote(body.note || "Saved.");
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy(false);
    }
  }

  const dots = Math.min(Math.max(total, 1), 20);
  const material = materialForShopColors(colors, kind as CardKind);
  const passShadow = material.isLight
    ? "0 2px 6px rgba(20,20,16,0.08), 0 18px 36px -12px rgba(20,20,16,0.2), 0 36px 68px -20px rgba(20,20,16,0.22), inset 0 1px 0 rgba(255,255,255,0.9)"
    : "0 2px 6px rgba(0,0,0,0.3), 0 22px 44px -12px rgba(10,10,8,0.42), 0 40px 72px -20px rgba(10,10,8,0.46), inset 0 1px 0 rgba(255,255,255,0.2)";

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[0.95fr_1.05fr] lg:items-start">
      <div className="lg:sticky lg:top-6">
        <div
          className="relative overflow-hidden rounded-[26px] p-5 sm:p-6"
          style={{
            background: material.surface,
            color: material.foreground,
            border: `1px solid ${material.rim}`,
            boxShadow: passShadow,
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2.5">
              <span
                className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full"
                style={{ border: `1px solid ${colors.foreground}33` }}
              >
                {logo.src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logo.src} alt="" className="h-full w-full object-contain" />
                ) : (
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: colors.accent }} />
                )}
              </span>
              <span className="truncate text-[14px] font-medium">{name}</span>
            </span>
            <span className="shrink-0 text-[9px] uppercase tracking-[0.18em] opacity-70">Wallet</span>
          </div>

          <div className="mt-5 flex items-baseline gap-2">
            <span className="text-[34px] font-semibold leading-none tabular-nums">
              {coupon ? "Ready" : earned}
            </span>
            <span className="text-[13.5px] opacity-70">
              {coupon ? "one use" : `of ${total}`}
            </span>
          </div>
          <p className="mt-1.5 text-[13.5px] leading-relaxed opacity-75">{reward}</p>

          <div className="relative mt-4 h-[86px] overflow-hidden rounded-xl">
            {photo.src ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo.src} alt="" className="absolute inset-0 h-full w-full object-cover" />
            ) : null}
            <div className="absolute inset-0" style={{ background: `${colors.background}8f` }} />
            <div className="relative flex h-full items-center justify-center px-4">
              {coupon ? (
                <span
                  className="rounded-full px-4 py-1.5 text-[11px] font-medium"
                  style={{ background: colors.accent, color: colors.background }}
                >
                  Ready to use
                </span>
              ) : points ? (
                <div className="w-full">
                  <div className="h-2 overflow-hidden rounded-full" style={{ background: `${colors.foreground}2e` }}>
                    <div
                      className="h-full rounded-full"
                      style={{
                        background: colors.accent,
                        width: `${Math.min(100, Math.round((earned / Math.max(1, total)) * 100))}%`,
                      }}
                    />
                  </div>
                  <p className="mt-2 text-center text-[10.5px] opacity-65">{toGo}</p>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {Array.from({ length: dots }).map((_, index) => (
                    <span
                      key={index}
                      className="h-3.5 w-3.5 rounded-full"
                      style={
                        index < earned
                          ? { background: colors.accent }
                          : { border: `1.5px solid ${colors.foreground}55` }
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          <div
            className="mt-4 flex items-end justify-between gap-3 border-t pt-3"
            style={{ borderColor: `${colors.foreground}22` }}
          >
            <div className="min-w-0">
              <div className="text-[8.5px] uppercase tracking-[0.18em] opacity-70">Reward</div>
              <div className="mt-0.5 truncate text-[11px]">{reward}</div>
            </div>
            <div className="shrink-0 text-right">
              <div className="text-[8.5px] uppercase tracking-[0.18em] opacity-70">To go</div>
              <div className="mt-0.5 text-[10.5px] opacity-65">{toGo}</div>
            </div>
          </div>
        </div>
        <p className="mt-2.5 text-center text-[10.5px] leading-relaxed text-muted">
          This is your card in Wallet. The photo shows behind the stamps.
        </p>
      </div>

      <div className="space-y-4">
        <section className="rounded-[50px] bg-surface p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-[18px] font-medium tracking-[-0.03em]">Colours</h2>
            <span className="text-[10px] uppercase tracking-[0.16em] text-muted">Card, text, accent</span>
          </div>

          <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
            {COLOR_FIELDS.map((field) => (
              <label
                key={field.key}
                className="flex items-center justify-between gap-2 rounded-xl border border-line bg-ink px-3 py-2"
              >
                <span className="text-[14px] text-muted">{field.label}</span>
                <span className="flex items-center gap-2">
                  <span className="font-mono text-[10px] uppercase text-muted">{colors[field.key]}</span>
                  <input
                    type="color"
                    value={colors[field.key]}
                    onChange={(event) => setColor(field.key, event.target.value)}
                    disabled={!canEdit || busy}
                    className="h-8 w-9 cursor-pointer rounded-md border border-line bg-transparent p-0.5 disabled:opacity-50"
                  />
                </span>
              </label>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {PRESETS.map((preset) => {
              const selected =
                preset.colors.background.toLowerCase() === colors.background.toLowerCase() &&
                preset.colors.accent.toLowerCase() === colors.accent.toLowerCase();
              return (
                <button
                  key={preset.name}
                  type="button"
                  title={preset.finish}
                  onClick={() => {
                    setColors(preset.colors);
                    setNote("");
                  }}
                  disabled={!canEdit || busy}
                  className={`press flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12px] transition disabled:opacity-50 ${
                    selected
                      ? "border-shopink bg-shopink text-wall"
                      : "border-line text-muted hover:border-shopink/40 hover:text-shopink"
                  }`}
                >
                  <span className="flex gap-0.5">
                    {[preset.colors.background, preset.colors.foreground, preset.colors.accent].map((color, idx) => (
                      <span
                        key={`${preset.name}-${idx}`}
                        className="h-2.5 w-2.5 rounded-full border border-black/15"
                        style={{ background: color }}
                      />
                    ))}
                  </span>
                  {preset.name}
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-[50px] bg-surface p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-[18px] font-medium tracking-[-0.03em]">Logo</h2>
            <span className="text-[10px] uppercase tracking-[0.16em] text-muted">Square</span>
          </div>
          <p className="mt-1 text-[14px] leading-relaxed text-muted">
            A logo on a transparent or plain background. We keep a margin around it
            for the Wallet circle.
          </p>

          <div className="mt-3 flex items-center gap-3">
            <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-ink">
              {logo.src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logo.src} alt="Your logo" className="h-full w-full object-contain" />
              ) : (
                <span className="text-[10px] text-muted">None</span>
              )}
            </span>

            <div className="flex flex-wrap gap-2">
              <label
                className={`rounded-lg border border-line px-3 py-2 text-[14px] text-muted transition hover:text-paper ${
                  canEdit && !busy ? "cursor-pointer" : "cursor-not-allowed opacity-50"
                }`}
              >
                {logo.src ? "Replace logo" : "Add a logo"}
                <input
                  type="file"
                  accept="image/*"
                  disabled={!canEdit || busy}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    void chooseLogo(file);
                  }}
                  className="hidden"
                />
              </label>
              {logo.src ? (
                <button
                  type="button"
                  onClick={() => {
                    setLogo({ src: null, changed: true });
                    setNote("");
                  }}
                  disabled={!canEdit || busy}
                  className="rounded-lg border border-line px-3 py-2 text-[14px] text-muted transition hover:text-danger disabled:opacity-50"
                >
                  Remove
                </button>
              ) : null}
            </div>
          </div>
        </section>

        <section className="rounded-[50px] bg-surface p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-[18px] font-medium tracking-[-0.03em]">Photo</h2>
            <span className="text-[10px] uppercase tracking-[0.16em] text-muted">Behind the stamps</span>
          </div>
          <p className="mt-1 text-[14px] leading-relaxed text-muted">
            One photo of your shop: the counter, a chair or your work. A wide picture
            fills the strip best.
          </p>

          <div className="mt-3 flex items-center gap-3">
            <span className="grid h-16 w-24 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-ink">
              {photo.src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo.src} alt="Your shop" className="h-full w-full object-cover" />
              ) : (
                <span className="text-[10px] text-muted">None</span>
              )}
            </span>

            <div className="flex flex-wrap gap-2">
              <label
                className={`rounded-lg border border-line px-3 py-2 text-[14px] text-muted transition hover:text-paper ${
                  canEdit && !busy ? "cursor-pointer" : "cursor-not-allowed opacity-50"
                }`}
              >
                {photo.src ? "Replace photo" : "Add a photo"}
                <input
                  type="file"
                  accept="image/*"
                  disabled={!canEdit || busy}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    void choosePhoto(file);
                  }}
                  className="hidden"
                />
              </label>
              {photo.src ? (
                <button
                  type="button"
                  onClick={() => {
                    setPhoto({ src: null, changed: true });
                    setNote("");
                  }}
                  disabled={!canEdit || busy}
                  className="rounded-lg border border-line px-3 py-2 text-[14px] text-muted transition hover:text-danger disabled:opacity-50"
                >
                  Remove
                </button>
              ) : null}
            </div>
          </div>
        </section>

        {error ? (
          <p role="alert" className="rounded-xl border border-danger/30 bg-danger-bg px-4 py-3 text-[13.5px] text-danger">
            {error}
          </p>
        ) : null}
        {note ? (
          <p className="rounded-xl border border-shopink/15 bg-lime/20 px-4 py-3 text-[13.5px] text-shopink">
            {note}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void save()}
            disabled={!canEdit || busy || !dirty}
            className="rounded-full bg-lime px-4 py-3 text-[14px] font-medium text-shopink transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Saving…" : "Save design"}
          </button>
          <span className="text-[12.5px] text-muted">
            {canEdit
              ? "A save rebuilds every card and sends a push."
              : "Only the owner can change the design."}
          </span>
        </div>
      </div>
    </div>
  );
}
