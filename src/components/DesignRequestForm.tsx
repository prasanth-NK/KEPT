"use client";

import { useState } from "react";
import { SHOP_KINDS } from "@/lib/design-kinds";

type Picture = { src: string; name: string };

const LOGO_SIZE = 660;
const PHOTO_WIDTH = 1200;
const PHOTO_HEIGHT = 800;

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

function fits(dataUrl: string): string {
  if (dataUrl.length > 1_500_000) {
    throw new Error("That picture is too large. Try a smaller one.");
  }
  return dataUrl;
}

/** A logo with a margin, on a transparent square. */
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
  return fits(canvas.toDataURL("image/png"));
}

/** A shop photo, cropped to the strip shape. JPEG keeps it small. */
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

  for (const quality of [0.82, 0.65, 0.5]) {
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (dataUrl.length <= 1_500_000) return dataUrl;
  }
  throw new Error("That photo is too large. Try a smaller one.");
}

export default function DesignRequestForm() {
  const [shopName, setShopName] = useState("");
  const [contactName, setContactName] = useState("");
  const [email, setEmail] = useState("");
  const [shopKind, setShopKind] = useState("");
  const [instagram, setInstagram] = useState("");
  const [reward, setReward] = useState("");
  const [notes, setNotes] = useState("");
  const [consent, setConsent] = useState(false);
  const [logo, setLogo] = useState<Picture | null>(null);
  const [photos, setPhotos] = useState<Picture[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ reference: string } | null>(null);

  async function chooseLogo(file: File | undefined) {
    if (!file) return;
    setError("");
    try {
      setLogo({ src: await makeLogo(file), name: file.name });
    } catch (problem) {
      setError(message(problem));
    }
  }

  async function choosePhotos(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError("");
    const room = 3 - photos.length;
    if (room <= 0) {
      setError("Three photos are enough. Remove one to add another.");
      return;
    }
    const next: Picture[] = [];
    for (const file of Array.from(files).slice(0, room)) {
      try {
        next.push({ src: await makePhoto(file), name: file.name });
      } catch (problem) {
        setError(message(problem));
        break;
      }
    }
    if (next.length > 0) setPhotos((current) => [...current, ...next].slice(0, 3));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const assets: Array<{ kind: "logo" | "photo"; data: string }> = [];
      if (logo) assets.push({ kind: "logo", data: logo.src });
      for (const photo of photos) assets.push({ kind: "photo", data: photo.src });

      const response = await fetch("/api/design", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          shopName,
          contactName,
          email,
          shopKind,
          instagram,
          reward,
          notes,
          consent,
          assets,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.ok) {
        throw new Error(body.error || "Your request did not send. Try again.");
      }
      setDone({ reference: body.reference });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-[26px] border border-lime/30 bg-lime/[0.05] p-6 sm:p-8">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-success">Request received</p>
        <h2 className="mt-2 text-[26px] leading-tight tracking-tight">We have your shop.</h2>
        <p className="mt-3 text-[13px] leading-relaxed text-paper/85">
          A person will draw your card and email it to{" "}
          <span className="text-paper">{email}</span> within 1 working day.
          Nothing is set up and nothing is charged until you choose to use it.
        </p>
        <p className="mt-4 rounded-xl border border-line bg-ink/60 px-4 py-3 font-mono text-[13px] text-paper">
          {done.reference}
        </p>
        <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
          Keep this reference. If the email does not arrive, reply with it.
        </p>
        <a
          href="/signup"
          className="mt-5 inline-flex rounded-full bg-lime px-4 py-2.5 text-[12.5px] font-semibold text-shopink transition hover:brightness-105"
        >
          Start a shop now
        </a>
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="rounded-[26px] border border-line bg-panel/50 p-5 sm:p-7">
      <h2 className="text-[22px] leading-tight tracking-tight">Tell us about your shop</h2>
      <p className="mt-1 text-[12px] leading-relaxed text-muted">
        We send the design to your email. No password and no card.
      </p>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-[10.5px] uppercase tracking-[0.18em] text-muted">Your shop&apos;s name</span>
          <input
            value={shopName}
            onChange={(event) => setShopName(event.target.value)}
            required
            maxLength={60}
            placeholder="Marlow Coffee"
            className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
          />
        </label>

        <label className="block">
          <span className="text-[10.5px] uppercase tracking-[0.18em] text-muted">Your name</span>
          <input
            value={contactName}
            onChange={(event) => setContactName(event.target.value)}
            required
            maxLength={60}
            placeholder="Maya D'Souza"
            className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
          />
        </label>

        <label className="block">
          <span className="text-[10.5px] uppercase tracking-[0.18em] text-muted">Email</span>
          <input
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            type="email"
            required
            maxLength={120}
            placeholder="you@yourshop.com"
            className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
          />
          <span className="mt-1 block text-[10.5px] text-muted">We send the design here.</span>
        </label>

        <label className="block">
          <span className="text-[10.5px] uppercase tracking-[0.18em] text-muted">What kind of shop is it?</span>
          <select
            value={shopKind}
            onChange={(event) => setShopKind(event.target.value)}
            required
            className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3 py-2.5 text-[13.5px] text-paper outline-none focus:border-lime/60"
          >
            <option value="">Pick one</option>
            {SHOP_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {kind}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-[10.5px] uppercase tracking-[0.18em] text-muted">Instagram (optional)</span>
          <span className="mt-1.5 flex items-center gap-2 rounded-xl border border-line bg-ink px-3.5 py-2.5">
            <span className="text-[13px] text-muted">@</span>
            <input
              value={instagram}
              onChange={(event) => setInstagram(event.target.value)}
              maxLength={60}
              placeholder="your_shop"
              className="w-full bg-transparent text-[14px] outline-none"
            />
          </span>
          <span className="mt-1 block text-[10.5px] text-muted">No logo file? We can work from your profile.</span>
        </label>

        <label className="block">
          <span className="text-[10.5px] uppercase tracking-[0.18em] text-muted">
            What do they get for a full card? (optional)
          </span>
          <input
            value={reward}
            onChange={(event) => setReward(event.target.value)}
            maxLength={80}
            placeholder="A free coffee"
            className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
          />
        </label>
      </div>

      <div className="mt-4 rounded-xl border border-line bg-ink/50 p-3.5">
        <div className="text-[10.5px] uppercase tracking-[0.2em] text-muted">Your logo</div>
        <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
          A PNG or JPG. A square logo works best. We keep 15% clear around it.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-ink">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo.src} alt="Your logo" className="h-full w-full object-contain" />
            ) : (
              <span className="text-[10px] text-muted">None</span>
            )}
          </span>
          <label className="cursor-pointer rounded-lg border border-line px-3 py-2 text-[11.5px] text-muted transition hover:text-paper">
            {logo ? "Replace logo" : "Add your logo"}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                void chooseLogo(file);
              }}
            />
          </label>
          {logo ? (
            <button
              type="button"
              onClick={() => setLogo(null)}
              className="rounded-lg border border-line px-3 py-2 text-[11.5px] text-muted transition hover:text-danger"
            >
              Remove
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-3 rounded-xl border border-line bg-ink/50 p-3.5">
        <div className="text-[10.5px] uppercase tracking-[0.2em] text-muted">Photos of your shop</div>
        <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
          Up to 3. Your chair, your counter, your work. One of them can go on the card.
        </p>

        {photos.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {photos.map((photo, index) => (
              <span key={`${photo.name}-${index}`} className="relative block h-20 w-28 overflow-hidden rounded-xl border border-line bg-ink">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.src} alt="" className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => setPhotos((current) => current.filter((_, at) => at !== index))}
                  aria-label="Remove this photo"
                  className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-ink/80 text-[11px] text-paper"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        ) : null}

        {photos.length < 3 ? (
          <label className="mt-3 inline-flex cursor-pointer rounded-lg border border-line px-3 py-2 text-[11.5px] text-muted transition hover:text-paper">
            {photos.length === 0 ? "Add photos" : "Add another photo"}
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(event) => {
                const files = event.currentTarget.files;
                event.currentTarget.value = "";
                void choosePhotos(files);
              }}
            />
          </label>
        ) : null}
      </div>

      <label className="mt-4 block">
        <span className="text-[10.5px] uppercase tracking-[0.18em] text-muted">Anything else? (optional)</span>
        <textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          maxLength={500}
          rows={3}
          placeholder="Colours you like, a style, or what your customers call you."
          className="mt-1.5 w-full resize-none rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[13.5px] leading-relaxed outline-none focus:border-lime/60"
        />
      </label>

      <label className="mt-4 flex items-start gap-2.5 rounded-xl border border-line bg-ink px-3.5 py-3">
        <input
          type="checkbox"
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
          required
          className="mt-0.5 h-4 w-4 shrink-0 accent-lime"
        />
        <span className="text-[11.5px] leading-relaxed text-muted">
          Keep these details to design my card and email the design to me. If I do
          not use the card, delete them 90 days after my last email.
        </span>
      </label>

      {error ? (
        <p role="alert" className="mt-3 rounded-xl border border-danger/30 bg-danger-bg px-4 py-3 text-[12px] text-danger">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy}
        className="mt-4 w-full rounded-full bg-lime px-4 py-3 text-[13.5px] font-semibold text-shopink transition hover:brightness-105 disabled:opacity-50"
      >
        {busy ? "Sending…" : "Design my card"}
      </button>
      <p className="mt-2 text-center text-[10.5px] leading-relaxed text-muted">
        Nothing is set up and nothing is charged until you choose to use the card.
      </p>
    </form>
  );
}
