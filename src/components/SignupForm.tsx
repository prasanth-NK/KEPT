"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { signupAction } from "@/app/signup/actions";
import WalletPassFrame from "@/components/WalletPassFrame";
import { CARD_MATERIALS } from "@/lib/cards/materials";
import type { SignupState } from "@/lib/forms";
import { money } from "@/lib/money";
import {
  SIGNUP_KINDS,
  SIGNUP_KIND_UI,
  type SignupKind,
} from "@/lib/signup-kinds";

const initial: SignupState = { error: "" };

const inputClass =
  "mt-1.5 w-full rounded-[12px] border border-shopink/20 bg-wall/70 px-3.5 py-3 text-[14px] text-shopink outline-none transition placeholder:text-quiet/65 focus:border-shopink focus:bg-sheet";

const benefits = [
  "A join page with its own printable QR poster",
  "A live counter that runs on any browser or tablet",
  "Edit rewards, finishes, and messages anytime",
];

function previewProps(kind: SignupKind, shopName: string, reward: string) {
  const ui = SIGNUP_KIND_UI[kind];
  const displayShop = shopName.trim() || "Marlow Coffee";
  const displayReward = reward.trim() || ui.placeholder;

  switch (kind) {
    case "spin":
      return {
        label: "SPIN TO WIN",
        value: "3",
        target: "of 8",
        toGo: "5 visits to spin",
        rewardLabel: "Top prize",
        reward: displayReward,
        dots: true,
        earned: 3,
        total: 8,
      };
    case "points":
      return {
        label: "POINTS",
        value: "20",
        unit: "points",
        toGo: "40 more to redeem",
        rewardLabel: "Next reward",
        reward: displayReward,
        dots: false,
        earned: 20,
        total: 60,
      };
    case "levels":
      return {
        label: "LEVELS",
        value: "Regular",
        toGo: "5 visits to Silver · Gold at 12",
        rewardLabel: "Top perk",
        reward: displayReward,
        dots: false,
        earned: 4,
        total: 12,
      };
    case "prepaid":
      return {
        label: "PREPAID",
        value: money(2500),
        toGo: "Ready to spend at the till",
        rewardLabel: "Top-up bonus",
        reward: displayReward,
        dots: false,
        earned: 5,
        total: 8,
      };
    case "membership":
      return {
        label: "MEMBERSHIP",
        value: "2",
        target: "visits left",
        toGo: "Renews monthly",
        rewardLabel: "Plan",
        reward: displayReward,
        dots: false,
        earned: 1,
        total: 2,
      };
    case "pack":
      return {
        label: "VISIT PACK",
        value: "10",
        target: "visits",
        toGo: "Valid 180 days",
        rewardLabel: "Pack",
        reward: displayReward,
        dots: false,
        earned: 7,
        total: 10,
      };
    case "coupon":
      return {
        label: "COUPON",
        value: "Ready",
        toGo: "One use · 30 days",
        rewardLabel: "Offer",
        reward: displayReward,
        coupon: true,
        status: "Ready",
        details: "Show at checkout to claim once.",
      };
    default:
      return {
        label: "STAMPS",
        value: "1",
        target: "of 8",
        toGo: "7 stamps to go",
        rewardLabel: "Reward",
        reward: displayReward,
        dots: true,
        earned: 1,
        total: 8,
      };
  }
}

export default function SignupForm({
  initialKind = "stamps",
  prepaidEnabled = false,
  slow = false,
}: {
  initialKind?: SignupKind;
  prepaidEnabled?: boolean;
  slow?: boolean;
}) {
  const [kind, setKind] = useState<SignupKind>(initialKind);
  const [shopName, setShopName] = useState("");
  const [reward, setReward] = useState("");
  const [startedAt] = useState(() => Date.now());
  const [state, action, pending] = useActionState(signupAction, initial);

  const ui = SIGNUP_KIND_UI[kind];
  const material = CARD_MATERIALS[kind];
  const preview = previewProps(kind, shopName, reward);

  return (
    <div className="grid gap-10 lg:grid-cols-[0.94fr_1.06fr] lg:items-start lg:gap-14">
      <section className="lg:sticky lg:top-24">
        <div className="rise inline-flex items-center gap-2.5 rounded-full border border-shopink/15 bg-sheet px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-quiet">
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-lime" />
          <span>New shop · Live preview</span>
        </div>

        <h1 className="rise rise-1 mt-5 font-display text-[48px] font-medium leading-[0.92] tracking-[-0.055em] sm:text-[68px] sm:leading-[0.9]">
          Your shop.
          <br />
          Your card.
        </h1>

        <p className="rise rise-2 mt-4 max-w-[42ch] text-[16px] leading-[1.58] text-quiet">
          Pick a card format and name your shop. Your live pass preview updates as you type.
        </p>

        <div className="rise rise-2 mt-7 max-w-[390px]">
          <WalletPassFrame
            kind={kind}
            shopName={shopName.trim() || "Marlow Coffee"}
            material={material}
            {...preview}
          />
          <p className="mt-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted">
            Preview · {material.finish}
          </p>
        </div>

        <ul className="mt-7 space-y-2.5">
          {benefits.map((benefit) => (
            <li key={benefit} className="flex items-center gap-2.5 text-[14px] text-quiet">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-lime" aria-hidden="true" />
              {benefit}
            </li>
          ))}
        </ul>

        <p className="mt-6 max-w-[42ch] text-[13.5px] leading-relaxed text-quiet">
          One card format per shop, locked once your first customer joins. Rather have us build it?{" "}
          <Link
            href="/design"
            className="font-medium text-shopink underline decoration-bottle decoration-2 underline-offset-4"
          >
            We&apos;ll design your card for free.
          </Link>
        </p>
      </section>

      <section className="rounded-[34px] border border-shopink/14 bg-sheet p-6 shadow-[0_28px_60px_-34px_rgba(20,20,16,0.2)] sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-[28px] font-medium leading-tight tracking-[-0.04em]">
            Make your shop
          </h2>
          <span className="rounded-full bg-wall px-3 py-1 font-mono text-[10.5px] uppercase tracking-[0.14em] text-quiet">
            Apple &amp; Google Wallet
          </span>
        </div>
        <p className="mt-1.5 text-[13.5px] text-quiet">
          First 100 visits free. No card needed.
        </p>

        {slow ? (
          <p
            role="alert"
            className="mt-4 rounded-[16px] border border-warning/30 bg-warning-bg px-4 py-3 text-[12px] text-warning"
          >
            Too many tries. Wait a minute and try again.
          </p>
        ) : null}

        <form action={action} className="mt-6">
          <input type="hidden" name="startedAt" value={startedAt} />
          <div aria-hidden="true" className="absolute left-[-9999px] top-auto h-px w-px overflow-hidden">
            <label>
              Company website
              <input name="companyWebsite" type="text" tabIndex={-1} autoComplete="off" />
            </label>
          </div>

          <fieldset>
            <legend className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-muted">
              Card kind
            </legend>
            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SIGNUP_KINDS.filter((id) => prepaidEnabled || id !== "prepaid").map((id) => {
                const option = SIGNUP_KIND_UI[id];
                const mat = CARD_MATERIALS[id];
                const selected = kind === id;
                return (
                  <label
                    key={id}
                    className={`press flex cursor-pointer items-center justify-center gap-2 rounded-[14px] border px-2.5 py-[11px] transition focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-bottle ${
                      selected
                        ? "border-shopink bg-shopink text-wall shadow-[0_10px_20px_-14px_rgba(20,20,16,0.45)]"
                        : "border-shopink/15 bg-wall/65 text-shopink hover:border-shopink/40"
                    }`}
                  >
                    <input
                      type="radio"
                      name="kindChoice"
                      value={id}
                      checked={selected}
                      onChange={() => setKind(id)}
                      className="sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ background: mat.accent }}
                    />
                    <span className="truncate text-[12.5px] font-medium">{option.label}</span>
                  </label>
                );
              })}
            </div>
            <input type="hidden" name="kind" value={kind} />
            <p className="mt-2.5 text-[12px] leading-relaxed text-quiet">{ui.note}</p>
          </fieldset>

          <div className="mt-5 space-y-4 border-t border-shopink/12 pt-5">
            <label className="block">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-muted">
                Shop name
              </span>
              <input
                name="shopName"
                required
                minLength={2}
                maxLength={60}
                autoComplete="organization"
                value={shopName}
                onChange={(event) => setShopName(event.target.value)}
                aria-invalid={state.error ? true : undefined}
                aria-describedby={state.error ? "signup-error" : undefined}
                placeholder="Marlow Coffee"
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-muted">
                {ui.rewardLabel}
              </span>
              <input
                name="reward"
                required
                minLength={2}
                maxLength={60}
                value={reward}
                onChange={(event) => setReward(event.target.value)}
                placeholder={ui.placeholder}
                className={inputClass}
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-muted">
                  Your name
                </span>
                <input
                  name="ownerName"
                  required
                  minLength={2}
                  maxLength={60}
                  autoComplete="name"
                  placeholder="Maya D'Souza"
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-muted">
                  Email
                </span>
                <input
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@yourshop.com"
                  className={inputClass}
                />
              </label>
            </div>

            <label className="block">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-muted">
                Password
              </span>
              <input
                name="password"
                type="password"
                required
                minLength={8}
                maxLength={200}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                className={inputClass}
              />
            </label>
          </div>

          {state.error ? (
            <p
              id="signup-error"
              role="alert"
              className="mt-4 rounded-xl border border-danger/30 bg-danger-bg px-3.5 py-3 text-[12.5px] leading-relaxed text-danger"
            >
              {state.error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={pending}
            aria-busy={pending}
            className="press mt-5 w-full rounded-full bg-lime px-4 py-3.5 text-[15px] font-semibold text-shopink transition hover:bg-accent-hover disabled:opacity-50"
          >
            {pending ? "Making your shop…" : "Create my shop"}
          </button>

          <p className="mt-2.5 text-center text-[12px] text-quiet">
            Your join page opens next.
          </p>

          <p className="mt-4 border-t border-shopink/12 pt-4 text-center text-[13px] text-quiet">
            Already have a shop?{" "}
            <Link
              href="/staff/login"
              className="font-semibold text-shopink underline decoration-bottle decoration-2 underline-offset-4"
            >
              Sign in
            </Link>
          </p>
        </form>
      </section>
    </div>
  );
}
