"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireStaff, signInStaff, signOutStaff } from "@/lib/auth";
import { centsFromText } from "@/lib/cards/wallet";
import {
  applyShopChange,
  openWalletCard,
  redeemReward,
  runWalletAction,
  stampByCode,
  stampByScan,
  undoStamp,
  type WalletIntent,
} from "@/lib/counter";
import { emptyFormState, type CounterState, type FormState, type LoginState } from "@/lib/forms";
import { isAudience, recipientCount } from "@/lib/messages/audience";
import { createCampaign, dueCampaignIds } from "@/lib/messages/campaigns";
import { formatInZone, nextAllowedTime, shopDate, TIMEZONES, zonedTimeToUtc } from "@/lib/messages/quiet";
import { runAutomations } from "@/lib/messages/automation";
import { wakeMessageWorker } from "@/lib/messages/runner";
import { baseUrlFrom } from "@/lib/request";
import { ensureSeed } from "@/lib/seed";
import {
  deleteLocation,
  insertLocation,
  listLocations,
  setShopDoubleStamps,
  updateShop,
  type HappyHourSchedule,
} from "@/lib/shops";
import { sendTestWebhook, validateWebhookUrlForSave } from "@/lib/webhooks";

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function number(formData: FormData, key: string): number {
  return Number(formData.get(key) ?? "");
}

const HEX = /^#[0-9a-f]{6}$/i;

function spinPrizesFromAction(raw: string, reward: string) {
  const rows = raw
    .split("\n")
    .map((line) => line.split("|").map((part) => part.trim()))
    .filter((parts) => parts[0]);
  if (rows.length === 0) {
    return [
      { label: reward, weight: 50 },
      { label: "10% off", weight: 30 },
      { label: "A small gift", weight: 20 },
    ];
  }
  return rows.map(([label, weight]) => ({ label, weight: Number(weight) }));
}

function levelsFromAction(raw: string, reward: string) {
  const rows = raw
    .split("\n")
    .map((line) => line.split("|").map((part) => part.trim()))
    .filter((parts) => parts[0]);
  if (rows.length === 0) {
    return [
      { name: "Regular", visits: 0, perk: "Thanks for coming back" },
      { name: "Silver", visits: 5, perk: "A free perk with every visit" },
      { name: "Gold", visits: 12, perk: reward },
    ];
  }
  return rows.map(([name, visits, perk]) => ({ name, visits: Number(visits), perk }));
}

export async function loginAction(_previous: LoginState, formData: FormData): Promise<LoginState> {
  await ensureSeed();
  const result = await signInStaff(text(formData, "email"), String(formData.get("password") ?? ""));
  if (!result.ok) return { error: result.error };
  redirect("/counter");
}

export async function signOutAction(): Promise<void> {
  await signOutStaff();
  redirect("/staff/login");
}

export async function counterAction(_previous: CounterState, formData: FormData): Promise<CounterState> {
  const session = await requireStaff();
  const baseUrl = baseUrlFrom(await headers());
  const intent = text(formData, "intent");
  const locationId = text(formData, "locationId") || null;

  let state: CounterState;
  if (intent === "scan") {
    state = await stampByScan({ session, scan: text(formData, "scan"), baseUrl, locationId });
  } else if (intent === "undo") {
    state = await undoStamp({ session, stampId: text(formData, "stampId"), baseUrl });
  } else if (intent === "redeem") {
    state = await redeemReward({ session, serial: text(formData, "serial"), baseUrl });
  } else if (["topup", "charge", "renew", "sellpack", "usevisit"].includes(intent)) {
    state = await runWalletAction({
      session,
      serial: text(formData, "serial"),
      intent: intent as WalletIntent,
      amountText: text(formData, "amount"),
      baseUrl,
    });
  } else if (intent === "open") {
    state = await openWalletCard({
      session,
      memberCode: text(formData, "memberCode"),
      code: text(formData, "code"),
      baseUrl,
    });
  } else {
    state = await stampByCode({
      session,
      memberCode: text(formData, "memberCode"),
      code: text(formData, "code"),
      baseUrl,
      locationId,
    });
  }

  revalidatePath("/counter");
  return state;
}

function canManageShop(role: string): boolean {
  return role === "owner" || role === "manager";
}

export async function saveShopAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireStaff();
  if (!canManageShop(session.staff.role)) {
    return { ...emptyFormState, error: "Only the owner or a manager can change shop settings." };
  }

  const kind = session.shop.card_type;
  const coupon = kind === "coupon";
  const points = kind === "points";
  const spin = kind === "spin";
  const levels = kind === "levels";
  const prepaid = kind === "prepaid";
  const membership = kind === "membership";
  const pack = kind === "pack";
  const stampsKind = kind === "stamps" || spin;
  const name = text(formData, "name");
  const reward = text(formData, "reward");
  const stampsNeeded = stampsKind ? number(formData, "stampsNeeded") : 1;
  const pointsPerVisit = points ? number(formData, "pointsPerVisit") : 0;
  const rewardPoints = points ? number(formData, "rewardPoints") : 0;
  const welcomeStamp = kind === "stamps" && formData.get("welcomeStamp") === "on";
  const quietStart = number(formData, "quietStart");
  const quietEnd = number(formData, "quietEnd");
  const messagesPerWeek = number(formData, "messagesPerWeek");
  const timezone = text(formData, "timezone");
  const halfwayGift = kind === "stamps" && formData.get("halfwayGift") === "on";
  const birthdayBonus = kind === "stamps" && formData.get("birthdayBonus") === "on";
  const winback = !coupon && formData.get("winback") === "on";
  const secondVisitBooster = formData.has("secondVisitBoosterPresent")
    ? !coupon && formData.get("secondVisitBooster") === "on"
    : undefined;
  const avgSpendRaw = text(formData, "avgVisitSpend");
  const avgVisitCents = avgSpendRaw
    ? centsFromText(avgSpendRaw)
    : formData.has("avgVisitSpend")
      ? 0
      : undefined;
  const doubleStamps = formData.has("doubleStampsPresent")
    ? formData.get("doubleStamps") === "on"
    : undefined;
  const webhookUrl = formData.has("webhookUrl") ? text(formData, "webhookUrl") : undefined;
  const webhookSecret = formData.has("webhookSecret") ? text(formData, "webhookSecret") : undefined;

  let happyHour: HappyHourSchedule | null | undefined = undefined;
  if (formData.has("happyHourPresent")) {
    const days = formData
      .getAll("happyHourDays")
      .map((val) => Number(val))
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
    const startHour = number(formData, "happyHourStart");
    const endHour = number(formData, "happyHourEnd");
    if (days.length > 0 && (stampsKind || points)) {
      if (
        !Number.isInteger(startHour) ||
        startHour < 0 ||
        startHour > 23 ||
        !Number.isInteger(endHour) ||
        endHour < 1 ||
        endHour > 24 ||
        startHour === endHour
      ) {
        return { ...emptyFormState, error: "Happy Hour start and end hours must differ (0–24)." };
      }
      happyHour = { days, startHour, endHour };
    } else {
      happyHour = null;
    }
  }
  const googleReviewUrl = text(formData, "googleReviewUrl");
  const reviewAfterVisits = number(formData, "reviewAfterVisits");
  const referralStamps = kind === "stamps" || spin ? number(formData, "referralStamps") : 0;
  const couponDetails = text(formData, "couponDetails").replace(/\s+/g, " ");
  const couponValidityDays = number(formData, "couponValidityDays");
  const bonusPercent = prepaid ? number(formData, "bonusPercent") : 0;
  const membershipVisits = membership ? number(formData, "membershipVisits") : 2;
  const membershipPeriod = membership && text(formData, "membershipPeriod") === "week" ? "week" : "month";
  const membershipPrice = membership ? centsFromText(text(formData, "membershipPrice")) : 0;
  const packVisits = pack ? number(formData, "packVisits") : 10;
  const packPrice = pack ? centsFromText(text(formData, "packPrice")) : 0;
  const packValidDays = pack ? number(formData, "packValidDays") : 180;
  const colors = {
    background: text(formData, "background").toLowerCase(),
    foreground: text(formData, "foreground").toLowerCase(),
    accent: text(formData, "accent").toLowerCase(),
  };

  if (name.length < 2 || name.length > 60) return { ...emptyFormState, error: "Shop name must be 2 to 60 letters." };
  if (reward.length < 2 || reward.length > 60) {
    return { ...emptyFormState, error: coupon ? "Offer must be 2 to 60 letters." : "Reward must be 2 to 60 letters." };
  }
  if (stampsKind && (!Number.isInteger(stampsNeeded) || stampsNeeded < 2 || stampsNeeded > 20)) {
    return { ...emptyFormState, error: "Stamps must be a whole number from 2 to 20." };
  }
  if (spin) {
    const rows = text(formData, "spinPrizes")
      .split("\n")
      .map((line) => line.split("|").map((part) => part.trim()))
      .filter((parts) => parts[0]);
    const prizes = rows.length
      ? rows.map(([label, weight]) => ({ label, weight: Number(weight) }))
      : [
          { label: reward, weight: 50 },
          { label: "10% off", weight: 30 },
          { label: "A small gift", weight: 20 },
        ];
    if (
      prizes.length < 2 ||
      prizes.length > 6 ||
      prizes.some(
        (prize) =>
          prize.label.length < 2 ||
          prize.label.length > 40 ||
          !Number.isInteger(prize.weight) ||
          prize.weight < 1 ||
          prize.weight > 100,
      )
    ) {
      return { ...emptyFormState, error: "Add 2 to 6 prizes as ‘Prize | weight’. Each weight is 1 to 100." };
    }
  }
  if (levels) {
    const rows = text(formData, "levels")
      .split("\n")
      .map((line) => line.split("|").map((part) => part.trim()))
      .filter((parts) => parts[0]);
    const list = rows.map(([levelName, visits, perk]) => ({
      name: levelName,
      visits: Number(visits),
      perk,
    }));
    const valid =
      list.length >= 2 &&
      list.length <= 5 &&
      list[0]?.visits === 0 &&
      list.every((level) => level.name.length >= 2 && level.name.length <= 24 && level.perk.length >= 2 && level.perk.length <= 60 && Number.isInteger(level.visits) && level.visits >= 0) &&
      list.every((level, index) => index === 0 || level.visits > list[index - 1].visits);
    if (!valid) {
      return { ...emptyFormState, error: "Add 2 to 5 levels as ‘Name | visits | perk’. The first starts at 0 and visits go up." };
    }
  }
  if (prepaid && (!Number.isInteger(bonusPercent) || bonusPercent < 0 || bonusPercent > 50)) {
    return { ...emptyFormState, error: "The top-up bonus must be 0 to 50 percent." };
  }
  if (membership) {
    if (!Number.isInteger(membershipVisits) || membershipVisits < 1 || membershipVisits > 30) {
      return { ...emptyFormState, error: "Visits for each period must be 1 to 30." };
    }
    if (membershipPrice === null) return { ...emptyFormState, error: "Enter the membership price in pounds, like 25 or £25.00." };
  }
  if (pack) {
    if (!Number.isInteger(packVisits) || packVisits < 2 || packVisits > 50) {
      return { ...emptyFormState, error: "The pack must have 2 to 50 visits." };
    }
    if (packPrice === null) return { ...emptyFormState, error: "Enter the pack price in pounds, like 150 or £150.00." };
    if (!Number.isInteger(packValidDays) || packValidDays < 1 || packValidDays > 365) {
      return { ...emptyFormState, error: "The pack must be valid for 1 to 365 days." };
    }
  }
  if (coupon) {
    if (couponDetails.length < 2 || couponDetails.length > 200) {
      return { ...emptyFormState, error: "Coupon details must be 2 to 200 letters." };
    }
    if (!Number.isInteger(couponValidityDays) || couponValidityDays < 1 || couponValidityDays > 365) {
      return { ...emptyFormState, error: "Coupon validity must be a whole number from 1 to 365 days." };
    }
  }
  if (points) {
    if (!Number.isInteger(pointsPerVisit) || pointsPerVisit < 1 || pointsPerVisit > 500) {
      return { ...emptyFormState, error: "Points for each visit must be a whole number from 1 to 500." };
    }
    if (!Number.isInteger(rewardPoints) || rewardPoints < 2 || rewardPoints > 10_000) {
      return { ...emptyFormState, error: "Points for a reward must be a whole number from 2 to 10000." };
    }
    if (rewardPoints < pointsPerVisit) {
      return { ...emptyFormState, error: "A reward must cost at least one visit's points." };
    }
  }
  if (![colors.background, colors.foreground, colors.accent].every((color) => HEX.test(color))) {
    return { ...emptyFormState, error: "Each colour needs a six-digit hex value, like #C9F25A." };
  }
  if (![quietStart, quietEnd].every((hour) => Number.isInteger(hour) && hour >= 0 && hour <= 23)) {
    return { ...emptyFormState, error: "Quiet hours must be whole hours from 0 to 23." };
  }
  if (!Number.isInteger(messagesPerWeek) || messagesPerWeek < 0 || messagesPerWeek > 7) {
    return { ...emptyFormState, error: "Messages per week must be 0 to 7." };
  }
  if (!TIMEZONES.includes(timezone)) {
    return { ...emptyFormState, error: "Pick a timezone from the list." };
  }
  if (googleReviewUrl.length > 300) {
    return { ...emptyFormState, error: "The Google review link is too long." };
  }
  if (googleReviewUrl) {
    try {
      const url = new URL(googleReviewUrl);
      if (url.protocol !== "https:") throw new Error("not https");
    } catch {
      return { ...emptyFormState, error: "The Google review link must start with https://." };
    }
  }
  const minReviewVisits = coupon ? 1 : 2;
  if (!Number.isInteger(reviewAfterVisits) || reviewAfterVisits < minReviewVisits || reviewAfterVisits > 50) {
    return {
      ...emptyFormState,
      error: coupon ? "Ask for a review after 1 to 50 uses." : "Ask for a review after 2 to 50 visits.",
    };
  }
  if (!Number.isInteger(referralStamps) || referralStamps < 0 || referralStamps > 3) {
    return { ...emptyFormState, error: "Referral stamps must be 0 to 3." };
  }
  if (avgVisitCents === null || (avgVisitCents !== undefined && (avgVisitCents < 0 || avgVisitCents > 1_000_000))) {
    return { ...emptyFormState, error: "Average visit spend must be an amount in pounds, like 6.50 or £6.50." };
  }
  // Only a changed URL is checked, so a webhook saved before the current rules
  // does not stop the owner saving other settings. Delivery checks it again.
  const webhookChanged = webhookUrl !== undefined && webhookUrl !== (session.shop.webhook_url ?? "");
  if (webhookUrl && webhookChanged) {
    const checked = await validateWebhookUrlForSave(webhookUrl);
    if (!checked.ok) {
      return { ...emptyFormState, error: checked.reason };
    }
  }
  if (webhookSecret && webhookSecret.length > 200) {
    return { ...emptyFormState, error: "Webhook secret must be under 200 characters." };
  }

  const config = coupon
    ? { details: couponDetails, validityDays: couponValidityDays }
    : points
      ? { pointsPerVisit, rewardPoints }
      : spin
        ? {
            prizes: spinPrizesFromAction(text(formData, "spinPrizes"), reward),
          }
        : levels
          ? { levels: levelsFromAction(text(formData, "levels"), reward) }
          : prepaid
            ? { bonusPercent }
            : membership
              ? {
                  visitsPerPeriod: membershipVisits,
                  period: membershipPeriod,
                  priceCents: membershipPrice ?? 0,
                }
              : pack
                ? { visits: packVisits, priceCents: packPrice ?? 0, validDays: packValidDays }
                : undefined;

  const shop = await updateShop(session.shop.id, {
    name,
    reward,
    stampsNeeded,
    colors,
    welcomeStamp,
    quietStart,
    quietEnd,
    messagesPerWeek,
    timezone,
    halfwayGift,
    birthdayBonus,
    winback,
    secondVisitBooster,
    avgVisitCents: avgVisitCents ?? undefined,
    doubleStamps,
    happyHour,
    webhookUrl,
    webhookSecret,
    googleReviewUrl,
    reviewAfterVisits,
    referralStamps,
    config,
  });
  if (!shop) return { ...emptyFormState, error: "Could not save the shop." };

  const baseUrl = baseUrlFrom(await headers());
  const locations = await listLocations(shop.id);
  let rebuilt = 0;
  try {
    const report = await applyShopChange(shop, locations, baseUrl);
    rebuilt = report.cards;
  } catch {
    // The shop is saved even when a pass rebuild fails.
  }

  revalidatePath("/");
  revalidatePath("/counter");
  revalidatePath("/counter/shop");

  return { error: "", ok: `Saved. ${rebuilt} card(s) rebuilt with the new look.` };
}

export async function addLocationAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireStaff();
  if (!canManageShop(session.staff.role)) {
    return { ...emptyFormState, error: "Only the owner or a manager can add a location." };
  }

  const name = text(formData, "locationName");
  const latitude = number(formData, "latitude");
  const longitude = number(formData, "longitude");
  const radius = number(formData, "radius");

  if (name.length < 2) return { ...emptyFormState, error: "Give the location a name." };
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return { ...emptyFormState, error: "Latitude must be between -90 and 90." };
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return { ...emptyFormState, error: "Longitude must be between -180 and 180." };
  }
  if (!Number.isFinite(radius) || radius < 50 || radius > 5000) {
    return { ...emptyFormState, error: "Radius must be 50 to 5000 metres." };
  }

  await insertLocation(session.shop.id, { name, latitude, longitude, radius: Math.round(radius) });

  const baseUrl = baseUrlFrom(await headers());
  const locations = await listLocations(session.shop.id);
  try {
    await applyShopChange(session.shop, locations, baseUrl);
  } catch {
    // The location is saved even when a pass rebuild fails.
  }

  revalidatePath("/counter/shop");
  return { error: "", ok: `${name} added.` };
}

export async function removeLocationAction(formData: FormData): Promise<void> {
  const session = await requireStaff();
  if (!canManageShop(session.staff.role)) return;
  const id = text(formData, "id");
  if (!id) return;

  await deleteLocation(session.shop.id, id);
  const locations = await listLocations(session.shop.id);
  try {
    await applyShopChange(session.shop, locations, baseUrlFrom(await headers()));
  } catch {
    // The location is gone even when a pass rebuild fails.
  }
  revalidatePath("/counter/shop");
}

export async function sendMessageAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireStaff();
  if (!canManageShop(session.staff.role)) {
    return { ...emptyFormState, error: "Only the owner or a manager can send a message." };
  }
  const shop = session.shop;
  const body = text(formData, "text").replace(/\s+/g, " ");
  const audience = text(formData, "audience");
  const timing = text(formData, "timing");

  if (body.length < 3) return { ...emptyFormState, error: "Write a message of at least 3 characters." };
  if (body.length > 140) return { ...emptyFormState, error: "Keep the message under 140 characters." };
  if (!isAudience(audience)) return { ...emptyFormState, error: "Pick who gets the message." };
  if (!["now", "hour", "tomorrow"].includes(timing)) {
    return { ...emptyFormState, error: "Pick when to send it." };
  }

  const now = Date.now();
  let sendAt = now;
  if (timing === "hour") sendAt = now + 60 * 60 * 1000;
  if (timing === "tomorrow") {
    const today = shopDate(now, shop.timezone);
    const next = new Date(Date.UTC(today.year, today.month - 1, today.day + 1));
    sendAt = zonedTimeToUtc(
      { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate(), hour: 10, minute: 0 },
      shop.timezone,
    );
  }
  // A quiet hour holds the message until the window opens.
  sendAt = nextAllowedTime(sendAt, shop.quiet_start, shop.quiet_end, shop.timezone);

  if ((await recipientCount(shop.id, audience, now)) === 0) {
    return { ...emptyFormState, error: "No card is in that group yet. Nothing was sent." };
  }

  const campaign = await createCampaign({
    shop,
    text: body,
    audience,
    sendAt,
    staffId: session.staff.id,
  });

  revalidatePath("/counter/messages");
  revalidatePath("/counter/marketing");

  if (sendAt <= now + 2000) {
    return { error: "", ok: "Sending now. Follow the progress on the Messages page." };
  }

  return { error: "", ok: `Queued for ${formatInZone(sendAt, shop.timezone)} shop time.` };
}

export async function runAutomationsAction(_previous: FormState): Promise<FormState> {
  const session = await requireStaff();
  if (!canManageShop(session.staff.role)) {
    return { ...emptyFormState, error: "Only the owner or a manager can run this check." };
  }
  const now = Date.now();
  // Only this shop's automations and queued sends are counted here. The
  // background timer still checks every shop.
  const due = await dueCampaignIds(now, session.shop.id);
  const result = await runAutomations(now, session.shop.id);
  if (due.length > 0) wakeMessageWorker();
  revalidatePath("/counter/messages");
  revalidatePath("/counter/marketing");
  const started = due.length > 0 ? ` ${due.length} queued message(s) started in the background.` : "";
  return {
    error: "",
    ok: `Checked now: ${result.birthdays} birthday gift(s), ${result.winbacks} win-back(s), ${result.secondVisits} second-visit nudge(s).${started}`,
  };
}

export async function toggleDoubleStampsAction(enabled: boolean): Promise<{ ok: boolean; doubleStamps: boolean }> {
  const session = await requireStaff();
  if (!canManageShop(session.staff.role)) {
    return { ok: false, doubleStamps: session.shop.double_stamps };
  }
  const updated = await setShopDoubleStamps(session.shop.id, enabled);
  revalidatePath("/counter");
  revalidatePath("/counter/shop");
  return { ok: Boolean(updated), doubleStamps: updated?.double_stamps ?? enabled };
}

export async function testWebhookAction(_previous: FormState): Promise<FormState> {
  const session = await requireStaff();
  if (!canManageShop(session.staff.role)) {
    return { ...emptyFormState, error: "Only the owner or a manager can test webhooks." };
  }
  const result = await sendTestWebhook(session.shop);
  revalidatePath("/counter/shop");
  if (!result.ok) {
    return { ...emptyFormState, error: `Test ping failed: ${result.error || "Check URL"}` };
  }
  return { error: "", ok: `Test ping delivered (HTTP ${result.statusCode}).` };
}

export async function sendSmartPromptAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireStaff();
  if (!canManageShop(session.staff.role)) {
    return { ...emptyFormState, error: "Only the owner or a manager can send a campaign." };
  }
  const shop = session.shop;
  const audience = text(formData, "audience");
  const body = text(formData, "text").replace(/\s+/g, " ");
  if (!isAudience(audience)) return { ...emptyFormState, error: "Invalid campaign audience." };
  if (body.length < 3 || body.length > 140) return { ...emptyFormState, error: "Message length invalid." };

  const now = Date.now();
  const count = await recipientCount(shop.id, audience, now);
  if (count === 0) return { ...emptyFormState, error: "No matching cards right now." };

  const sendAt = nextAllowedTime(now, shop.quiet_start, shop.quiet_end, shop.timezone);
  await createCampaign({
    shop,
    text: body,
    audience,
    sendAt,
    staffId: session.staff.id,
  });
  revalidatePath("/counter/dashboard");
  revalidatePath("/counter/messages");
  revalidatePath("/counter/marketing");
  return {
    error: "",
    ok:
      sendAt <= now + 2000
        ? `Sending now to ${count} card(s).`
        : `Scheduled for ${formatInZone(sendAt, shop.timezone)} (${count} cards).`,
  };
}


