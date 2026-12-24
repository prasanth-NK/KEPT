import Link from "next/link";
import type { ReactNode } from "react";
import { brand } from "@/lib/brand";
import { money, moneyWhole } from "@/lib/money";
import WhyItPaysMotion from "./WhyItPaysMotion";

type IconName = "bolt" | "spark" | "smile" | "heart" | "cat" | "ghost" | "arrow";

function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  if (name === "bolt") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
        <path d="M13.5 2 4 14h6.8L9.5 22 20 10h-6.8L13.5 2Z" />
      </svg>
    );
  }
  if (name === "spark") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
        <path d="M12 2c.7 5.2 4.8 9.3 10 10-5.2.7-9.3 4.8-10 10-.7-5.2-4.8-9.3-10-10 5.2-.7 9.3-4.8 10-10Z" />
      </svg>
    );
  }
  if (name === "smile") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true" className={className}>
        <circle cx="12" cy="12" r="9.2" />
        <circle cx="9.2" cy="10" r="0.9" fill="currentColor" stroke="none" />
        <circle cx="14.8" cy="10" r="0.9" fill="currentColor" stroke="none" />
        <path d="M8.5 14.3a4.5 4.5 0 0 0 7 0" />
      </svg>
    );
  }
  if (name === "heart") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
        <path d="M12 21s-7.4-4.7-9.5-9.2C.9 8.2 3.1 4.2 6.9 4.2c2.1 0 3.9 1.1 5.1 2.8 1.2-1.7 3-2.8 5.1-2.8 3.8 0 6 4 4.4 7.6C19.4 16.3 12 21 12 21Z" />
      </svg>
    );
  }
  if (name === "cat") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
        <path d="M5 10V4.5l4.2 3A8.3 8.3 0 0 1 12 7c1 0 1.9.2 2.8.5l4.2-3V10a7 7 0 1 1-14 0Z" />
        <circle cx="9.5" cy="12.5" r="0.8" fill="currentColor" stroke="none" />
        <circle cx="14.5" cy="12.5" r="0.8" fill="currentColor" stroke="none" />
        <path d="M10.5 15.2h3" />
      </svg>
    );
  }
  if (name === "ghost") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
        <path d="M5 20V11a7 7 0 1 1 14 0v9l-2.8-2-2.2 2-2-2-2.2 2-2.8-2Z" />
        <circle cx="9.5" cy="11" r="0.9" fill="currentColor" stroke="none" />
        <circle cx="14.5" cy="11" r="0.9" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M4 12h15" />
      <path d="m14 6 6 6-6 6" />
    </svg>
  );
}

function Eyebrow({ index, children }: { index: string; children: ReactNode }) {
  return (
    <div className="inline-flex items-center gap-2.5 rounded-full border border-shopink/15 bg-sheet px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-quiet">
      <span className="h-2 w-2 rounded-full bg-lime" aria-hidden="true" />
      <span className="text-quiet">{index}</span>
      <span className="text-shopink/40">/</span>
      <span className="text-shopink">{children}</span>
    </div>
  );
}

function SectionTitle({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <h2
      className={`font-display text-[36px] font-medium leading-[0.98] tracking-[-0.045em] [text-wrap:balance] sm:text-[48px] ${className}`}
    >
      {children}
    </h2>
  );
}

function MiniQr({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 25 25" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M1 1h7v7H1V1Zm2 2v3h3V3H3Zm14-2h7v7h-7V1Zm2 2v3h3V3h-3ZM1 17h7v7H1v-7Zm2 2v3h3v-3H3ZM10 1h2v2h-2V1Zm3 2h2v2h-2V3Zm-3 3h2v2h-2V6Zm4 2h2v2h-2V8Zm-6 2h2v2H8v-2Zm4 0h3v2h-3v-2Zm5 0h2v2h-2v-2Zm3 0h4v2h-4v-2ZM1 10h2v2H1v-2Zm3 2h2v2H4v-2Zm4 2h3v2H8v-2Zm5 0h2v2h-2v-2Zm4 2h2v2h-2v-2Zm3-2h3v2h-3v-2Zm-9 4h2v2h-2v-2Zm4 0h2v3h-2v-3Zm4 1h2v3h-2v-3Zm3 2h2v3h-2v-3Zm-9 2h3v2h-3v-2Z" />
    </svg>
  );
}

function PassMock({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  return (
    <div
      className={`relative overflow-hidden rounded-[20px] bg-shopink text-wall shadow-[0_24px_48px_-24px_rgba(20,20,16,0.45)] ${
        compact ? "p-3.5" : "p-5"
      } ${className}`}
    >
      <div
        aria-hidden="true"
        className="anim-shine-sweep pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-white/20 to-transparent"
      />
      <div className="relative flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <span
            className={`grid place-items-center rounded-full bg-lime ${
              compact ? "h-5 w-5" : "h-6 w-6"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-shopink" />
          </span>
          <span className={compact ? "text-[10.5px] font-medium" : "text-[12.5px] font-medium"}>
            Marlow Coffee
          </span>
        </span>
        <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-wall/60">Wallet</span>
      </div>

      <div className={compact ? "mt-3" : "mt-5 flex items-baseline justify-between"}>
        <div>
          <span
            className={`font-display font-semibold tabular-nums ${
              compact ? "text-[22px]" : "text-[32px] leading-none"
            }`}
          >
            6
          </span>
          <span className="ml-1 text-[10px] text-wall/65">of 8</span>
        </div>
        {!compact ? <span className="text-[11px] text-lime">2 visits to go</span> : null}
      </div>

      <div className={`flex flex-wrap gap-1.5 ${compact ? "mt-2.5" : "mt-4"}`}>
        {Array.from({ length: 8 }).map((_, index) => (
          <span
            key={index}
            className={`${compact ? "h-3.5 w-3.5" : "h-5 w-5"} rounded-full ${
              index < 6 ? "bg-lime" : "border border-wall/30"
            }`}
          />
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-white/12 pt-2.5 text-[10px] text-wall/70">
        <span>Free flat white</span>
        <span className="font-mono">MC-409</span>
      </div>
    </div>
  );
}

function PhoneMock() {
  return (
    <div className="anim-float-slow w-[236px] rounded-[34px] border border-shopink/20 bg-sheet p-2.5 shadow-[0_24px_48px_-28px_rgba(20,20,16,0.28)]">
      <div className="mx-auto mb-2.5 h-1.5 w-12 rounded-full bg-shopink/15" />
      <PassMock />
      <div className="mt-2.5 flex items-center justify-center rounded-[12px] border border-shopink/10 bg-wall px-3 py-2.5">
        <MiniQr className="h-10 w-10 text-shopink" />
      </div>
    </div>
  );
}

function DashboardMock() {
  return (
    <div className="w-full max-w-[330px] rounded-[24px] border border-shopink/18 bg-sheet p-4 shadow-[0_24px_48px_-28px_rgba(20,20,16,0.25)]">
      <div className="flex items-center justify-between border-b border-shopink/10 pb-2.5">
        <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-muted">
          Counter · Live this week
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-bottledeep">
          <span className="relative flex h-2 w-2 items-center justify-center">
            <span className="anim-radar-ring absolute inset-0 rounded-full bg-lime" />
            <span className="relative h-1.5 w-1.5 rounded-full bg-lime" />
          </span>
          Open
        </span>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {[
          { label: "Visits", value: "148" },
          { label: "Members", value: "94" },
          { label: "Rewards", value: "17" },
        ].map((stat) => (
          <div key={stat.label} className="rounded-[12px] bg-wall px-2.5 py-2.5">
            <div className="font-mono text-[8px] uppercase tracking-[0.14em] text-muted">
              {stat.label}
            </div>
            <div className="mt-1 font-display text-[19px] font-semibold leading-none tabular-nums">
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex h-[76px] items-end gap-1.5">
        {[38, 52, 44, 68, 86, 100, 74].map((height, index) => (
          <div
            key={index}
            className="anim-bar-breathe flex-1 rounded-t-[5px] bg-lime"
            style={{
              height: `${height}%`,
              animationDelay: `${index * 0.22}s`,
            }}
          />
        ))}
      </div>
      <div className="mt-2 flex gap-1.5 text-center font-mono text-[8.5px] uppercase text-muted">
        {["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((day) => (
          <span key={day} className="flex-1">
            {day}
          </span>
        ))}
      </div>
    </div>
  );
}

const setupSteps = ["Choose the card", "Make it yours", "Print the QR", "First visit"];

const cardKinds = [
  {
    id: "stamps",
    name: "Stamps",
    body: "One stamp each visit. A full card earns the reward.",
    best: "Best for cafés and bakeries",
  },
  {
    id: "spin",
    name: "Spin to win",
    body: "A full card spins a wheel for one of your prizes.",
    best: "Best for bars and salons",
  },
  {
    id: "points",
    name: "Points",
    body: "Points for every visit, towards a reward.",
    best: "Best for shops with many small sales",
  },
  {
    id: "levels",
    name: "Levels",
    body: "A level that climbs with every visit, each with a perk.",
    best: "Best for studios and gyms",
  },
  {
    id: "prepaid",
    name: "Prepaid",
    body: "A balance they top up at the counter.",
    best: "Best for coffee and lunch",
  },
  {
    id: "membership",
    name: "Membership",
    body: "A set number of visits each month or week.",
    best: "Best for classes and clubs",
  },
  {
    id: "pack",
    name: "Visit pack",
    body: "A pack of visits sold upfront, like 10 classes.",
    best: "Best for yoga and pilates",
  },
  {
    id: "coupon",
    name: "Coupon",
    body: "One offer, used once, before its last day.",
    best: "Best for launches and quiet days",
  },
] as const;

type CardKindId = (typeof cardKinds)[number]["id"];

function KindArt({ id }: { id: CardKindId }) {
  if (id === "stamps") {
    return (
      <div className="mx-auto w-fit">
        <div className="grid grid-cols-4 gap-2.5">
          {Array.from({ length: 8 }).map((_, index) => (
            <span
              key={index}
              className={`h-6 w-6 rounded-full ${
                index < 6 ? "border border-shopink bg-lime" : "border border-shopink/30 bg-surface"
              }`}
            />
          ))}
        </div>
        <div className="mt-3 flex items-end justify-between gap-6 text-[8.5px]">
          <span className="font-mono text-muted">6 of 8</span>
          <span className="font-medium">Free flat white</span>
        </div>
      </div>
    );
  }

  if (id === "spin") {
    return (
      <div>
        <div className="relative mx-auto h-[84px] w-[84px]">
          <span className="absolute left-1/2 top-[-4px] z-10 h-2 w-2 -translate-x-1/2 rotate-45 bg-shopink" />
          <div
            className="hover-spin-wheel h-full w-full rounded-full border border-shopink/60 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              background:
                "conic-gradient(var(--ds-accent) 0 42%, var(--ds-coral) 42% 64%, var(--ds-sky) 64% 84%, var(--ds-sunshine) 84% 100%)",
            }}
          />
          <span className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-shopink bg-surface" />
        </div>
        <div className="mt-2 flex items-end justify-between text-[8.5px]">
          <span className="font-mono text-muted">full card</span>
          <span className="font-medium">spin for a prize</span>
        </div>
      </div>
    );
  }

  if (id === "points") {
    return (
      <div>
        <div className="font-display text-[30px] font-medium leading-none tracking-[-0.05em] tabular-nums">
          240
        </div>
        <div className="mt-1 font-mono text-[7.5px] uppercase tracking-[0.16em] text-muted">Points</div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-sandstone">
          <div className="h-full w-[80%] rounded-full bg-lime transition-all duration-500 group-hover:w-[92%]" />
        </div>
        <div className="mt-1.5 flex justify-between text-[8.5px] text-muted">
          <span>300 = free coffee</span>
          <span>80%</span>
        </div>
      </div>
    );
  }

  if (id === "levels") {
    return (
      <div>
        <div className="flex items-end justify-center gap-2.5">
          {[16, 24, 32, 44].map((height, index) => (
            <div key={index} className="flex flex-col items-center gap-1">
              {index === 3 ? (
                <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3 w-3 fill-sky">
                  <path d="m12 2 2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8-5.2-4.6 6.9-.7L12 2Z" />
                </svg>
              ) : (
                <span className="h-3" />
              )}
              <span
                className={`w-6 rounded-t-[3px] border border-shopink/40 ${
                  index === 3 ? "bg-lime" : "bg-surface"
                }`}
                style={{ height }}
              />
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-end justify-between text-[8.5px]">
          <span className="font-mono text-muted">level 3</span>
          <span className="font-medium">a perk each level</span>
        </div>
      </div>
    );
  }

  if (id === "prepaid") {
    return (
      <div>
        <div className="font-display text-[28px] font-medium leading-none tracking-[-0.05em] tabular-nums">
          {money(2400)}
        </div>
        <div className="mt-1 font-mono text-[7.5px] uppercase tracking-[0.16em] text-muted">Balance</div>
        <div className="mt-3 flex gap-1.5">
          {[5, 10].map((amount) => (
            <span
              key={amount}
              className="rounded-full border border-shopink/30 px-2 py-0.5 text-[8px]"
            >
              + {moneyWhole(amount * 100)}
            </span>
          ))}
        </div>
        <div className="mt-3 flex items-end justify-between text-[8.5px] text-muted">
          <span>top up at the till</span>
          <span>no fees</span>
        </div>
      </div>
    );
  }

  if (id === "membership") {
    return (
      <div>
        <div className="grid grid-cols-10 gap-1">
          {Array.from({ length: 20 }).map((_, index) => (
            <span
              key={index}
              className={`aspect-square rounded-full ${
                index < 12 ? "bg-lime" : "border border-shopink/25"
              }`}
            />
          ))}
        </div>
        <div className="mt-3 flex items-end justify-between text-[8.5px]">
          <span className="font-mono text-muted">12 of 20 this month</span>
          <span className="font-medium">8 left</span>
        </div>
      </div>
    );
  }

  if (id === "pack") {
    return (
      <div>
        <div className="grid grid-cols-5 gap-1">
          {Array.from({ length: 10 }).map((_, index) => (
            <span
              key={index}
              className={`h-5 rounded-[3px] ${
                index < 4
                  ? "border border-shopink/60 bg-lime"
                  : "border border-dashed border-shopink/30"
              }`}
            />
          ))}
        </div>
        <div className="mt-3 flex items-end justify-between text-[8.5px]">
          <span className="font-mono text-muted">10 visits</span>
          <span className="font-medium">6 left</span>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="rounded-[10px] border border-dashed border-shopink/50 px-3 py-4 text-center">
        <div className="font-display text-[23px] font-medium leading-none tracking-[-0.04em]">
          20% off
        </div>
        <div className="mt-1.5 font-mono text-[7.5px] uppercase tracking-[0.16em] text-muted">
          Ends 30 June
        </div>
      </div>
      <div className="mt-2 flex items-end justify-between text-[8.5px]">
        <span className="font-mono text-muted">one use</span>
        <span className="font-medium">before the last day</span>
      </div>
    </div>
  );
}

function KindFace({
  kind,
  className = "",
}: {
  kind: (typeof cardKinds)[number];
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`flex h-[196px] flex-col rounded-[18px] border border-shopink/15 bg-wall p-3.5 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-[12px] font-medium tracking-[-0.03em]">{brand.name}</span>
        <span className="font-mono text-[7.5px] uppercase tracking-[0.16em] text-muted">{kind.name}</span>
      </div>
      <div className="mt-3 flex flex-1 flex-col justify-center">
        <KindArt id={kind.id} />
      </div>
    </div>
  );
}

const steps: Array<{
  title: string;
  body: string;
  you: string;
  icon: IconName;
  tone: string;
}> = [
  {
    title: "The poster",
    body: "A customer points their camera at your QR and opens your join page.",
    you: "Print the poster once.",
    icon: "bolt",
    tone: "text-sky",
  },
  {
    title: "The first name",
    body: "They type a first name. No account, no download, no password.",
    you: "Nothing.",
    icon: "ghost",
    tone: "text-shopink",
  },
  {
    title: "The wallet",
    body: "The card is added to Apple Wallet or Google Wallet in a few seconds.",
    you: "Nothing.",
    icon: "spark",
    tone: "text-coral",
  },
  {
    title: "The stamp",
    body: "At the till, staff scan the card and add the visit. A full card earns the reward.",
    you: "One scan or one code.",
    icon: "heart",
    tone: "text-coral",
  },
];

function StepArt({ index }: { index: number }) {
  if (index === 0) {
    return (
      <div className="relative w-[120px] overflow-hidden rounded-[12px] border border-shopink/15 bg-sheet p-2.5 text-center shadow-[0_10px_24px_-16px_rgba(20,20,16,0.2)]">
        <div className="font-display text-[11px] font-medium">{brand.name}</div>
        <div className="relative mt-2 flex justify-center overflow-hidden rounded-[5px] bg-white p-1">
          <MiniQr className="h-14 w-14 text-shopink" />
          <span
            aria-hidden="true"
            className="counter-scan-line pointer-events-none absolute inset-x-1 top-1/2 h-0.5 rounded-full bg-lime shadow-[0_0_8px_#8ed462]"
          />
        </div>
        <div className="mt-1.5 font-mono text-[6.5px] uppercase tracking-[0.16em] text-muted">
          Scan to join
        </div>
      </div>
    );
  }

  if (index === 1) {
    return (
      <div className="w-[146px] rounded-[14px] border border-shopink/15 bg-sheet p-3 shadow-[0_10px_24px_-16px_rgba(20,20,16,0.2)]">
        <div className="font-display text-[12px] font-medium">{brand.name}</div>
        <div className="mt-2 font-mono text-[6.5px] uppercase tracking-[0.14em] text-muted">First name</div>
        <div className="mt-1 flex items-center rounded-[6px] border border-shopink/20 px-2 py-1.5 text-[9.5px] text-shopink">
          <span>maya</span>
          <span aria-hidden="true" className="anim-cursor-blink ml-0.5 inline-block h-3 w-[1.5px] bg-bottledeep" />
        </div>
        <div className="mt-2 rounded-full bg-lime py-1.5 text-center text-[9px] font-semibold">
          join
        </div>
      </div>
    );
  }

  if (index === 2) {
    return <PassMock compact className="w-[136px]" />;
  }

  return (
    <div className="w-[154px] rounded-[14px] border border-shopink/15 bg-sheet p-3 shadow-[0_10px_24px_-16px_rgba(20,20,16,0.2)]">
      <div className="flex items-center justify-between gap-2 font-mono text-[6.5px] uppercase tracking-[0.12em] text-muted">
        <span>Counter</span>
        <span>Marlow</span>
      </div>
      <div className="mt-2 rounded-full bg-shopink py-1.5 text-center text-[9px] font-medium text-wall">
        + add stamp
      </div>
      <div className="mt-2 flex items-center justify-between text-[8.5px]">
        <span className="font-medium">maya</span>
        <span className="font-mono font-medium">6 / 8</span>
      </div>
      <div className="mt-1.5 rounded-[6px] border border-shopink/12 bg-wall px-2 py-1 text-[7.5px] leading-snug text-quiet">
        Stamp added · 2 to go
      </div>
    </div>
  );
}

export default function HomeStory({ prepaidEnabled = false }: { prepaidEnabled?: boolean }) {
  return (
    <>
      <section className="pt-16 sm:pt-20">
        <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
          <div className="story-in flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <Eyebrow index="01">Setup</Eyebrow>
              <SectionTitle className="mt-4">Live the same afternoon.</SectionTitle>
            </div>
            <p className="text-[14px] leading-relaxed text-quiet">
              Rather not set it up yourself?{" "}
              <Link
                href="/design"
                className="font-medium text-shopink underline decoration-bottle decoration-2 underline-offset-4"
              >
                We design your card for free
              </Link>
              , in one working day.
            </p>
          </div>

          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {setupSteps.map((step, index) => (
              <div
                key={step}
                className="story-in editorial-card flex min-h-[64px] items-center gap-3.5 rounded-[20px] border border-shopink/14 bg-sheet px-4 py-3.5"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-lime font-mono text-[11px] font-semibold tabular-nums text-shopink">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="text-[15.5px] font-medium tracking-[-0.01em]">{step}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="pt-20 sm:pt-24">
        <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
          <div className="story-in">
            <Eyebrow index="02">Why it pays</Eyebrow>
            <SectionTitle className="mt-4 max-w-[20ch]">
              The card does more than count.
            </SectionTitle>
            <p className="mt-3 max-w-[56ch] text-[16.5px] leading-[1.58] text-quiet">
              Five small loops run after a customer joins. None of them needs another app, and each
              one gives a reason to walk back in.
            </p>
          </div>

          <WhyItPaysMotion />
        </div>
      </section>

      <section className="pt-20 sm:pt-24">
        <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
          <div className="story-in">
            <Eyebrow index="03">Two views</Eyebrow>
            <SectionTitle className="mt-4">One card, two views.</SectionTitle>
            <p className="mt-3 max-w-[56ch] text-[16.5px] leading-[1.58] text-quiet">
              The customer sees a clean card inside their wallet. You see visits, rewards, and
              where new regulars came from.
            </p>
          </div>

          <div className="mt-9 grid gap-6 lg:grid-cols-2">
            <article className="story-in editorial-card rounded-[34px] border border-shopink/15 bg-sheet p-6 sm:p-8">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
                    Customer phone
                  </span>
                  <h3 className="mt-1 font-display text-[24px] font-medium tracking-[-0.03em]">
                    What they see
                  </h3>
                </div>
                <span className="grid h-10 w-10 place-items-center rounded-full bg-wall">
                  <Icon name="smile" className="h-5 w-5 text-shopink" />
                </span>
              </div>

              <div
                aria-hidden="true"
                className="mt-5 flex min-h-[340px] items-center justify-center rounded-[24px] border border-shopink/10 bg-wall px-4 py-7"
              >
                <PhoneMock />
              </div>

              <ul className="mt-6 space-y-2.5">
                {[
                  "The card sits in the Apple or Google Wallet they already open daily.",
                  "Stamps or points update automatically after every scan.",
                  "One-tap prompt to earn a bonus when they invite a friend.",
                ].map((line) => (
                  <li key={line} className="flex items-start gap-3 text-[14.5px] text-quiet">
                    <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-lime" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </article>

            <article className="story-in editorial-card rounded-[34px] border border-shopink/15 bg-shopink p-6 text-wall sm:p-8">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-lime">
                    Counter & owner view
                  </span>
                  <h3 className="mt-1 font-display text-[24px] font-medium tracking-[-0.03em]">
                    What you see
                  </h3>
                </div>
                <span className="grid h-10 w-10 place-items-center rounded-full bg-white/10">
                  <Icon name="spark" className="h-5 w-5 text-lime" />
                </span>
              </div>

              <div
                aria-hidden="true"
                className="mt-5 flex min-h-[340px] items-center justify-center rounded-[24px] border border-white/10 bg-white/[0.04] px-4 py-7 text-shopink"
              >
                <DashboardMock />
              </div>

              <ul className="mt-6 space-y-2.5">
                {[
                  "Every visit, reward claimed, and weekly cadence at a glance.",
                  "A quiet win-back trigger when a regular misses their routine.",
                  "Instant staff counter access from any browser with role permissions.",
                ].map((line) => (
                  <li key={line} className="flex items-start gap-3 text-[14.5px] text-wall/80">
                    <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-lime" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </article>
          </div>
        </div>
      </section>

      <section id="card-kinds" className="scroll-mt-28 pt-20 sm:pt-24">
        <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
          <div className="story-in flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <Eyebrow index="04">{prepaidEnabled ? "Eight" : "Seven"} card formats</Eyebrow>
              <SectionTitle className="mt-4">Pick the card your shop runs on.</SectionTitle>
              <p className="mt-3 max-w-[56ch] text-[16.5px] leading-[1.58] text-quiet">
                Not every shop works by stamps. Pick points, levels,{prepaidEnabled ? " prepaid balance," : ""} memberships,
                or packs — every one ships in Apple Wallet and Google Wallet.
              </p>
            </div>
            <Link
              href="/cards"
              className="press shrink-0 rounded-full border border-shopink/20 bg-sheet px-5 py-3 text-[14.5px] font-medium text-shopink transition hover:border-shopink/45"
            >
              Interactive deck →
            </Link>
          </div>

          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {cardKinds.filter((kind) => prepaidEnabled || kind.id !== "prepaid").map((kind, idx) => (
              <Link
                key={kind.id}
                href="/cards"
                className="story-in editorial-card group flex flex-col rounded-[28px] border border-shopink/14 bg-sheet p-4.5"
              >
                <div className="mb-3 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
                  <span>{String(idx + 1).padStart(2, "0")}</span>
                  <span className="transition group-hover:text-shopink">Explore →</span>
                </div>
                <KindFace kind={kind} />
                <h3 className="mt-4 font-display text-[19px] font-medium tracking-[-0.02em] text-shopink">
                  {kind.name}
                </h3>
                <p className="mt-1.5 text-[14px] leading-[1.52] text-quiet">{kind.body}</p>
                <p className="mt-auto pt-3 font-mono text-[10.5px] uppercase tracking-[0.1em] text-bottledeep">
                  {kind.best}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-28 pt-20 pb-10 sm:pt-24">
        <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
          <div className="story-in">
            <Eyebrow index="05">How it works</Eyebrow>
            <SectionTitle className="mt-4">Four steps from poster to regular.</SectionTitle>
            <p className="mt-3 max-w-[54ch] text-[16.5px] leading-[1.58] text-quiet">
              The customer does most of it on their own phone in fifteen seconds. Your staff only
              need one scan at the till.
            </p>
          </div>

          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step, index) => (
              <article
                key={step.title}
                className="story-in editorial-card flex flex-col rounded-[28px] border border-shopink/14 bg-sheet p-5"
              >
                <div className="flex items-center justify-between border-b border-shopink/10 pb-3">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted">
                    Step {String(index + 1).padStart(2, "0")}
                  </span>
                  <Icon name={step.icon} className={`h-5 w-5 ${step.tone}`} />
                </div>

                <div
                  aria-hidden="true"
                  className="mt-4 flex min-h-[168px] items-center justify-center rounded-[20px] bg-wall p-3"
                >
                  <StepArt index={index} />
                </div>

                <h3 className="mt-5 font-display text-[19px] font-medium tracking-[-0.02em]">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-[14px] leading-[1.55] text-quiet">{step.body}</p>

                <div className="mt-auto pt-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-wall px-3 py-1 font-mono text-[10.5px] text-shopink">
                    <span className="h-1.5 w-1.5 rounded-full bg-lime" aria-hidden="true" />
                    You do: {step.you}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
