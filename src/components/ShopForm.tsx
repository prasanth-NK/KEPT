"use client";

import { useActionState, useState } from "react";
import { addLocationAction, removeLocationAction, saveShopAction, testWebhookAction } from "@/app/counter/actions";
import type { CardKind } from "@/lib/cards/kind";
import { emptyFormState } from "@/lib/forms";
import { TIMEZONES } from "@/lib/messages/quiet";
import type { HappyHourSchedule } from "@/lib/shops";
import type { WebhookDeliveryRow } from "@/lib/webhooks";

const WEEKDAYS = [
  { day: 0, label: "Sun" },
  { day: 1, label: "Mon" },
  { day: 2, label: "Tue" },
  { day: 3, label: "Wed" },
  { day: 4, label: "Thu" },
  { day: 5, label: "Fri" },
  { day: 6, label: "Sat" },
];

function hourLabel(hour: number) {
  if (hour === 0 || hour === 24) return hour === 24 ? "12:00 AM (next day)" : "12:00 AM";
  if (hour === 12) return "12:00 PM";
  return hour < 12 ? `${hour}:00 AM` : `${hour - 12}:00 PM`;
}

type ShopInput = {
  cardType: CardKind;
  couponDetails: string;
  couponValidityDays: number;
  pointsPerVisit: number;
  rewardPoints: number;
  spinPrizes: string;
  levels: string;
  bonusPercent: number;
  membershipVisits: number;
  membershipPeriod: "month" | "week";
  membershipPrice: string;
  packVisits: number;
  packPrice: string;
  packValidDays: number;
  name: string;
  reward: string;
  stampsNeeded: number;
  colors: { background: string; foreground: string; accent: string };
  welcomeStamp: boolean;
  quietStart: number;
  quietEnd: number;
  messagesPerWeek: number;
  timezone: string;
  halfwayGift: boolean;
  birthdayBonus: boolean;
  winback: boolean;
  secondVisitBooster: boolean;
  avgVisitSpend: string;
  doubleStamps: boolean;
  happyHour: HappyHourSchedule | null;
  webhookUrl: string;
  webhookSecret: string;
  googleReviewUrl: string;
  reviewAfterVisits: number;
  referralStamps: number;
};

type LocationInput = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radius: number;
};

const COLOR_FIELDS = [
  { key: "background", label: "Background" },
  { key: "foreground", label: "Text" },
  { key: "accent", label: "Accent" },
] as const;

export default function ShopForm({
  shop,
  locations,
  deliveries = [],
}: {
  shop: ShopInput;
  locations: LocationInput[];
  deliveries?: WebhookDeliveryRow[];
}) {
  const [save, saveAction, saving] = useActionState(saveShopAction, emptyFormState);
  const [add, addAction, adding] = useActionState(addLocationAction, emptyFormState);
  const [testHook, testHookAction, testingHook] = useActionState(testWebhookAction, emptyFormState);
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoError, setGeoError] = useState("");
  const kind = shop.cardType;
  const coupon = kind === "coupon";
  const points = kind === "points";
  const spin = kind === "spin";
  const levels = kind === "levels";
  const prepaid = kind === "prepaid";
  const membership = kind === "membership";
  const pack = kind === "pack";
  const stampsKind = kind === "stamps" || spin;
  const kindLabel =
    kind === "stamps"
      ? "Stamp card"
      : spin
        ? "Spin to win card"
        : points
          ? "Points card"
          : levels
            ? "Levels card"
            : prepaid
              ? "Prepaid card"
              : membership
                ? "Membership card"
                : pack
                  ? "Visit pack card"
                  : "Coupon card";
  const rewardLabel = coupon
    ? "Offer"
    : membership
      ? "Plan name"
      : pack
        ? "Pack name"
        : prepaid
          ? "Top-up bonus"
          : levels
            ? "Top perk"
            : "Reward";
  const toggles = coupon
    ? []
    : kind === "stamps"
      ? [
          { name: "halfwayGift", label: "Halfway gift: one free stamp when the card turns the corner", checked: shop.halfwayGift },
          { name: "birthdayBonus", label: "Birthday: one gift stamp on the day", checked: shop.birthdayBonus },
          { name: "winback", label: "Win-back: a message when a regular stops coming", checked: shop.winback },
        ]
      : [
          { name: "winback", label: "Win-back: a message when a regular stops coming", checked: shop.winback },
        ];

  function useMyLocation() {
    if (!navigator.geolocation) {
      setGeoError("This browser cannot read a location. Type it instead.");
      return;
    }
    setGeoBusy(true);
    setGeoError("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude.toFixed(5));
        setLongitude(position.coords.longitude.toFixed(5));
        setGeoBusy(false);
      },
      () => {
        setGeoError("Could not read the location. Type it instead.");
        setGeoBusy(false);
      },
      { timeout: 8000 },
    );
  }

  return (
    <div className="mt-6 space-y-5">
      <form action={saveAction} className="rounded-[24px] border border-shopink/12 bg-surface p-5 shadow-[0_14px_34px_-26px_rgba(20,20,16,0.18)]">
        <div className="flex items-center justify-between gap-3">
          <div className="text-[10.5px] uppercase tracking-[0.2em] text-muted">{kindLabel}</div>
          <span className="rounded-full border border-line px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] text-muted">
            {coupon ? "One use" : points ? "Points" : spin ? "Prizes" : levels ? "Levels" : prepaid ? "Balance" : membership ? "Plan" : pack ? "Pack" : "Stamps"}
          </span>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Shop name</span>
            <input
              name="name"
              defaultValue={shop.name}
              required
              maxLength={60}
              className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
            />
          </label>

          <label className="block">
            <span className="text-[11px] uppercase tracking-[0.16em] text-muted">{rewardLabel}</span>
            <input
              name="reward"
              defaultValue={shop.reward}
              required
              maxLength={60}
              className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
            />
          </label>

          {coupon ? (
            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Valid for, days</span>
              <input
                name="couponValidityDays"
                type="number"
                min={1}
                max={365}
                defaultValue={shop.couponValidityDays}
                required
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
              />
            </label>
          ) : points ? (
            <>
              <label className="block">
                <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Points for each visit</span>
                <input
                  name="pointsPerVisit"
                  type="number"
                  min={1}
                  max={500}
                  defaultValue={shop.pointsPerVisit}
                  required
                  className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
                />
              </label>
              <label className="block">
                <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Points for a reward</span>
                <input
                  name="rewardPoints"
                  type="number"
                  min={2}
                  max={10000}
                  defaultValue={shop.rewardPoints}
                  required
                  className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
                />
              </label>
            </>
          ) : stampsKind ? (
            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Stamps for a reward</span>
              <input
                name="stampsNeeded"
                type="number"
                min={2}
                max={20}
                defaultValue={shop.stampsNeeded}
                required
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
              />
            </label>
          ) : null}

          {coupon ? (
            <label className="block sm:col-span-2">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Coupon details</span>
              <textarea
                name="couponDetails"
                defaultValue={shop.couponDetails}
                required
                maxLength={200}
                rows={2}
                className="mt-1.5 w-full resize-none rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14.5px] leading-relaxed outline-none focus:border-lime/60"
              />
            </label>
          ) : null}
        </div>

        {spin ? (
          <label className="mt-4 block">
            <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Prizes, one per line</span>
            <textarea
              name="spinPrizes"
              defaultValue={shop.spinPrizes}
              rows={4}
              placeholder={"A free margarita | 17\nFree nachos | 33\nA pint on us | 50"}
              className="mt-1.5 w-full resize-y rounded-xl border border-line bg-ink px-3.5 py-2.5 font-mono text-[13.5px] leading-relaxed outline-none focus:border-lime/60"
            />
            <span className="mt-1 block text-[10.5px] text-muted">
              Write ‘Prize | weight’. The weights do not need to add up to 100.
            </span>
          </label>
        ) : null}

        {levels ? (
          <label className="mt-4 block">
            <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Levels, one per line</span>
            <textarea
              name="levels"
              defaultValue={shop.levels}
              rows={4}
              placeholder={"Regular | 0 | Thanks for coming back\nSilver | 5 | A free trim\nGold | 12 | 15% off"}
              className="mt-1.5 w-full resize-y rounded-xl border border-line bg-ink px-3.5 py-2.5 font-mono text-[13.5px] leading-relaxed outline-none focus:border-lime/60"
            />
            <span className="mt-1 block text-[10.5px] text-muted">
              Write ‘Name | visits | perk’. The first level starts at 0 visits.
            </span>
          </label>
        ) : null}

        {prepaid ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Bonus on every top-up, percent</span>
              <input
                name="bonusPercent"
                type="number"
                min={0}
                max={50}
                defaultValue={shop.bonusPercent}
                required
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
              />
            </label>
            <p className="self-end rounded-xl border border-line bg-ink/50 px-3.5 py-2.5 text-[14px] leading-relaxed text-muted">
              Staff top up and charge the card from the counter. The balance can never go below zero.
            </p>
          </div>
        ) : null}

        {membership ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Visits each period</span>
              <input
                name="membershipVisits"
                type="number"
                min={1}
                max={30}
                defaultValue={shop.membershipVisits}
                required
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
              />
            </label>
            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Period</span>
              <select
                name="membershipPeriod"
                defaultValue={shop.membershipPeriod}
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3 py-2.5 text-[14.5px] text-paper outline-none focus:border-lime/60"
              >
                <option value="month">Month</option>
                <option value="week">Week</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Price in pounds (£)</span>
              <input
                name="membershipPrice"
                inputMode="decimal"
                defaultValue={shop.membershipPrice}
                required
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 font-mono text-[14px] outline-none focus:border-lime/60"
              />
            </label>
          </div>
        ) : null}

        {pack ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Visits in a pack</span>
              <input
                name="packVisits"
                type="number"
                min={2}
                max={50}
                defaultValue={shop.packVisits}
                required
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
              />
            </label>
            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Price in pounds (£)</span>
              <input
                name="packPrice"
                inputMode="decimal"
                defaultValue={shop.packPrice}
                required
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 font-mono text-[14px] outline-none focus:border-lime/60"
              />
            </label>
            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Valid for, days</span>
              <input
                name="packValidDays"
                type="number"
                min={1}
                max={365}
                defaultValue={shop.packValidDays}
                required
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
              />
            </label>
          </div>
        ) : null}

        {coupon ? (
          <p className="mt-3 rounded-xl border border-line bg-ink/50 px-3.5 py-2.5 text-[14px] leading-relaxed text-muted">
            New validity days apply to new coupons. Cards already in Wallet keep their own end date.
          </p>
        ) : points ? (
          <p className="mt-3 rounded-xl border border-line bg-ink/50 px-3.5 py-2.5 text-[14px] leading-relaxed text-muted">
            A points card starts at 0. One visit adds the points above. A reward takes its points and keeps the rest.
          </p>
        ) : kind === "stamps" ? (
          <label className="mt-3 flex items-center gap-2.5 rounded-xl border border-line bg-ink px-3.5 py-2.5">
            <input
              type="checkbox"
              name="welcomeStamp"
              defaultChecked={shop.welcomeStamp}
              className="h-4 w-4 accent-lime"
            />
            <span className="text-[14px] text-paper/90">Give a welcome stamp on join</span>
          </label>
        ) : (
          <p className="mt-3 rounded-xl border border-line bg-ink/50 px-3.5 py-2.5 text-[14px] leading-relaxed text-muted">
            {spin
              ? "A full stamp card spins the wheel once. Staff hand over the prize, then the card starts again."
              : levels
                ? "Every visit counts. Members keep their level and never move down."
                : membership
                  ? "A new card starts inactive. Start or renew it at the counter; unused visits carry over once."
                  : pack
                    ? "Sell a pack at the counter. Each visit uses one, until the pack’s end date."
                    : "Staff top up the balance at the counter. Every top-up adds the bonus."}
          </p>
        )}

        <div className="mt-4 rounded-xl border border-line bg-ink/50 p-3.5">
          <div className="text-[10.5px] uppercase tracking-[0.2em] text-muted">Messages</div>
          <p className="mt-1 text-[14px] leading-relaxed text-muted">
            Quiet hours use the shop timezone. A message inside the window waits for it to end.
          </p>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Quiet from</span>
              <select
                name="quietStart"
                defaultValue={shop.quietStart}
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3 py-2.5 text-[14.5px] text-paper outline-none focus:border-lime/60"
              >
                {Array.from({ length: 24 }, (_, hour) => (
                  <option key={hour} value={hour}>
                    {String(hour).padStart(2, "0")}:00
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Quiet until</span>
              <select
                name="quietEnd"
                defaultValue={shop.quietEnd}
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3 py-2.5 text-[14.5px] text-paper outline-none focus:border-lime/60"
              >
                {Array.from({ length: 24 }, (_, hour) => (
                  <option key={hour} value={hour}>
                    {String(hour).padStart(2, "0")}:00
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Messages per week, one card</span>
              <input
                name="messagesPerWeek"
                type="number"
                min={0}
                max={7}
                defaultValue={shop.messagesPerWeek}
                required
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
              />
            </label>

            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Shop timezone</span>
              <select
                name="timezone"
                defaultValue={shop.timezone}
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3 py-2.5 text-[14.5px] text-paper outline-none focus:border-lime/60"
              >
                {TIMEZONES.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {coupon ? (
            <p className="mt-3 rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] leading-relaxed text-muted">
              Automatic birthday, halfway and win-back gifts are off for a coupon card. Campaigns still send.
            </p>
          ) : (
            <div className="mt-3 grid gap-2">
              {kind !== "stamps" ? (
                <p className="rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] leading-relaxed text-muted">
                  Automatic birthday and halfway gifts are off for this kind. Win-back and second-visit nudges still work.
                </p>
              ) : null}
              <input type="hidden" name="secondVisitBoosterPresent" value="1" />
              <input type="hidden" name="doubleStampsPresent" value="1" />
              {toggles.map((toggle) => (
                <label
                  key={toggle.name}
                  className="flex items-center gap-2.5 rounded-xl border border-line bg-ink px-3.5 py-2.5"
                >
                  <input
                    type="checkbox"
                    name={toggle.name}
                    defaultChecked={toggle.checked}
                    className="h-4 w-4 accent-lime"
                  />
                  <span className="text-[14px] text-paper/90">{toggle.label}</span>
                </label>
              ))}
              <label className="flex items-center gap-2.5 rounded-xl border border-line bg-ink px-3.5 py-2.5">
                <input
                  type="checkbox"
                  name="secondVisitBooster"
                  defaultChecked={shop.secondVisitBooster}
                  className="h-4 w-4 accent-lime"
                />
                <span className="text-[14px] text-paper/90">
                  Second-visit booster: nudge new joiners 2–10 days after join if they haven&apos;t returned yet
                </span>
              </label>
              {stampsKind || points ? (
                <>
                  <label className="flex items-center gap-2.5 rounded-xl border border-line bg-ink px-3.5 py-2.5">
                    <input
                      type="checkbox"
                      name="doubleStamps"
                      defaultChecked={shop.doubleStamps}
                      className="h-4 w-4 accent-lime"
                    />
                    <span className="text-[14px] text-paper/90">
                      Double Happy Hour (2x): award double stamps or points on every check-in
                    </span>
                  </label>

                  <div className="rounded-xl border border-line bg-ink/70 p-3.5">
                    <input type="hidden" name="happyHourPresent" value="1" />
                    <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted">
                      Scheduled Happy Hour (Shop timezone)
                    </div>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                      Pick days and hours to turn 2x on automatically. Leave all days unchecked to disable.
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {WEEKDAYS.map((d) => (
                        <label
                          key={d.day}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-[12.5px] font-medium text-paper transition hover:border-shopink/30"
                        >
                          <input
                            type="checkbox"
                            name="happyHourDays"
                            value={String(d.day)}
                            defaultChecked={shop.happyHour?.days.includes(d.day) ?? false}
                            className="h-3.5 w-3.5 accent-lime"
                          />
                          <span>{d.label}</span>
                        </label>
                      ))}
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <label className="block">
                        <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Starts</span>
                        <select
                          name="happyHourStart"
                          defaultValue={shop.happyHour?.startHour ?? 14}
                          className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[13.5px] text-paper outline-none focus:border-lime/60"
                        >
                          {Array.from({ length: 24 }, (_, hour) => (
                            <option key={hour} value={hour}>
                              {hourLabel(hour)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Ends</span>
                        <select
                          name="happyHourEnd"
                          defaultValue={shop.happyHour?.endHour ?? 17}
                          className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[13.5px] text-paper outline-none focus:border-lime/60"
                        >
                          {Array.from({ length: 24 }, (_, idx) => {
                            const hour = idx + 1;
                            return (
                              <option key={hour} value={hour}>
                                {hourLabel(hour)}
                              </option>
                            );
                          })}
                        </select>
                      </label>
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          )}
        </div>

        <div className="mt-4 rounded-xl border border-line bg-ink/50 p-3.5">
          <div className="text-[10.5px] uppercase tracking-[0.2em] text-muted">Growth</div>
          <p className="mt-1 text-[14px] leading-relaxed text-muted">
            {(kind === "stamps" || spin)
              ? "A private rating first. Every rating then sees the same Google link. A referral pays both cards after the friend's first stamp."
              : "A private rating first. Every rating then sees the same Google link. Referrals are off for this card kind."}
          </p>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Google review link</span>
              <input
                name="googleReviewUrl"
                type="url"
                defaultValue={shop.googleReviewUrl}
                maxLength={300}
                placeholder="https://g.page/r/your-shop/review"
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
              />
            </label>

            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">
                {coupon ? "Ask after uses" : "Ask after visits"}
              </span>
              <input
                name="reviewAfterVisits"
                type="number"
                min={coupon ? 1 : 2}
                max={50}
                defaultValue={shop.reviewAfterVisits}
                required
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
              />
            </label>

            {(kind === "stamps" || spin) ? (
              <>
                <label className="block">
                  <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Referral stamps each</span>
                  <input
                    name="referralStamps"
                    type="number"
                    min={0}
                    max={3}
                    defaultValue={shop.referralStamps}
                    required
                    className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
                  />
                </label>
                <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
                  Set referral stamps to 0 to turn the share link off.
                </p>
              </>
            ) : null}
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-line bg-ink/50 p-3.5">
          <div className="text-[10.5px] uppercase tracking-[0.2em] text-muted">Revenue &amp; Integrations</div>
          <p className="mt-1 text-[14px] leading-relaxed text-muted">
            Estimate loyalty revenue on your dashboard and forward real-time check-in events to Zapier or your POS.
          </p>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Avg spend per visit (£)</span>
              <input
                name="avgVisitSpend"
                inputMode="decimal"
                defaultValue={shop.avgVisitSpend}
                placeholder="6.50"
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 font-mono text-[14px] outline-none focus:border-lime/60"
              />
            </label>

            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Webhook signing secret</span>
              <input
                name="webhookSecret"
                type="password"
                autoComplete="off"
                defaultValue={shop.webhookSecret}
                maxLength={200}
                placeholder="Optional HMAC secret"
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 font-mono text-[14px] outline-none focus:border-lime/60"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Outbound webhook URL</span>
              <input
                name="webhookUrl"
                type="url"
                defaultValue={shop.webhookUrl}
                maxLength={300}
                placeholder="https://hooks.zapier.com/hooks/catch/..."
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
              />
            </label>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {COLOR_FIELDS.map((field) => (
            <label key={field.key} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-ink px-3 py-2">
              <span className="text-[13.5px] text-muted">{field.label}</span>
              <span className="flex items-center gap-2">
                <span className="font-mono text-[10.5px] uppercase text-muted">{shop.colors[field.key]}</span>
                <input
                  type="color"
                  name={field.key}
                  defaultValue={shop.colors[field.key]}
                  className="h-8 w-10 cursor-pointer rounded-md border border-line bg-transparent p-0.5"
                />
              </span>
            </label>
          ))}
        </div>

        {save.error ? <p role="alert" className="mt-3 text-[14px] text-danger">{save.error}</p> : null}
        {save.ok ? <p className="mt-3 text-[14px] text-success">{save.ok}</p> : null}

        <button
          type="submit"
          disabled={saving}
          className="press mt-4 rounded-full bg-lime px-5 py-3 text-[14.5px] font-medium text-shopink transition hover:brightness-105 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save shop"}
        </button>
      </form>

      <section className="rounded-[24px] border border-shopink/12 bg-surface p-5 shadow-[0_14px_34px_-26px_rgba(20,20,16,0.18)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[10.5px] uppercase tracking-[0.2em] text-muted">Webhook testing &amp; delivery log</div>
            <p className="mt-1 text-[13.5px] leading-relaxed text-muted">
              Save your HTTPS endpoint above, then send a signed test event and inspect recent deliveries.
            </p>
          </div>
          <form action={testHookAction}>
            <button
              type="submit"
              disabled={testingHook || !shop.webhookUrl}
              className="press inline-flex min-h-10 items-center rounded-full border border-shopink/18 bg-wall px-4 text-[13px] font-medium text-shopink transition hover:border-shopink/40 hover:bg-sheet disabled:cursor-not-allowed disabled:opacity-50"
            >
              {testingHook ? "Sending ping…" : "Send test ping"}
            </button>
          </form>
        </div>

        {testHook.error ? (
          <p role="alert" className="mt-3 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2 text-[13px] text-danger">
            {testHook.error}
          </p>
        ) : null}
        {testHook.ok ? (
          <p className="mt-3 rounded-xl border border-success/30 bg-success/10 px-3.5 py-2 text-[13px] text-success">
            {testHook.ok}
          </p>
        ) : null}

        {deliveries.length === 0 ? (
          <p className="mt-3 text-[13px] text-muted">No webhook deliveries logged yet.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {deliveries.map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-ink/50 px-3.5 py-2.5 text-[12.5px]"
              >
                <div className="min-w-0">
                  <span className="font-mono font-medium text-paper">{d.event}</span>
                  <span className="mx-2 text-muted">·</span>
                  <span className="truncate font-mono text-[11.5px] text-muted">{d.targetUrl}</span>
                  {d.error ? <div className="mt-0.5 text-[11.5px] text-danger">{d.error}</div> : null}
                </div>
                <div className="flex items-center gap-2.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                      d.ok ? "bg-lime/25 text-shopink" : "bg-danger/15 text-danger"
                    }`}
                  >
                    {d.ok ? `HTTP ${d.statusCode ?? 200}` : d.statusCode ? `HTTP ${d.statusCode}` : "Failed"}
                  </span>
                  <span className="font-mono text-[11px] text-muted">
                    {new Date(d.createdMs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-[24px] border border-shopink/12 bg-surface p-5 shadow-[0_14px_34px_-26px_rgba(20,20,16,0.18)]">
        <div className="text-[10.5px] uppercase tracking-[0.2em] text-muted">Locations</div>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
          The pass shows up on the lock screen near these places.
        </p>

        {locations.length === 0 ? (
          <p className="mt-3 text-[14px] text-muted">No location yet.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {locations.map((location) => (
              <li
                key={location.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-line bg-ink/50 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="text-[14px]">{location.name}</div>
                  <div className="truncate font-mono text-[10.5px] text-muted">
                    {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)} · {location.radius} m
                  </div>
                </div>
                <form action={removeLocationAction}>
                  <input type="hidden" name="id" value={location.id} />
                  <button type="submit" className="text-[14px] text-muted transition hover:text-danger">
                    Remove
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}

        <form action={addAction} className="mt-4 border-t border-line pt-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Name</span>
              <input
                name="locationName"
                required
                maxLength={60}
                placeholder="Panaji"
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
              />
            </label>

            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Radius in metres</span>
              <input
                name="radius"
                type="number"
                min={50}
                max={5000}
                defaultValue={250}
                required
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-[14px] outline-none focus:border-lime/60"
              />
            </label>

            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Latitude</span>
              <input
                name="latitude"
                value={latitude}
                onChange={(event) => setLatitude(event.target.value)}
                required
                inputMode="decimal"
                placeholder="15.49890"
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 font-mono text-[14px] outline-none focus:border-lime/60"
              />
            </label>

            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted">Longitude</span>
              <input
                name="longitude"
                value={longitude}
                onChange={(event) => setLongitude(event.target.value)}
                required
                inputMode="decimal"
                placeholder="73.82780"
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 font-mono text-[14px] outline-none focus:border-lime/60"
              />
            </label>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={useMyLocation}
              disabled={geoBusy}
              className="rounded-lg border border-line px-3 py-2 text-[14px] text-muted transition hover:text-paper disabled:opacity-50"
            >
              {geoBusy ? "Reading…" : "Use my location"}
            </button>
            <button
              type="submit"
              disabled={adding}
              className="rounded-full border border-line bg-surface px-3 py-2 text-[14px] font-medium text-shopink transition hover:bg-surface-sunken disabled:opacity-50"
            >
              {adding ? "Adding…" : "Add location"}
            </button>
            {geoError ? <span className="text-[14px] text-danger">{geoError}</span> : null}
          </div>

          {add.error ? <p role="alert" className="mt-2 text-[14px] text-danger">{add.error}</p> : null}
          {add.ok ? <p className="mt-2 text-[14px] text-success">{add.ok}</p> : null}
        </form>
      </section>
    </div>
  );
}
