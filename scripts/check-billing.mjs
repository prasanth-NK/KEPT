/**
 * Checks the free allowance and the pause against a running dev server:
 *
 *   1. a new shop is on the free plan at 0 of 100
 *   2. visits 99 and 100 work, the 101st is refused and not logged
 *   3. a reward and a new join are refused when the shop is paused
 *   4. a paused shop keeps its cards and its data
 *   5. the plan page shows the meter and both prices
 *   6. a points shop and a coupon shop pause the same way
 *   7. the dev checkout turns on Unlimited, and a cancel keeps it to the end
 *   8. an expiry returns to Free and pauses; a repeat expiry changes nothing
 *   9. an unsigned webhook is refused
 *  10. a signed webhook turns the plan on, once per event id
 *  11. the demo shops are comped and still take visits
 *  12. a quiet note shows the visits left from 80 used
 *  13. /cards, /signup and /pricing still answer
 *
 * It adds one test shop of each kind on each run. The demo shops are not changed.
 *
 * Usage: node scripts/check-billing.mjs [baseUrl]
 *        npm run check:billing
 */
import { createHmac } from "node:crypto";

const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const webhookSecret = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
const stamp = Date.now().toString(36);
const password = "stamps1234";

let failures = 0;

function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

async function signupShop(kind, reward) {
  const suffix = `${stamp}-${kind}`;
  const shopName = `Billing Check ${kind} ${suffix}`;
  const email = `check+billing+${kind}+${stamp}@signup.test`;
  const created = await fetch(`${base}/api/demo/signup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      shopName,
      ownerName: "Billing Check Owner",
      email,
      password,
      kind,
      reward,
    }),
  });
  const body = await readJson(created);
  const login = await fetch(`${base}/api/staff/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const setCookie = login.headers.getSetCookie?.()[0] ?? login.headers.get("set-cookie") ?? "";
  const cookie = setCookie.split(";")[0];
  check(
    `${kind}: makes a shop with an owner`,
    created.status === 201 && Boolean(body.slug) && cookie.startsWith("kept_session="),
    created.status === 201 ? body.slug : JSON.stringify(body),
  );
  return { slug: body.slug, shopName, email, cookie };
}

async function joinCard(slug, name) {
  const response = await fetch(`${base}/api/demo/join`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ shop: slug, name }),
  });
  return { status: response.status, card: await readJson(response) };
}

async function readCode(serial, token) {
  const response = await fetch(
    `${base}/api/cards/${serial}/code?token=${encodeURIComponent(token)}`,
  );
  return (await readJson(response)).code;
}

async function clearCooldown(serial) {
  const response = await fetch(`${base}/api/demo/cooldown`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ serial }),
  });
  return response.ok;
}

async function visit(cookie, memberCode, code) {
  const response = await fetch(`${base}/api/counter/stamp`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ memberCode, code }),
  });
  return { status: response.status, state: await readJson(response) };
}

async function billingAction(slug, action, extra = {}) {
  const response = await fetch(`${base}/api/demo/billing`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ shop: slug, action, ...extra }),
  });
  return { status: response.status, body: await readJson(response) };
}

async function seedVisits(slug, count) {
  return billingAction(slug, "seed_visits", { count });
}

async function planPage(cookie) {
  const response = await fetch(`${base}/counter/plan`, { headers: { cookie } });
  return { status: response.status, html: await response.text() };
}

function signWebhook(id, timestamp, body, secret = webhookSecret) {
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const hmac = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");
  return `v1,${hmac}`;
}

async function sendWebhook({ id, type, data, secret = webhookSecret, timestamp }) {
  const ts = String(timestamp ?? Math.floor(Date.now() / 1000));
  const body = JSON.stringify({
    business_id: "bus_check",
    type,
    timestamp: new Date().toISOString(),
    data: { payload_type: "Subscription", ...data },
  });
  const response = await fetch(`${base}/api/billing/webhook`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "webhook-id": id,
      "webhook-timestamp": ts,
      "webhook-signature": signWebhook(id, ts, body, secret),
    },
    body,
  });
  return { status: response.status, body: await readJson(response) };
}

async function counterPage(cookie) {
  const response = await fetch(`${base}/counter`, { headers: { cookie } });
  return { status: response.status, html: await response.text() };
}

async function dashboardVisits(cookie) {
  const response = await fetch(`${base}/api/counter/dashboard?days=30`, { headers: { cookie } });
  const body = await readJson(response);
  return Number(body.visits ?? -1);
}

try {
  // 1. A new shop is on the free plan.
  const stamps = await signupShop("stamps", "A free test coffee");
  if (!stamps.slug) throw new Error("The stamps shop could not be made.");
  const stampsSlug = stamps.slug;
  const counter = await counterPage(stamps.cookie);
  check(
    "stamps: a new shop starts at 0 of 100",
    counter.html.includes("Free plan · 0 of 100 visits"),
    `status ${counter.status}`,
  );
  check("stamps: a new shop is not paused", !counter.html.includes("Counter paused"));

  const planAt0 = await planPage(stamps.cookie);
  check(
    "stamps: the plan page starts at 0 of 100",
    planAt0.status === 200 && planAt0.html.includes("0 of 100 visits used"),
    `status ${planAt0.status}`,
  );
  check(
    "stamps: the plan page offers both prices",
    planAt0.html.includes("£19 + VAT a month") && planAt0.html.includes("£190 + VAT a year"),
  );
  check("stamps: the free plan needs no card", planAt0.html.includes("No card needed"));

  const guest = await joinCard(stampsSlug, "Billing Guest");
  check(
    "stamps: a customer joins a free shop",
    guest.status === 200 && Boolean(guest.card.serial),
    `status ${guest.status}`,
  );
  if (!guest.card.serial) throw new Error("The first join returned no card.");
  const first = guest.card;

  const secondJoin = await joinCard(stampsSlug, "Billing Second");
  const second = secondJoin.card;
  check("stamps: a second card joins", secondJoin.status === 200 && Boolean(second.serial));

  // 2. Fill the first card. The welcome stamp and the halfway gift move the
  // count, so stop when the card says the reward is ready.
  let filled = false;
  for (let index = 1; index <= 10 && !filled; index += 1) {
    if (index > 1) await clearCooldown(first.serial);
    const code = await readCode(first.serial, first.token);
    const used = await visit(stamps.cookie, first.memberCode, code);
    check(
      `stamps: visit ${index} of the first card`,
      used.status === 200 && !used.state.error,
      used.state.error || used.state.member?.face?.value,
    );
    filled = Boolean(used.state.member?.face?.ready);
  }
  check("stamps: the first card is full", filled);

  const filledVisits = await dashboardVisits(stamps.cookie);
  const seeded = await seedVisits(stampsSlug, Math.max(0, 98 - filledVisits));
  check(
    "stamps: seeded visits fill the meter to 98",
    seeded.status === 200 && seeded.body.used === 98,
    `status ${seeded.status} · used ${seeded.body.used ?? "?"}`,
  );

  const nearLimit = await counterPage(stamps.cookie);
  check(
    "stamps: the counter shows the visits used near the limit",
    /Starter:[\s\S]{0,80}98[\s\S]{0,80}free visits used/.test(nearLimit.html),
  );
  check("stamps: the meter links to the plan page", nearLimit.html.includes("Get Unlimited"));

  await clearCooldown(second.serial);
  const code99 = await readCode(second.serial, second.token);
  const visit99 = await visit(stamps.cookie, second.memberCode, code99);
  check("stamps: visit 99 works", visit99.status === 200 && !visit99.state.error, visit99.state.error);
  const at99 = await counterPage(stamps.cookie);
  check("stamps: the counter shows 99 of 100", at99.html.includes("Free plan · 99 of 100 visits"));
  check("stamps: the counter is not paused at 99", !at99.html.includes("Counter paused"));

  await clearCooldown(second.serial);
  const code100 = await readCode(second.serial, second.token);
  const visit100 = await visit(stamps.cookie, second.memberCode, code100);
  check("stamps: visit 100 works", visit100.status === 200 && !visit100.state.error, visit100.state.error);
  const at100 = await counterPage(stamps.cookie);
  check("stamps: the counter shows 100 of 100", at100.html.includes("Free plan · 100 of 100 visits"));
  check("stamps: the pause banner shows", at100.html.includes("Counter paused"));
  check(
    "stamps: the counter shows the free plan is used",
    /Starter:[\s\S]{0,80}100[\s\S]{0,80}free visits used/.test(at100.html),
  );
  check("stamps: the banner names the free visits", at100.html.includes("Your first 100 visits are used"));
  check("stamps: the counter button is closed", at100.html.includes("The counter is paused"));
  check("stamps: the banner links to the plan page", at100.html.includes("See plans and prices"));

  const pausedPlan = await planPage(stamps.cookie);
  check(
    "stamps: the plan page names the used allowance",
    pausedPlan.html.includes("Your free visits are used. Subscribe to keep stamping."),
  );
  check(
    "stamps: the plan page offers both prices when paused",
    pausedPlan.html.includes("£19 + VAT a month") && pausedPlan.html.includes("£190 + VAT a year"),
  );

  // 3. The 101st visit is refused and nothing is logged.
  const before = await dashboardVisits(stamps.cookie);
  await clearCooldown(second.serial);
  const code101 = await readCode(second.serial, second.token);
  const visit101 = await visit(stamps.cookie, second.memberCode, code101);
  check(
    "stamps: the 101st visit is refused",
    visit101.status === 422 && /visits are used/i.test(visit101.state.error ?? ""),
    visit101.state.error || `status ${visit101.status}`,
  );
  const after = await dashboardVisits(stamps.cookie);
  check("stamps: the refused visit is not logged", before === 100 && after === 100, `${before} then ${after}`);

  const redeem = await fetch(`${base}/api/counter/redeem`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: stamps.cookie },
    body: JSON.stringify({ serial: first.serial }),
  });
  const redeemBody = await readJson(redeem);
  check(
    "stamps: a reward is refused when paused",
    redeem.status === 422 && /visits are used/i.test(redeemBody.error ?? ""),
    redeemBody.error || `status ${redeem.status}`,
  );

  // 4. A paused shop keeps its data and stops new joins.
  const pausedJoin = await fetch(`${base}/join/${stampsSlug}`);
  const pausedHtml = await pausedJoin.text();
  check("stamps: the join page says the card is paused", pausedHtml.includes("This card is paused."));
  check("stamps: the join page hides the form", !pausedHtml.includes("Type your first name."));

  const blockedJoin = await joinCard(stampsSlug, "Too Late");
  check(
    "stamps: a new customer is refused",
    blockedJoin.status === 422 && /not taking new cards/i.test(blockedJoin.card.error ?? ""),
    blockedJoin.card.error || `status ${blockedJoin.status}`,
  );

  const customers = await fetch(`${base}/counter/customers`, { headers: { cookie: stamps.cookie } });
  const customersHtml = await customers.text();
  check(
    "stamps: the cards and their data are kept",
    customers.ok && customersHtml.includes("Billing Guest") && customersHtml.includes("Billing Second"),
    `status ${customers.status}`,
  );

  // 5. The plan page, the dev checkout and the cancel.
  const subscribe = await billingAction(stampsSlug, "subscribe", { period: "month" });
  check(
    "stamps: subscribe turns on Unlimited",
    subscribe.status === 200 &&
      subscribe.body.plan === "unlimited" &&
      subscribe.body.status === "active",
    `status ${subscribe.status} · ${subscribe.body.plan}/${subscribe.body.status}`,
  );
  check(
    "stamps: the plan has a period end",
    Number(subscribe.body.periodEndMs ?? 0) > Date.now(),
    String(subscribe.body.periodEndMs ?? "none"),
  );

  const subscribedPlan = await planPage(stamps.cookie);
  check("stamps: the plan page says Unlimited", subscribedPlan.html.includes("Unlimited · renews"));
  check(
    "stamps: the plan page shows the renewal date",
    /Unlimited · renews \d{1,2} \w{3} \d{4}/.test(subscribedPlan.html),
  );

  await clearCooldown(second.serial);
  const codeAgain = await readCode(second.serial, second.token);
  const visitAgain = await visit(stamps.cookie, second.memberCode, codeAgain);
  check(
    "stamps: a visit works again after subscribe",
    visitAgain.status === 200 && !visitAgain.state.error,
    visitAgain.state.error || visitAgain.state.member?.face?.value,
  );

  const joinAgain = await joinCard(stampsSlug, "Paying Guest");
  check(
    "stamps: a customer joins again after subscribe",
    joinAgain.status === 200 && Boolean(joinAgain.card.serial),
  );

  const counterAgain = await counterPage(stamps.cookie);
  check("stamps: the counter is not paused after subscribe", !counterAgain.html.includes("Counter paused"));

  // 6. A cancel keeps the plan to the period end.
  const cancel = await billingAction(stampsSlug, "cancel");
  check(
    "stamps: cancel keeps Unlimited to the end",
    cancel.status === 200 &&
      cancel.body.plan === "unlimited" &&
      cancel.body.cancelAtPeriodEnd === true,
    `status ${cancel.status} · ${cancel.body.plan}/${cancel.body.status}`,
  );

  const cancelledPlan = await planPage(stamps.cookie);
  check(
    "stamps: the plan page says the plan will not renew",
    cancelledPlan.html.includes("It will not renew."),
  );
  check("stamps: the cancelled plan still says Unlimited", cancelledPlan.html.includes("Unlimited"));

  // 7. An expiry returns to Free and pauses the full meter again.
  const expire = await billingAction(stampsSlug, "expire");
  check(
    "stamps: expire returns the shop to Free",
    expire.status === 200 && expire.body.plan === "free" && expire.body.paused === true,
    `status ${expire.status} · ${expire.body.plan}`,
  );

  const expiredPlan = await planPage(stamps.cookie);
  check(
    "stamps: the plan page says the free stamps are used",
    expiredPlan.html.includes("Your free visits are used. Subscribe to keep stamping."),
  );
  check("stamps: the plan page offers the prices again", expiredPlan.html.includes("£19 + VAT a month"));
  const expiredCounter = await counterPage(stamps.cookie);
  check("stamps: the counter pauses again", expiredCounter.html.includes("Counter paused"));

  const expiredAgain = await billingAction(stampsSlug, "expire");
  const countAfterExpire = await dashboardVisits(stamps.cookie);
  check(
    "stamps: a second expire changes nothing",
    expiredAgain.status === 200 && expiredAgain.body.plan === "free" && countAfterExpire === 101,
    `plan ${expiredAgain.body.plan} · ${countAfterExpire} visits`,
  );

  // 8. An unsigned webhook is refused and changes nothing.
  const unsigned = await fetch(`${base}/api/billing/webhook`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ type: "subscription.active" }),
  });
  check("the webhook refuses an unsigned call", unsigned.status === 401, `status ${unsigned.status}`);

  const afterHook = await planPage(stamps.cookie);
  check(
    "an unsigned webhook changes nothing",
    afterHook.html.includes("Your free visits are used.") &&
      (await dashboardVisits(stamps.cookie)) === 101,
  );

  // 9. A signed Dodo webhook turns the plan on and finds the shop by customer.
  const linked = await billingAction(stampsSlug, "link_customer");
  const customerId = linked.body.customerId;
  check(
    "webhook: the checkout saves a customer id",
    linked.status === 200 && typeof customerId === "string" && customerId.length > 0,
    customerId || JSON.stringify(linked.body),
  );

  const subId = `sub_check_${stamp}`;
  const periodEnd = new Date(Date.now() + 30 * 86_400_000).toISOString();
  const subscription = {
    subscription_id: subId,
    customer: { customer_id: customerId, email: "webhook@check.test" },
    product_id: "pdt_check_month",
    next_billing_date: periodEnd,
    cancel_at_next_billing_date: false,
  };
  const activeEvent = `evt_active_${stamp}`;
  const active = await sendWebhook({
    id: activeEvent,
    type: "subscription.active",
    data: { ...subscription, status: "active" },
  });
  check(
    "webhook: a signed subscription.active is accepted",
    active.status === 200 && active.body.duplicate === false,
    `status ${active.status} · ${JSON.stringify(active.body)}`,
  );

  const activePlan = await planPage(stamps.cookie);
  check("webhook: the shop is Unlimited", activePlan.html.includes("Unlimited · renews"));

  await clearCooldown(second.serial);
  const codeHook = await readCode(second.serial, second.token);
  const visitHook = await visit(stamps.cookie, second.memberCode, codeHook);
  check(
    "webhook: a visit works after the payment",
    visitHook.status === 200 && !visitHook.state.error,
    visitHook.state.error,
  );

  const duplicate = await sendWebhook({
    id: activeEvent,
    type: "subscription.active",
    data: { ...subscription, status: "active" },
  });
  check(
    "webhook: a repeated event id does nothing",
    duplicate.status === 200 && duplicate.body.duplicate === true,
    JSON.stringify(duplicate.body),
  );

  const cancelledHook = await sendWebhook({
    id: `evt_cancel_${stamp}`,
    type: "subscription.cancelled",
    data: { ...subscription, status: "cancelled" },
  });
  check("webhook: a cancel is accepted", cancelledHook.status === 200, `status ${cancelledHook.status}`);
  const hookCancelledPlan = await planPage(stamps.cookie);
  check("webhook: the cancel keeps the plan to the end", hookCancelledPlan.html.includes("It will not renew."));

  const expiredHook = await sendWebhook({
    id: `evt_expire_${stamp}`,
    type: "subscription.expired",
    data: { ...subscription, status: "expired" },
  });
  check(
    "webhook: an expiry returns to Free",
    expiredHook.status === 200 &&
      (await planPage(stamps.cookie)).html.includes("Your free visits are used."),
    `status ${expiredHook.status}`,
  );

  const replay = await sendWebhook({
    id: activeEvent,
    type: "subscription.active",
    data: { ...subscription, status: "active" },
  });
  const afterReplay = await planPage(stamps.cookie);
  check(
    "webhook: an old duplicate is skipped",
    replay.status === 200 &&
      replay.body.duplicate === true &&
      afterReplay.html.includes("Your free visits are used."),
    `status ${replay.status}`,
  );

  const forged = await sendWebhook({
    id: `evt_forged_${stamp}`,
    type: "subscription.active",
    data: { ...subscription, status: "active" },
    secret: "whsec_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  });
  check("webhook: a bad signature is refused", forged.status === 401, `status ${forged.status}`);

  const stale = await sendWebhook({
    id: `evt_stale_${stamp}`,
    type: "subscription.active",
    data: { ...subscription, status: "active" },
    timestamp: Math.floor(Date.now() / 1000) - 600,
  });
  check("webhook: an old timestamp is refused", stale.status === 401, `status ${stale.status}`);

  const visitsAfterHooks = await dashboardVisits(stamps.cookie);
  check("webhook: no refused event added a visit", visitsAfterHooks === 102, `${visitsAfterHooks} visits`);

  // 10. Points and coupon shops pause the same way.
  const points = await signupShop("points", "A free test bun");
  const pointsGuest = await joinCard(points.slug, "Points Paused");
  check("points: a customer joins before the pause", pointsGuest.status === 200 && Boolean(pointsGuest.card.serial));
  const pointsSeed = await seedVisits(points.slug, 100);
  check("points: the meter reaches 100", pointsSeed.status === 200 && pointsSeed.body.used === 100);

  const pointsPage = await fetch(`${base}/join/${points.slug}`);
  check("points: the join page pauses", (await pointsPage.text()).includes("This card is paused."));

  if (pointsGuest.card.serial) {
    const code = await readCode(pointsGuest.card.serial, pointsGuest.card.token);
    const blocked = await visit(points.cookie, pointsGuest.card.memberCode, code);
    check(
      "points: a visit is refused",
      blocked.status === 422 && /visits are used/i.test(blocked.state.error ?? ""),
      blocked.state.error || `status ${blocked.status}`,
    );
  }

  const coupon = await signupShop("coupon", "20% off a test order");
  const couponGuest = await joinCard(coupon.slug, "Coupon Paused");
  check(
    "coupon: a customer joins before the pause",
    couponGuest.status === 200 && Boolean(couponGuest.card.serial),
  );
  const couponSeed = await seedVisits(coupon.slug, 100);
  check("coupon: the meter reaches 100", couponSeed.status === 200 && couponSeed.body.used === 100);

  if (couponGuest.card.serial) {
    const code = await readCode(couponGuest.card.serial, couponGuest.card.token);
    const blocked = await visit(coupon.cookie, couponGuest.card.memberCode, code);
    check(
      "coupon: a use is refused",
      blocked.status === 422 && /visits are used/i.test(blocked.state.error ?? ""),
      blocked.state.error || `status ${blocked.status}`,
    );
  }

  // 11. The demo shops are comped.
  const demoLogin = await fetch(`${base}/api/staff/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "maya@marlow.test", password }),
  });
  const demoSets = demoLogin.headers.getSetCookie?.()[0] ?? demoLogin.headers.get("set-cookie") ?? "";
  const demoCookie = demoSets.split(";")[0];
  const demoCounter = await counterPage(demoCookie);
  check(
    "demo: the shop is comped",
    demoCounter.html.includes("Unlimited plan · demo shop"),
    demoCounter.html.includes("Unlimited plan · demo shop") ? "unlimited" : "no plan line",
  );
  check("demo: the shop is not paused", !demoCounter.html.includes("Counter paused"));

  const demoGuest = await joinCard("marlow-coffee", "Demo Guest");
  check("demo: a customer still joins", demoGuest.status === 200 && Boolean(demoGuest.card.serial));
  if (demoGuest.card.serial) {
    const code = await readCode(demoGuest.card.serial, demoGuest.card.token);
    const used = await visit(demoCookie, demoGuest.card.memberCode, code);
    check(
      "demo: a visit still works",
      used.status === 200 && !used.state.error,
      used.state.error || used.state.member?.face?.value,
    );
  }

  const cards = await fetch(`${base}/cards`);
  const cardsHtml = await cards.text();
  check("the /cards demo still answers", cards.ok && cardsHtml.includes("Which card"), `status ${cards.status}`);

  const signup = await fetch(`${base}/signup`);
  const signupHtml = await signup.text();
  check("the signup page still answers", signup.ok, `status ${signup.status}`);
  check(
    "the signup page names the free visits",
    signupHtml.includes("First 100 visits free. No card needed."),
  );

  const pricing = await fetch(`${base}/pricing`);
  const pricingHtml = await pricing.text();
  check("the /pricing page answers", pricing.ok, `status ${pricing.status}`);
  check(
    "the pricing page shows the free plan",
    pricingHtml.includes("The first 100 visits. No card needed."),
  );
  check(
    "the pricing page shows both Unlimited prices",
    pricingHtml.includes("£19 + VAT a month") &&
      pricingHtml.includes("£190 + VAT a year") &&
      pricingHtml.includes("save 16%"),
  );
  check(
    "the pricing page links to signup, the plan page and the card kinds",
    pricingHtml.includes('href="/signup"') &&
      pricingHtml.includes('href="/counter/plan"') &&
      pricingHtml.includes('href="/cards"'),
  );


  // --- pounds ---------------------------------------------------------------
  // No public page, owner page or export may show a dollar amount or say dollars.
  const dollarPrice = /\$\s?\d|\bdollars?\b|\bUSD\b|US dollars/i;
  const visible = (html) =>
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&pound;/g, "£");
  const noDollars = (name, text) => {
    const hit = visible(text).match(new RegExp(`.{0,30}${dollarPrice.source}.{0,30}`, "i"));
    check(name, !dollarPrice.test(visible(text)), hit ? hit[0].trim() : "");
  };

  for (const path of ["/", "/pricing", "/cards", "/support", "/terms", "/signup", "/features", "/refunds", "/privacy"]) {
    const response = await fetch(`${base}${path}`);
    const text = await response.text();
    check(`pounds: ${path} answers`, response.ok, `status ${response.status}`);
    noDollars(`pounds: ${path} shows no dollar price`, text);
  }
  const pricingAgain = await (await fetch(`${base}/pricing`)).text();
  check(
    "pounds: the pricing page says pounds sterling and excluding VAT",
    pricingAgain.includes("Prices are in pounds sterling and exclude VAT.") &&
      pricingAgain.includes("£22.80 a month or £228 a year"),
  );
  const termsHtml = await (await fetch(`${base}/terms`)).text();
  check(
    "pounds: the terms say pounds sterling and excluding VAT",
    termsHtml.includes("in pounds sterling and excluding VAT") && termsHtml.includes("£19 + VAT a month"),
  );

  for (const path of ["/counter", "/counter/plan", "/counter/dashboard", "/counter/customers", "/counter/shop"]) {
    const response = await fetch(`${base}${path}`, { headers: { cookie: stamps.cookie } });
    const text = await response.text();
    check(`pounds: ${path} answers for the owner`, response.ok, `status ${response.status}`);
    noDollars(`pounds: ${path} shows no dollar price`, text);
  }

  const poundsPrepaidLogin = await fetch(`${base}/api/staff/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "maya+prepaid@marlow.test", password: "stamps1234" }),
  });
  const poundsPrepaidCookie = (poundsPrepaidLogin.headers.getSetCookie?.()[0] ?? poundsPrepaidLogin.headers.get("set-cookie") ?? "").split(";")[0];
  check("pounds: the demo prepaid shop signs in", poundsPrepaidCookie.startsWith("kept_session="), `status ${poundsPrepaidLogin.status}`);
  for (const path of ["/counter", "/counter/dashboard", "/counter/customers", "/counter/shop"]) {
    const response = await fetch(`${base}${path}`, { headers: { cookie: poundsPrepaidCookie } });
    noDollars(`pounds: the prepaid shop's ${path} shows no dollar price`, await response.text());
  }
  const csv = await fetch(`${base}/api/counter/customers/export`, { headers: { cookie: poundsPrepaidCookie } });
  const csvText = await csv.text();
  check("pounds: the customer export answers", csv.ok, `status ${csv.status}`);
  check("pounds: the customer export names the balance in GBP", csvText.includes('"Balance GBP"') && !csvText.includes("USD"), csvText.split("\r\n")[0]);
  noDollars("pounds: the customer export shows no dollar price", csvText);

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The check could not run: ${error instanceof Error ? error.message : String(error)}`);
  console.error(`Is the server running at ${base}?`);
  process.exit(1);
}
