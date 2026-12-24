"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { signupAction } from "@/app/signup/actions";
import { Alert } from "@/components/ui/Alert";
import { WalletCardPreview, type WalletCardKind } from "@/components/ui/WalletCardPreview";
import { CARD_MATERIALS } from "@/lib/cards/materials";
import type { SignupState } from "@/lib/forms";
import { SIGNUP_KINDS, SIGNUP_KIND_UI, type SignupKind } from "@/lib/signup-kinds";

const initial: SignupState = { error: "" };

const rewardSuggestions: Record<SignupKind, string[]> = {
  stamps: ["Free flat white", "Free sourdough loaf", "£5 off a trim", "Free pastry"],
  spin: ["Free cut and finish", "10% off next visit", "Free dessert"],
  points: ["Free scented candle", "Free coffee & pastry", "£10 off treatments"],
  levels: ["Free pastry on Fridays", "20% member perk", "Priority booking"],
  prepaid: ["10% bonus credit", "£5 welcome bonus"],
  membership: ["Studio monthly pass", "Unlimited filter coffee"],
  pack: ["10 classes bundle", "5 washes bundle"],
  coupon: ["20% off your first order", "Free hot drink"],
};

const stepLabels = [
  "Shop & card kind",
  "Reward setup",
  "Your details",
  "Create password",
] as const;

function shopInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  if (words[0]) return words[0].slice(0, 2).toUpperCase();
  return "AO";
}

function previewKindData(kind: SignupKind, reward: string) {
  const ui = SIGNUP_KIND_UI[kind];
  const displayReward = reward.trim() || ui.placeholder;
  switch (kind) {
    case "spin":
      return {
        kind: "spin" as WalletCardKind,
        metricValue: "3/8",
        stampsEarned: 3,
        stampsTotal: 8,
        rewardLabel: "Top prize",
        rewardText: displayReward,
      };
    case "points":
      return {
        kind: "points" as WalletCardKind,
        metricValue: "20",
        pointsEarned: 20,
        pointsGoal: 60,
        rewardLabel: "Next reward",
        rewardText: displayReward,
      };
    case "levels":
      return {
        kind: "levels" as WalletCardKind,
        metricValue: "Regular",
        levels: ["Regular", "Silver", "Gold"],
        activeLevelIndex: 0,
        rewardLabel: "Top perk",
        rewardText: displayReward,
      };
    case "membership":
      return {
        kind: "membership" as WalletCardKind,
        metricValue: "2",
        visitsLeft: 2,
        validNote: "This month",
        rewardLabel: "Plan",
        rewardText: displayReward,
      };
    case "pack":
      return {
        kind: "pack" as WalletCardKind,
        metricValue: "10",
        visitsLeft: 10,
        validNote: "Valid for 180 days",
        rewardLabel: "Pack",
        rewardText: displayReward,
      };
    case "coupon":
      return {
        kind: "coupon" as WalletCardKind,
        metricValue: "1",
        couponHeadline: "Ready to use",
        couponNote: "Once only",
        rewardLabel: "Offer",
        rewardText: displayReward,
      };
    default:
      return {
        kind: "stamps" as WalletCardKind,
        metricValue: "3/8",
        stampsEarned: 3,
        stampsTotal: 8,
        rewardLabel: "Reward",
        rewardText: displayReward,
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
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [kind, setKind] = useState<SignupKind>(initialKind);
  const [shopName, setShopName] = useState("");
  const [reward, setReward] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [clientError, setClientError] = useState("");
  const [startedAt] = useState(() => Date.now());
  const [state, action, pending] = useActionState(signupAction, initial);

  useEffect(() => {
    if (!state.error) return;
    if (/email|account/i.test(state.error)) setStep(3);
    else if (/password/i.test(state.error)) setStep(4);
    else if (/reward|offer/i.test(state.error)) setStep(2);
    else if (/shop/i.test(state.error)) setStep(1);
  }, [state.error]);

  const availableKinds = SIGNUP_KINDS.filter((id) => prepaidEnabled || id !== "prepaid");
  const ui = SIGNUP_KIND_UI[kind];
  const material = CARD_MATERIALS[kind];
  const preview = previewKindData(kind, reward);
  const displayError = clientError || state.error;

  function nextStep() {
    setClientError("");
    if (step === 1 && shopName.trim().length < 2) {
      setClientError("Enter your shop name (at least 2 characters).");
      return;
    }
    if (step === 2 && reward.trim().length < 2) {
      setClientError(`Enter your ${ui.rewardLabel.toLowerCase()} text (at least 2 characters).`);
      return;
    }
    if (step === 3) {
      if (ownerName.trim().length < 2) {
        setClientError("Enter your name (at least 2 characters).");
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setClientError("Enter a valid email address.");
        return;
      }
    }
    setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : 4));
  }

  function prevStep() {
    setClientError("");
    setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : 1));
  }

  return (
    <div className="grid items-start gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14">
      {/* Left: Guided 4-step signup card */}
      <section className="rounded-[28px] border border-[var(--kept-border)] bg-[var(--kept-bg)] p-6 shadow-[var(--kept-shadow-sm)] sm:p-9">
        {/* Progress bar */}
        <div className="mb-6">
          <div className="mb-2 flex items-center justify-between text-[13px] font-semibold text-[var(--kept-ink-muted)]">
            <span>
              Question {step} of 4 · {stepLabels[step - 1]}
            </span>
            <span>Your shop.</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--kept-border)]">
            <div
              className="h-full rounded-full bg-[var(--kept-ink)] transition-all duration-200"
              style={{ width: `${step * 25}%` }}
            />
          </div>
        </div>

        {slow ? (
          <Alert variant="warning" className="mb-5">
            Too many tries. Wait a minute and try again.
          </Alert>
        ) : null}

        {displayError ? (
          <Alert variant="error" className="mb-5">
            <span id="signup-error">{displayError}</span>
          </Alert>
        ) : null}

        <form action={action} noValidate={false}>
          <input type="hidden" name="startedAt" value={startedAt} />
          <input type="hidden" name="kind" value={kind} />
          <div aria-hidden="true" className="absolute left-[-9999px] top-auto h-px w-px overflow-hidden">
            <label>
              Company website
              <input name="companyWebsite" type="text" tabIndex={-1} autoComplete="off" />
            </label>
          </div>

          {/* Step 1: Card kind + Shop name */}
          <div className={step === 1 ? "block" : "hidden"}>
            <h1 className="m-0 text-[34px] leading-[1.1] tracking-[-0.03em] sm:text-[42px] sm:leading-[46px]">
              <span className="font-light">What is your shop</span>{" "}
              <span className="font-extrabold">called?</span>
            </h1>
            <p className="mt-2.5 text-[16px] leading-[24px] text-[var(--kept-ink-muted)]">
              Pick from {prepaidEnabled ? "eight card kinds" : "seven card kinds"} and name your
              shop. First 100 visits free. No card needed.
            </p>

            <fieldset className="mt-6">
              <legend className="kept-field-label">Card kind</legend>
              <div className="flex flex-wrap gap-2">
                {availableKinds.map((id) => {
                  const option = SIGNUP_KIND_UI[id];
                  const mat = CARD_MATERIALS[id];
                  const selected = kind === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setKind(id);
                        setClientError("");
                      }}
                      aria-pressed={selected}
                      className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border px-4 text-[14px] font-semibold transition-colors ${
                        selected
                          ? "border-[var(--kept-ink)] bg-[var(--kept-ink)] text-white"
                          : "border-[var(--kept-border-strong)] bg-[var(--kept-bg)] text-[var(--kept-ink)] hover:bg-[var(--kept-surface)]"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: mat.accent }}
                      />
                      <span>{option.label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[13px] text-[var(--kept-ink-muted)]">{ui.note}</p>
            </fieldset>

            <div className="mt-5">
              <label htmlFor="signup-shopName" className="kept-field-label">
                Shop name
              </label>
              <input
                id="signup-shopName"
                name="shopName"
                required
                minLength={2}
                maxLength={60}
                autoComplete="organization"
                value={shopName}
                onChange={(e) => {
                  setShopName(e.target.value);
                  setClientError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    nextStep();
                  }
                }}
                aria-invalid={displayError ? true : undefined}
                placeholder="e.g. Alder & Oat"
                className={`kept-input ${displayError && step === 1 ? "kept-input-error" : ""}`}
              />
              <p className="mt-1.5 text-[13px] text-[var(--kept-ink-muted)]">
                Shown at the top of your wallet card and A4 counter poster.
              </p>
            </div>

            <div className="mt-7 flex items-center gap-3">
              <button
                type="button"
                onClick={nextStep}
                className="kept-btn kept-btn-primary kept-btn-lg min-w-[190px]"
              >
                Continue →
              </button>
            </div>
          </div>

          {/* Step 2: Reward setup */}
          <div className={step === 2 ? "block" : "hidden"}>
            <h2 className="m-0 text-[34px] leading-[1.1] tracking-[-0.03em] sm:text-[42px] sm:leading-[46px]">
              <span className="font-light">What do regulars earn</span>
              <br />
              <span className="font-extrabold">on a full card?</span>
            </h2>
            <p className="mt-2.5 text-[16px] leading-[24px] text-[var(--kept-ink-muted)]">
              Your live wallet card updates as you type. You can change this any time later.
            </p>

            <div className="mt-6">
              <label htmlFor="signup-reward" className="kept-field-label">
                {ui.rewardLabel}
              </label>
              <input
                id="signup-reward"
                name="reward"
                required
                minLength={2}
                maxLength={60}
                value={reward}
                onChange={(e) => {
                  setReward(e.target.value);
                  setClientError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    nextStep();
                  }
                }}
                placeholder={ui.placeholder}
                className={`kept-input ${displayError && step === 2 ? "kept-input-error" : ""}`}
              />
            </div>

            <div className="mt-4">
              <div className="mb-2 text-[13px] font-semibold text-[var(--kept-ink-muted)]">
                Popular UK shop rewards
              </div>
              <div className="flex flex-wrap gap-2">
                {rewardSuggestions[kind].map((chip) => {
                  const active = reward === chip;
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        setReward(chip);
                        setClientError("");
                      }}
                      className={`min-h-[44px] cursor-pointer rounded-full border px-4 text-[14px] font-semibold transition-colors ${
                        active
                          ? "border-[var(--kept-ink)] bg-[var(--kept-ink)] text-white"
                          : "border-[var(--kept-border-strong)] bg-[var(--kept-bg)] text-[var(--kept-ink)] hover:bg-[var(--kept-surface)]"
                      }`}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-7 flex items-center gap-3">
              <button type="button" onClick={prevStep} className="kept-btn kept-btn-secondary kept-btn-lg">
                ← Back
              </button>
              <button
                type="button"
                onClick={nextStep}
                className="kept-btn kept-btn-primary kept-btn-lg min-w-[190px]"
              >
                Continue →
              </button>
            </div>
          </div>

          {/* Step 3: Owner details */}
          <div className={step === 3 ? "block" : "hidden"}>
            <h2 className="m-0 text-[34px] leading-[1.1] tracking-[-0.03em] sm:text-[42px] sm:leading-[46px]">
              <span className="font-light">Who is looking after</span>{" "}
              <span className="font-extrabold">this shop?</span>
            </h2>
            <p className="mt-2.5 text-[16px] leading-[24px] text-[var(--kept-ink-muted)]">
              You can invite staff with their own login once your shop is ready.
            </p>

            <div className="mt-6 space-y-4">
              <div>
                <label htmlFor="signup-ownerName" className="kept-field-label">
                  Your name
                </label>
                <input
                  id="signup-ownerName"
                  name="ownerName"
                  required
                  minLength={2}
                  maxLength={60}
                  autoComplete="name"
                  value={ownerName}
                  onChange={(e) => {
                    setOwnerName(e.target.value);
                    setClientError("");
                  }}
                  placeholder="Maya Patel"
                  className="kept-input"
                />
              </div>
              <div>
                <label htmlFor="signup-email" className="kept-field-label">
                  Work email
                </label>
                <input
                  id="signup-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setClientError("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      nextStep();
                    }
                  }}
                  placeholder="maya@alderandoat.co.uk"
                  className={`kept-input ${displayError && step === 3 ? "kept-input-error" : ""}`}
                />
              </div>
            </div>

            <div className="mt-7 flex items-center gap-3">
              <button type="button" onClick={prevStep} className="kept-btn kept-btn-secondary kept-btn-lg">
                ← Back
              </button>
              <button
                type="button"
                onClick={nextStep}
                className="kept-btn kept-btn-primary kept-btn-lg min-w-[190px]"
              >
                Continue →
              </button>
            </div>
          </div>

          {/* Step 4: Password + Create */}
          <div className={step === 4 ? "block" : "hidden"}>
            <h2 className="m-0 text-[34px] leading-[1.1] tracking-[-0.03em] sm:text-[42px] sm:leading-[46px]">
              <span className="font-light">Choose a password</span>{" "}
              <span className="font-extrabold">and open your shop.</span>
            </h2>
            <p className="mt-2.5 text-[16px] leading-[24px] text-[var(--kept-ink-muted)]">
              First 100 visits free. No card needed. Your guided setup checklist opens next.
            </p>

            <div className="mt-6">
              <label htmlFor="signup-password" className="kept-field-label">
                Password
              </label>
              <input
                id="signup-password"
                name="password"
                type="password"
                required
                minLength={8}
                maxLength={200}
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setClientError("");
                }}
                placeholder="At least 8 characters"
                className={`kept-input ${displayError && step === 4 ? "kept-input-error" : ""}`}
              />
              <p className="mt-1.5 text-[13px] text-[var(--kept-ink-muted)]">
                Use at least 8 characters.
              </p>
            </div>

            {pending ? (
              <div className="mt-5 space-y-2 rounded-[16px] border border-[var(--kept-border)] bg-[var(--kept-surface)] p-4 text-[14px]">
                <div className="font-bold text-[var(--kept-ink)]">
                  Setting up {shopName.trim() || "your shop"}…
                </div>
                <div className="text-[var(--kept-success)]">✓ Apple &amp; Google Wallet pass template</div>
                <div className="text-[var(--kept-ink)]">Generating A4 counter poster &amp; join page…</div>
              </div>
            ) : null}

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={prevStep}
                disabled={pending}
                className="kept-btn kept-btn-secondary kept-btn-lg"
              >
                ← Back
              </button>
              <button
                type="submit"
                disabled={pending}
                aria-busy={pending}
                className="kept-btn kept-btn-primary kept-btn-lg min-w-[210px]"
              >
                {pending ? "Creating shop…" : "Create my shop"}
              </button>
            </div>
          </div>
        </form>

        <p className="mt-6 border-t border-[var(--kept-border)] pt-4 text-[13.5px] text-[var(--kept-ink-muted)]">
          One card format per shop. Rather have us build it?{" "}
          <Link href="/design" className="font-semibold text-[var(--kept-ink)] underline underline-offset-4">
            We&apos;ll design your card for free.
          </Link>
        </p>
      </section>

      {/* Right: Live wallet card preview */}
      <aside className="lg:sticky lg:top-24">
        <div className="mx-auto max-w-[360px]">
          <WalletCardPreview
            shopName={shopName.trim() || "Alder & Oat"}
            location="Your shop preview"
            initials={shopInitials(shopName.trim() || "Alder Oat")}
            background={material.surface}
            foreground={material.foreground}
            accent={material.accent}
            accentForeground={material.accentText}
            muted={material.muted}
            isLight={material.isLight}
            kind={preview.kind}
            metricValue={preview.metricValue}
            stampsEarned={preview.stampsEarned}
            stampsTotal={preview.stampsTotal}
            pointsEarned={preview.pointsEarned}
            pointsGoal={preview.pointsGoal}
            visitsLeft={preview.visitsLeft}
            validNote={preview.validNote}
            levels={preview.levels}
            activeLevelIndex={preview.activeLevelIndex}
            couponHeadline={preview.couponHeadline}
            couponNote={preview.couponNote}
            rewardLabel={preview.rewardLabel}
            rewardText={preview.rewardText}
            memberName="Hannah P."
            memberCode="K4M8TA"
          />
          <p className="mt-3 text-center text-[13px] text-[var(--kept-ink-muted)]">
            <strong className="text-[var(--kept-ink)]">Live preview</strong> — example shop data.
            <br />
            Works in Apple Wallet and Google Wallet.
          </p>
        </div>
      </aside>
    </div>
  );
}
