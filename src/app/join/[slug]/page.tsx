import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import CopyLink from "@/components/CopyLink";
import JoinForm from "@/components/JoinForm";
import WalletPassFrame from "@/components/WalletPassFrame";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { BrandWordmark } from "@/components/ui/BrandWordmark";
import { currentStaff } from "@/lib/auth";
import { allowanceFor } from "@/lib/billing/allowance";
import { faceForShop } from "@/lib/cards/engine";
import { materialForShopColors } from "@/lib/cards/materials";
import { normaliseJoinSource } from "@/lib/join";
import { baseUrlFrom } from "@/lib/request";
import { ensureSeed } from "@/lib/seed";
import { getShopBySlug } from "@/lib/shops";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  await ensureSeed();
  const { slug } = await params;
  const shop = await getShopBySlug(slug);
  return {
    title: shop ? `Join ${shop.name}` : "Join",
    robots: { index: false, follow: false },
  };
}

export default async function JoinPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ ref?: string; src?: string; new?: string; slow?: string }>;
}) {
  await ensureSeed();
  const { slug } = await params;
  const shop = await getShopBySlug(slug);
  if (!shop) notFound();
  const query = await searchParams;
  const ref = (query.ref ?? "").trim().toUpperCase().slice(0, 8);
  const source = normaliseJoinSource(query.src);
  const baseUrl = baseUrlFrom(await headers());

  // The owner lands here right after signup. Confirm the session belongs to
  // this shop before showing setup links; a shared join link stays clean.
  const viewer = query.new === "1" ? await currentStaff() : null;
  const justCreated = viewer?.shop.id === shop.id;

  const face = faceForShop(shop);
  const material = materialForShopColors(shop.colors, face.kind);
  const allowance = await allowanceFor(shop.id);
  const cardWord =
    face.kind === "coupon"
      ? "coupon"
      : face.kind === "points"
        ? "points card"
        : face.kind === "spin"
          ? "spin card"
          : face.kind === "levels"
            ? "level card"
            : face.kind === "prepaid"
              ? "prepaid card"
              : face.kind === "membership"
                ? "membership card"
                : face.kind === "pack"
                  ? "visit pack"
                  : "stamp card";

  const posterJoinUrl = `${baseUrl}/join/${encodeURIComponent(shop.slug)}?src=poster`;
  const posterQr = justCreated
    ? await QRCode.toDataURL(posterJoinUrl, {
        width: 240,
        margin: 1,
        color: { dark: "#111612", light: "#ffffff" },
      })
    : "";

  const initials = shop.name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "SP";

  return (
    <div className="min-h-screen bg-[var(--kept-bg)] text-[var(--kept-ink)]">
      {justCreated ? (
        <section className="border-b border-[var(--kept-border)] bg-[var(--kept-surface)]">
          <header className="border-b border-[var(--kept-border)] bg-[var(--kept-bg)]">
            <div className="mx-auto flex max-w-[var(--kept-max-width)] flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-8">
              <div className="flex items-center gap-3">
                <BrandWordmark href="/counter" size="sm" />
                <Badge variant="neutral">
                  {allowance.plan === "unlimited"
                    ? "Unlimited plan"
                    : `Free plan · ${allowance.used} of ${allowance.limit} visits used`}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[14px]">
                <Link href="/counter" className="font-semibold text-[var(--kept-ink)] hover:underline">
                  Counter
                </Link>
                <Link href="/counter/dashboard" className="px-2 text-[var(--kept-ink-muted)] hover:text-[var(--kept-ink)]">
                  Dashboard
                </Link>
                <Link href="/counter/plan" className="px-2 text-[var(--kept-ink-muted)] hover:text-[var(--kept-ink)]">
                  Plan &amp; billing
                </Link>
              </div>
            </div>
          </header>

          <div className="mx-auto grid max-w-[var(--kept-max-width)] gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success">✓ Shop created</Badge>
                <span className="text-[13px] font-semibold text-[var(--kept-ink-muted)]">
                  Your shop is live
                </span>
              </div>
              <h1 className="mt-3 text-[34px] leading-[1.1] tracking-[-0.03em] sm:text-[42px]">
                <span className="font-light">Four quick steps</span>{" "}
                <span className="font-extrabold">to your first stamp.</span>
              </h1>
              <p className="mt-2 text-[15px] text-[var(--kept-ink-muted)]">
                1 of 4 complete. Share your join link or print the poster for your till.
              </p>

              <div className="mt-6 space-y-3">
                {/* Step 1: done */}
                <div className="flex items-center justify-between gap-4 rounded-[18px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-4">
                  <div className="flex items-center gap-3.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--kept-success-bg)] text-[14px] font-extrabold text-[var(--kept-success)]">
                      ✓
                    </span>
                    <div>
                      <div className="text-[15px] font-bold line-through decoration-[var(--kept-ink-muted)]/60">
                        Create your {cardWord}
                      </div>
                      <div className="text-[13px] text-[var(--kept-ink-muted)]">
                        {shop.name} · {face.reward}
                      </div>
                    </div>
                  </div>
                  <Link
                    href="/counter/design"
                    className="text-[14px] font-semibold text-[var(--kept-ink)] hover:underline"
                  >
                    Edit
                  </Link>
                </div>

                {/* Step 2: Print poster (active) */}
                <div className="flex flex-col justify-between gap-4 rounded-[18px] border-2 border-[var(--kept-ink)] bg-[var(--kept-bg)] p-4 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-3.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--kept-green)] text-[14px] font-extrabold text-[var(--kept-ink)]">
                      2
                    </span>
                    <div>
                      <div className="text-[15px] font-bold">Print your counter poster</div>
                      <div className="text-[13px] text-[var(--kept-ink-muted)]">
                        Download your A4 QR poster for the till.
                      </div>
                    </div>
                  </div>
                  <Link href="/counter/poster.pdf" className="kept-btn kept-btn-primary shrink-0">
                    Download A4 PDF →
                  </Link>
                </div>

                {/* Step 3: Counter */}
                <div className="flex flex-col justify-between gap-4 rounded-[18px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-4 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-3.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--kept-surface)] text-[14px] font-extrabold text-[var(--kept-ink)]">
                      3
                    </span>
                    <div>
                      <div className="text-[15px] font-bold">Try a test stamp on your counter</div>
                      <div className="text-[13px] text-[var(--kept-ink-muted)]">
                        Scan your own phone once so staff know how fast it feels.
                      </div>
                    </div>
                  </div>
                  <Link href="/counter" className="kept-btn kept-btn-secondary shrink-0">
                    Open the counter
                  </Link>
                </div>

                {/* Step 4: Team */}
                <div className="flex flex-col justify-between gap-4 rounded-[18px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-4 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-3.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--kept-surface)] text-[14px] font-extrabold text-[var(--kept-ink)]">
                      4
                    </span>
                    <div>
                      <div className="text-[15px] font-bold">Invite your team (optional)</div>
                      <div className="text-[13px] text-[var(--kept-ink-muted)]">
                        Give staff their own login for the counter.
                      </div>
                    </div>
                  </div>
                  <Link href="/counter/team" className="kept-btn kept-btn-secondary shrink-0">
                    Add staff
                  </Link>
                </div>
              </div>
            </div>

            {/* Right: Poster preview + copy link + print link */}
            <aside className="rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-5 shadow-[var(--kept-shadow-sm)]">
              <div className="text-center text-[13px] font-semibold text-[var(--kept-ink-muted)]">
                Ready-to-print A4 counter poster
              </div>
              <div
                className="mt-3 rounded-[18px] p-6 text-center"
                style={{ background: material.surface, color: material.foreground }}
              >
                <div
                  className="mx-auto grid h-9 w-9 place-items-center rounded-[10px] text-[13px] font-extrabold"
                  style={{ backgroundColor: material.accent, color: material.accentText }}
                >
                  {initials}
                </div>
                <div className="mt-2.5 text-[18px] font-extrabold tracking-tight">{shop.name}</div>
                <p className="mt-1 text-[13px]" style={{ color: material.muted }}>
                  {face.reward}
                </p>
                <div className="mx-auto mt-4 inline-flex flex-col items-center rounded-[14px] bg-white p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={posterQr}
                    alt={`QR poster to join ${shop.name}`}
                    width={140}
                    height={140}
                    className="block h-[140px] w-[140px]"
                  />
                  <span className="mt-1.5 font-mono text-[11px] font-bold tracking-[0.08em] text-[var(--kept-ink)]">
                    SCAN TO JOIN
                  </span>
                </div>
                <p className="mt-3 text-[12px]" style={{ color: material.muted }}>
                  Point your camera · Adds to Apple &amp; Google Wallet
                </p>
              </div>

              <div className="mt-4 space-y-2.5">
                <CopyLink url={`${baseUrl}/join/${encodeURIComponent(shop.slug)}`} />
                <div className="grid grid-cols-2 gap-2.5">
                  <Link href="/counter/poster" className="kept-btn kept-btn-dark">
                    Print the poster
                  </Link>
                  <Link href="/counter/plan" className="kept-btn kept-btn-secondary">
                    Plan &amp; billing
                  </Link>
                </div>
              </div>
            </aside>
          </div>
        </section>
      ) : null}

      <main className="mx-auto flex w-full max-w-[430px] flex-col px-5 py-8">
        <header className="flex items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-2.5">
            <span
              className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] text-[12px] font-extrabold"
              style={{ backgroundColor: material.accent, color: material.accentText }}
            >
              {initials}
            </span>
            <span className="truncate text-[16px] font-bold tracking-tight">{shop.name}</span>
          </span>
          <Badge variant="neutral">Join</Badge>
        </header>

        <div className="mt-5">
          <WalletPassFrame
            kind={face.kind}
            shopName={shop.name}
            label={face.label}
            value={face.value}
            target={face.target}
            unit={face.unit}
            toGo={face.toGo}
            reward={face.reward}
            details={face.details}
            earned={face.earned}
            total={face.total}
            dots={face.dots}
            coupon={face.coupon}
            status={face.status}
            endsMs={face.endsMs}
            material={material}
          />
        </div>

        <h1 className="mt-7 text-[32px] leading-[1.08] tracking-[-0.03em]">
          {allowance.paused ? (
            <span className="font-bold">This card is paused.</span>
          ) : (
            <>
              <span className="sr-only">{`Get your ${cardWord}`}</span>
              <span aria-hidden="true">
                <span className="font-light">Get your</span>{" "}
                <span className="font-extrabold">{cardWord}</span>
              </span>
            </>
          )}
        </h1>
        <p className="mt-2 text-[15px] leading-[22px] text-[var(--kept-ink-muted)]">
          {allowance.paused
            ? `${shop.name} is not taking new cards right now. Ask the staff for news.`
            : `Type your first name. Your ${cardWord} goes into your phone in a few seconds.`}
        </p>

        {!allowance.paused && face.kind === "stamps" && shop.welcome_stamp ? (
          <p className="mt-3.5 inline-flex w-fit items-center gap-2 rounded-full bg-[var(--kept-green-soft)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--kept-success)]">
            <span className="h-2 w-2 rounded-full bg-[var(--kept-success)]" aria-hidden="true" />
            Your first stamp is on us
          </p>
        ) : null}

        {!allowance.paused && face.kind === "stamps" && ref && shop.referral_stamps > 0 ? (
          <p className="mt-2 inline-flex w-fit rounded-full border border-[var(--kept-border)] bg-[var(--kept-surface)] px-3.5 py-1.5 text-[13px] text-[var(--kept-ink)]">
            A friend sent you. You both get a stamp after your first visit.
          </p>
        ) : null}

        {query.slow === "1" && !allowance.paused ? (
          <Alert variant="warning" className="mt-4">
            Too many tries. Wait a minute, then try again.
          </Alert>
        ) : null}

        {allowance.paused ? (
          <div className="mt-4 rounded-[20px] border border-[var(--kept-border)] bg-[var(--kept-surface)] p-5">
            <p className="m-0 text-[14px] leading-[20px] text-[var(--kept-ink-muted)]">
              A card already in a phone keeps working. Ask the staff when the shop opens again.
            </p>
          </div>
        ) : (
          <div className="mt-4 rounded-[24px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-5 shadow-[var(--kept-shadow-sm)]">
            <JoinForm
              slug={shop.slug}
              shopName={shop.name}
              refCode={ref || undefined}
              source={source}
              kind={face.kind}
            />
          </div>
        )}

        <p className="mt-5 text-[13px] leading-[19px] text-[var(--kept-ink-muted)]">
          {allowance.paused
            ? "Nothing is lost. The shop keeps every card and every stamp it collected."
            : face.coupon
              ? "The coupon lives in Apple Wallet on iPhone or Google Wallet on Android. Show it once at the counter. There is nothing to install."
              : "The card lives in Apple Wallet on iPhone or Google Wallet on Android. There is nothing to install, and you can delete it at any time."}
        </p>
      </main>
    </div>
  );
}
