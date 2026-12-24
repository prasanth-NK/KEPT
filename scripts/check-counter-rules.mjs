
/**
 * Checks the counter and card rules for staff roles, the scratch bonus and
 * redemption records, against a running dev server:
 *
 *   1. only an owner or a manager can run the "check now" message check, and
 *      it only covers their own shop; the all-shop check still covers every shop
 *   2. the scratch bonus is refused before two visits, and is given once even
 *      when the same card sends several requests together
 *   3. every redemption writes its dashboard record with the card change, and
 *      a redeem and an undo at the same moment leave matching records
 *
 * Steps that read the database need CHECK_DATABASE_URL (a local Postgres).
 * Without it those steps are reported as skipped. The race steps also need
 * Postgres, because the embedded database runs one connection at a time.
 *
 * It adds test shops on each run. Run it only against a dev server.
 *
 * Usage: CHECK_DATABASE_URL=postgres://... node scripts/check-counter-rules.mjs [baseUrl]
 */
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";

const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const dbUrl = process.env.CHECK_DATABASE_URL || "";
const stamp = Date.now().toString(36);
const password = "counter-rules-pass";

let failures = 0;
let skipped = 0;

function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

function skip(name, why) {
  console.log(`skip  ${name} · ${why}`);
  skipped += 1;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

function cookieFrom(response) {
  const setCookie = response.headers.getSetCookie?.()[0] ?? response.headers.get("set-cookie") ?? "";
  return setCookie.split(";")[0];
}

function decodeHtml(value) {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function attr(tag, name) {
  const match = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return match?.[1] ?? "";
}

async function page(pathname, cookie = "") {
  const response = await fetch(`${base}${pathname}`, { redirect: "manual", headers: cookie ? { cookie } : {} });
  return { status: response.status, text: await response.text() };
}

async function post(path, body, cookie = "") {
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body ?? {}),
  });
  return { status: response.status, body: await readJson(response) };
}

async function login(email) {
  const response = await fetch(`${base}/api/staff/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return { status: response.status, cookie: cookieFrom(response) };
}

async function makeShop(label, kind = "stamps") {
  const email = `rules+${label}+${stamp}@check.test`;
  const signup = await post("/api/demo/signup", {
    shopName: `Rules ${label} ${stamp}`,
    ownerName: `Owner ${label}`,
    email,
    password,
    kind,
    reward: `${label} reward`,
  });
  if (signup.status !== 201 || !signup.body.slug) throw new Error(`signup ${label}: ${signup.status} ${signup.body.error ?? ""}`);
  const session = await login(email);
  if (!session.cookie.startsWith("kept_session=")) throw new Error(`login ${label}: ${session.status}`);
  return { slug: signup.body.slug, email, cookie: session.cookie, kind };
}

async function join(shop, name) {
  const joined = await post("/api/demo/join", { shop: shop.slug, name });
  if (joined.status !== 200 || !joined.body.serial) throw new Error(`join ${shop.slug}: ${joined.status}`);
  return joined.body;
}

async function readCode(card) {
  const response = await fetch(`${base}/api/cards/${card.serial}/code?token=${card.token}`);
  return (await readJson(response)).code;
}

/** Stamp (or use) a card through the counter with its current live code. */
async function stampWithCode(shop, card) {
  await post("/api/demo/cooldown", { serial: card.serial });
  const code = await readCode(card);
  return post("/api/counter/stamp", { memberCode: card.memberCode, code }, shop.cookie);
}

async function scratch(card, token = card.token) {
  const response = await fetch(`${base}/api/cards/${card.serial}/scratch?token=${token}`, { method: "POST" });
  return { status: response.status, body: await readJson(response) };
}

// ---------------------------------------------------------------- database
let db = null;
async function openDb() {
  if (!dbUrl) return null;
  const require = createRequire(import.meta.url);
  const pg = require("pg");
  const client = new pg.Client({ connectionString: dbUrl });
  await client.connect();
  return client;
}
async function q(sql, params = []) {
  return (await db.query(sql, params)).rows;
}
async function cardRow(serial) {
  return (await q("select serial, shop_id, visits, scratch_revealed_ms, birthday_year, content from cards where serial = $1", [serial]))[0];
}
async function redemptions(serial) {
  return q("select id, shop_id, reward, stamps, detail, redeemed_ms from redemptions where card_serial = $1 order by redeemed_ms", [serial]);
}

/** Add a manager and a staff login to a shop, with the owner's password. */
async function addTeam(shopId, label) {
  const owner = (await q("select password_hash from staff where shop_id = $1 and role = 'owner' limit 1", [shopId]))[0];
  const out = {};
  for (const role of ["manager", "staff"]) {
    const email = `rules+${label}+${role}+${stamp}@check.test`;
    await q(
      "insert into staff (id, shop_id, email, name, role, password_hash, created_ms) values ($1, $2, $3, $4, $5, $6, $7)",
      [randomUUID(), shopId, email, `${role} ${label}`, role, owner.password_hash, Date.now()],
    );
    out[role] = (await login(email)).cookie;
  }
  return out;
}

function shopToday(timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const get = (type) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { month: get("month"), day: get("day") };
}

// ------------------------------------------------------- C2: staff roles
let automationFields = null;

async function loadAutomationForm(ownerCookie) {
  // The owner's messages page carries the form for the "check now" action.
  // Its hidden fields name the server action, so any signed-in role can send it.
  const opened = await page("/counter/messages", ownerCookie);
  for (const match of opened.text.matchAll(/<form\b[\s\S]*?<\/form>/gi)) {
    if (!/Check now/.test(match[0])) continue;
    const fields = [];
    for (const input of match[0].matchAll(/<input\b[^>]*>/gi)) {
      if (attr(input[0], "type") !== "hidden") continue;
      fields.push([attr(input[0], "name"), decodeHtml(attr(input[0], "value"))]);
    }
    return { pageStatus: opened.status, fields, shown: true };
  }
  return { pageStatus: opened.status, fields: [], shown: false };
}

async function runCheckNow(cookie) {
  const body = new FormData();
  for (const [name, value] of automationFields ?? []) body.append(name, value);
  const response = await fetch(`${base}/counter/messages`, {
    method: "POST",
    body,
    redirect: "manual",
    headers: cookie ? { cookie } : {},
  });
  return { status: response.status, text: await response.text() };
}

async function checkRoles() {
  console.log("\n-- staff roles for the message check");
  const a = await makeShop("a");
  const b = await makeShop("b");
  if (!db) {
    skip("staff role checks", "needs CHECK_DATABASE_URL");
    return;
  }
  const shopA = (await q("select id, timezone from shops where slug = $1", [a.slug]))[0];
  const shopB = (await q("select id, timezone from shops where slug = $1", [b.slug]))[0];
  const teamA = await addTeam(shopA.id, "a");

  const cardA = await join(a, "Birthday A");
  const cardB = await join(b, "Birthday B");
  const resetBirthdays = async () => {
    for (const [card, shop] of [[cardA, shopA], [cardB, shopB]]) {
      const today = shopToday(shop.timezone);
      await q("update cards set birthday_month = $2, birthday_day = $3, birthday_year = 0 where serial = $1", [card.serial, today.month, today.day]);
    }
  };
  const marked = async (card) => Number((await cardRow(card.serial)).birthday_year ?? 0) !== 0;
  // Birthday gifts written for one card since a moment. The background timer
  // can also run the all-shop check, so each step only looks at gifts written
  // while its own request ran, and reads them straight after the response.
  const giftsSince = async (card, since) =>
    (await q("select count(*)::int as n from message_sends where serial = $1 and kind = 'birthday' and sent_ms >= $2", [card.serial, since]))[0].n;
  const birthdaysIn = (text) => Number((text.match(/Checked now: (\d+) birthday/) ?? [])[1] ?? NaN);

  const form = await loadAutomationForm(a.cookie);
  automationFields = form.fields;
  check("the owner's messages page shows the check-now form", form.shown, `status ${form.pageStatus}, ${form.fields.length} hidden field(s)`);

  const staffPage = await page("/counter/messages", teamA.staff);
  check("a staff login does not see the check-now form", staffPage.status === 200 && !/Check now/.test(staffPage.text), `status ${staffPage.status}`);
  const managerPage = await page("/counter/messages", teamA.manager);
  check("a manager login sees the check-now form", managerPage.status === 200 && /Check now/.test(managerPage.text), `status ${managerPage.status}`);

  await resetBirthdays();
  let t0 = Date.now();
  const staffRun = await runCheckNow(teamA.staff);
  const aAfterStaff = (await giftsSince(cardA, t0)) > 0;
  const bAfterStaff = (await giftsSince(cardB, t0)) > 0;
  check(
    "a staff login is refused and runs nothing",
    /Only the owner or a manager/.test(staffRun.text) && !aAfterStaff && !bAfterStaff,
    `status ${staffRun.status}, own shop changed ${aAfterStaff}, other shop changed ${bAfterStaff}`,
  );

  await resetBirthdays();
  t0 = Date.now();
  const ownerRun = await runCheckNow(a.cookie);
  const aAfterOwner = (await giftsSince(cardA, t0)) > 0;
  const bAfterOwner = (await giftsSince(cardB, t0)) > 0;
  check(
    "an owner runs the check for their own shop",
    /Checked now/.test(ownerRun.text) && aAfterOwner,
    `status ${ownerRun.status}, own shop changed ${aAfterOwner}`,
  );
  check("the owner's check leaves another shop alone", !bAfterOwner, `other shop changed ${bAfterOwner}`);
  check(
    "the owner's result counts only their own shop",
    birthdaysIn(ownerRun.text) === 1,
    (ownerRun.text.match(/Checked now:[^<"]*/) ?? ["no result text"])[0],
  );

  await resetBirthdays();
  t0 = Date.now();
  const managerRun = await runCheckNow(teamA.manager);
  const aAfterManager = (await giftsSince(cardA, t0)) > 0;
  const bAfterManager = (await giftsSince(cardB, t0)) > 0;
  check(
    "a manager runs the check for their own shop only",
    birthdaysIn(managerRun.text) === 1 && aAfterManager && !bAfterManager,
    `status ${managerRun.status}, counted ${birthdaysIn(managerRun.text)}, own shop changed ${aAfterManager}, other shop changed ${bAfterManager}`,
  );

  // The all-shop path, used by the background timer and the dev route, still covers every shop.
  await resetBirthdays();
  const all = await post("/api/demo/campaigns", {});
  await sleep(500);
  check(
    "the all-shop check still covers every shop",
    all.status === 200 && (await marked(cardA)) && (await marked(cardB)),
    `status ${all.status}`,
  );

  // Queued sends: the count in the result is for this shop only.
  const now = Date.now();
  for (const shop of [shopA, shopB]) {
    await q(
      "insert into campaigns (id, shop_id, text, audience, send_at_ms, status, created_ms) values ($1, $2, $3, 'all', $4, 'scheduled', $5)",
      [randomUUID(), shop.id, `Queued ${stamp}`, now - 60_000, now - 120_000],
    );
  }
  const dueShops = (await q("select shop_id from campaigns where status = 'scheduled' and text = $1 group by shop_id", [`Queued ${stamp}`])).length;
  const queuedRun = await runCheckNow(a.cookie);
  const queuedText = (queuedRun.text.match(/(\d+) queued message/) ?? [])[1];
  check(
    "the queued-send count is for this shop only",
    dueShops === 2 && queuedText === "1",
    `shops with a queued send ${dueShops}, counted ${queuedText ?? "none"}`,
  );
}

// ------------------------------------------------------ H2: scratch bonus
async function stampsOf(card) {
  return Number((await cardRow(card.serial)).content.stamps);
}

async function checkScratch() {
  console.log("\n-- scratch bonus");
  if (!db) {
    skip("scratch bonus checks", "needs CHECK_DATABASE_URL");
    return;
  }
  const shop = await makeShop("scratch");
  const setVisits = (serial, visits) => post("/api/demo/set-visits", { serial, visits });

  const fresh = await join(shop, "Scratch Early");
  await setVisits(fresh.serial, 1);
  const before = await stampsOf(fresh);
  const early = await scratch(fresh);
  const earlyAfter = await stampsOf(fresh);
  check(
    "a scratch before two visits is refused and adds no stamp",
    early.status !== 200 && early.body.bonusGranted !== true && earlyAfter === before,
    `status ${early.status}, stamps ${before} -> ${earlyAfter}`,
  );
  const row = await cardRow(fresh.serial);
  check("a refused scratch stays open for later", Number(row.scratch_revealed_ms) === 0, `revealed ${row.scratch_revealed_ms}`);

  const wrongToken = await scratch(fresh, "0000000000000000");
  check("a scratch with the wrong card link is not found", wrongToken.status === 404, `status ${wrongToken.status}`);

  const many = await join(shop, "Scratch Repeated");
  await setVisits(many.serial, 2);
  const start = await stampsOf(many);
  const results = await Promise.all(Array.from({ length: 6 }, () => scratch(many)));
  const granted = results.filter((r) => r.body.bonusGranted === true).length;
  const end = await stampsOf(many);
  check(
    "several scratch requests together give one bonus stamp",
    granted === 1 && end === start + 1,
    `granted ${granted} of ${results.length}, stamps ${start} -> ${end}`,
  );
  const again = await scratch(many);
  const endAgain = await stampsOf(many);
  check(
    "a later scratch on the same card gives nothing more",
    again.body.bonusGranted !== true && endAgain === end,
    `status ${again.status}, stamps ${endAgain}`,
  );

  const normal = await join(shop, "Scratch Normal");
  await setVisits(normal.serial, 2);
  const n0 = await stampsOf(normal);
  const one = await scratch(normal);
  check("a due scratch gives the bonus once", one.status === 200 && one.body.bonusGranted === true && (await stampsOf(normal)) === n0 + 1, `status ${one.status}`);

  const points = await makeShop("scratchpts", "points");
  const pc = await join(points, "Scratch Points");
  await setVisits(pc.serial, 3);
  const p = await scratch(pc);
  check("a points card scratch reveals without a stamp", p.status === 200 && p.body.bonusGranted === false, `status ${p.status}`);
}

// --------------------------------------------- M2: redemption records
async function checkRedemptions() {
  console.log("\n-- redemption records");
  if (!db) {
    skip("redemption record checks", "needs CHECK_DATABASE_URL");
    return;
  }

  const shop = await makeShop("redeem");
  const card = await join(shop, "Redeem Stamps");
  const needed = Number((await cardRow(card.serial)).content.stampsNeeded);
  await post("/api/demo/set-stamps", { serial: card.serial, stamps: needed });
  const r1 = await post("/api/counter/redeem", { serial: card.serial }, shop.cookie);
  const rows1 = await redemptions(card.serial);
  const after1 = await cardRow(card.serial);
  check(
    "a stamp reward writes one record and resets the card",
    r1.status === 200 && rows1.length === 1 && Number(after1.content.stamps) === 0 && rows1[0].shop_id === after1.shop_id,
    `status ${r1.status}, records ${rows1.length}, stamps ${after1.content.stamps}`,
  );
  const r2 = await post("/api/counter/redeem", { serial: card.serial }, shop.cookie);
  check("a repeated redeem is refused and writes no record", r2.status === 422 && (await redemptions(card.serial)).length === 1, `status ${r2.status}`);

  const couponShop = await makeShop("coupon", "coupon");
  const coupon = await join(couponShop, "Redeem Coupon");
  const c1 = await stampWithCode(couponShop, coupon);
  const c2 = await stampWithCode(couponShop, coupon);
  const cRows = await redemptions(coupon.serial);
  check("a coupon use writes one record, and a second use writes none", c1.status === 200 && cRows.length === 1, `status ${c1.status}/${c2.status}, records ${cRows.length}`);

  const pointsShop = await makeShop("points", "points");
  const pc = await join(pointsShop, "Redeem Points");
  const prow = await cardRow(pc.serial);
  const target = Number(prow.content.pointsNeeded ?? prow.content.stampsNeeded);
  await q("update cards set content = content || jsonb_build_object('points', $2::int) where serial = $1", [pc.serial, target + 5]);
  const p1 = await post("/api/counter/redeem", { serial: pc.serial }, pointsShop.cookie);
  const p2 = await post("/api/counter/redeem", { serial: pc.serial }, pointsShop.cookie);
  const pRows = await redemptions(pc.serial);
  check(
    "a points reward writes one record, and not again when refused",
    p1.status === 200 && p2.status === 422 && pRows.length === 1,
    `status ${p1.status}/${p2.status} ${p1.body.error ?? ""}, records ${pRows.length}`,
  );

  const memShop = await makeShop("member", "membership");
  const mc = await join(memShop, "Redeem Member");
  const m1 = await post("/api/counter/wallet", { serial: mc.serial, intent: "renew" }, memShop.cookie);
  check("starting a membership writes one record", m1.status === 200 && (await redemptions(mc.serial)).length === 1, `status ${m1.status}, records ${(await redemptions(mc.serial)).length}`);
  const packShop = await makeShop("pack", "pack");
  const kc = await join(packShop, "Redeem Pack");
  const k1 = await post("/api/counter/wallet", { serial: kc.serial, intent: "sellpack" }, packShop.cookie);
  check("selling a pack writes one record", k1.status === 200 && (await redemptions(kc.serial)).length === 1, `status ${k1.status}, records ${(await redemptions(kc.serial)).length}`);

  const spinShop = await makeShop("spin", "spin");
  const sc = await join(spinShop, "Redeem Spin");
  const srow = await cardRow(sc.serial);
  await post("/api/demo/set-stamps", { serial: sc.serial, stamps: Number(srow.content.stampsNeeded) });
  const spun = await fetch(`${base}/api/cards/${sc.serial}/spin?token=${sc.token}`, { method: "POST" });
  const s1 = await post("/api/counter/redeem", { serial: sc.serial }, spinShop.cookie);
  check("a spin prize writes one record", spun.ok && s1.status === 200 && (await redemptions(sc.serial)).length === 1, `spin ${spun.status}, redeem ${s1.status} ${s1.body.error ?? ""}, records ${(await redemptions(sc.serial)).length}`);

  const undoCard = await join(shop, "Undo After Reward");
  await post("/api/demo/set-stamps", { serial: undoCard.serial, stamps: needed - 1 });
  const fill = await stampWithCode(shop, undoCard);
  const fillId = fill.body.undo?.id;
  const rr = await post("/api/counter/redeem", { serial: undoCard.serial }, shop.cookie);
  const uu = fillId ? await post("/api/counter/undo", { stampId: fillId }, shop.cookie) : { status: 0, body: {} };
  const undoRows = await redemptions(undoCard.serial);
  const undoAfter = await cardRow(undoCard.serial);
  check(
    "after a reward, undoing the visit that filled the card is refused",
    fill.status === 200 && rr.status === 200 && uu.status === 422 && undoRows.length === 1 && Number(undoAfter.content.stamps) === 0,
    `fill ${fill.status}, redeem ${rr.status}, undo ${uu.status} ${uu.body.error ?? ""}, records ${undoRows.length}, stamps ${undoAfter.content.stamps}`,
  );

  const plain = await join(shop, "Plain Undo");
  await post("/api/demo/set-stamps", { serial: plain.serial, stamps: 2 });
  const ps = await stampWithCode(shop, plain);
  const pu = ps.body.undo?.id ? await post("/api/counter/undo", { stampId: ps.body.undo.id }, shop.cookie) : { status: 0 };
  check("a visit with no reward after it can still be undone", ps.status === 200 && pu.status === 200 && Number((await cardRow(plain.serial)).content.stamps) === 2, `stamp ${ps.status}, undo ${pu.status}`);

  await checkStampFloor();

  await raceRedeemUndo(shop, needed, false);
  await raceRedeemUndo(shop, needed, true);
}

// ------------------------------------- adding stamps never lowers a card
async function checkStampFloor() {
  console.log("\n-- adding stamps on a card above its target");
  const shop = await makeShop("floor");
  const shopRow = (await q("select id, timezone from shops where slug = $1", [shop.slug]))[0];

  // A gift stamp from the birthday check.
  const gift = await join(shop, "Floor Gift");
  const needed = Number((await cardRow(gift.serial)).content.stampsNeeded);
  await post("/api/demo/set-stamps", { serial: gift.serial, stamps: needed + 2 });
  const today = shopToday(shopRow.timezone);
  await q("update cards set birthday_month = $2, birthday_day = $3, birthday_year = 0 where serial = $1", [gift.serial, today.month, today.day]);
  await post("/api/demo/campaigns", {});
  const giftAfter = await stampsOf(gift);
  check(
    "a gift stamp keeps a card above its target at its count",
    (await markedYear(gift)) && giftAfter === needed + 2,
    `target ${needed}, stamps ${needed + 2} -> ${giftAfter}`,
  );

  // A scratch bonus on a card above its target reveals the card and adds nothing.
  const scr = await join(shop, "Floor Scratch");
  await post("/api/demo/set-stamps", { serial: scr.serial, stamps: needed + 2 });
  await post("/api/demo/set-visits", { serial: scr.serial, visits: 2 });
  const scrRes = await scratch(scr);
  check(
    "a scratch on a card above its target keeps its count",
    scrRes.status === 200 && (await stampsOf(scr)) === needed + 2,
    `status ${scrRes.status}, stamps ${await stampsOf(scr)}`,
  );

  // A counter stamp: the counter refuses a card at or above its target.
  const ctr = await join(shop, "Floor Counter");
  await post("/api/demo/set-stamps", { serial: ctr.serial, stamps: needed + 2 });
  const ctrRes = await stampWithCode(shop, ctr);
  const ctrAfter = await stampsOf(ctr);
  check(
    "a counter stamp never lowers a card above its target",
    ctrAfter === needed + 2 || (ctrRes.status === 200 && !ctrRes.body.error && ctrAfter === needed + 3),
    `status ${ctrRes.status} ${ctrRes.body.error ?? ""}, stamps ${needed + 2} -> ${ctrAfter}`,
  );

  // A card just below its target still stops at the target.
  const below = await join(shop, "Floor Below");
  await post("/api/demo/set-stamps", { serial: below.serial, stamps: needed - 1 });
  const belowRes = await stampWithCode(shop, below);
  const belowAfter = await stampsOf(below);
  check(
    "a card just below its target stops at the target",
    belowRes.status === 200 && !belowRes.body.error && belowAfter === needed,
    `status ${belowRes.status} ${belowRes.body.error ?? ""}, stamps ${needed - 1} -> ${belowAfter}`,
  );
  const over = await post("/api/counter/redeem", { serial: below.serial }, shop.cookie);
  check("the full card can still be redeemed", over.status === 200 && (await stampsOf(below)) === 0, `status ${over.status}`);

  // Undo puts back the count saved before the visit.
  const undo = await join(shop, "Floor Undo");
  await post("/api/demo/set-stamps", { serial: undo.serial, stamps: 2 });
  const us = await stampWithCode(shop, undo);
  const usAfter = await stampsOf(undo);
  const uu = us.body.undo?.id ? await post("/api/counter/undo", { stampId: us.body.undo.id }, shop.cookie) : { status: 0, body: {} };
  check(
    "undo puts back the count from before the visit",
    us.status === 200 && uu.status === 200 && (await stampsOf(undo)) === 2,
    `stamp ${us.status} -> ${usAfter}, undo ${uu.status}, stamps ${await stampsOf(undo)}`,
  );
}

async function markedYear(card) {
  return Number((await cardRow(card.serial)).birthday_year ?? 0) !== 0;
}

/**
 * Redeem and undo at the same moment. The card row is held from outside first,
 * so both requests are waiting before either can finish. With holdRecord, the
 * redemptions table is also held, so a record written after the card change
 * waits until the undo has had its turn.
 */
async function raceRedeemUndo(shop, needed, holdRecord) {
  const label = holdRecord ? "redeem and undo together, record held back" : "redeem and undo together";
  const card = await join(shop, `Race ${holdRecord ? "B" : "A"} ${stamp}`);
  await post("/api/demo/set-stamps", { serial: card.serial, stamps: needed - 1 });
  const fill = await stampWithCode(shop, card);
  const stampId = fill.body.undo?.id;
  if (!stampId || Number((await cardRow(card.serial)).content.stamps) < needed) {
    check(label, false, `could not fill the card: stamp ${fill.status} ${fill.body.error ?? ""}`);
    return;
  }

  const require = createRequire(import.meta.url);
  const pg = require("pg");
  const holder = new pg.Client({ connectionString: dbUrl });
  const tableHolder = new pg.Client({ connectionString: dbUrl });
  await holder.connect();
  await tableHolder.connect();
  let redeem;
  let undo;
  let waiting = 0;
  try {
    if (holdRecord) {
      await tableHolder.query("begin");
      await tableHolder.query("lock table redemptions in share mode");
    }
    await holder.query("begin");
    await holder.query("select serial from cards where serial = $1 for update", [card.serial]);

    const redeemP = post("/api/counter/redeem", { serial: card.serial }, shop.cookie);
    await sleep(holdRecord ? 300 : 700);
    const undoP = post("/api/counter/undo", { stampId }, shop.cookie);

    for (let i = 0; i < 16; i += 1) {
      await sleep(250);
      waiting = (await q("select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock' and pid <> pg_backend_pid()"))[0].n;
      if (waiting >= 2) break;
    }
    if (holdRecord) {
      await holder.query("commit");
      await sleep(1500);
      await tableHolder.query("rollback");
    } else {
      await holder.query("commit");
    }
    [redeem, undo] = await Promise.all([redeemP, undoP]);
  } finally {
    await holder.query("rollback").catch(() => {});
    await tableHolder.query("rollback").catch(() => {});
    await holder.end();
    await tableHolder.end();
  }

  const rows = await redemptions(card.serial);
  const after = await cardRow(card.serial);
  const stamps = Number(after.content.stamps);
  const voided = (await q("select voided_ms from stamps where id = $1", [stampId]))[0]?.voided_ms;
  const redeemed = redeem.status === 200 && !redeem.body.error;
  const undone = undo.status === 200 && !undo.body.error;
  // Matching outcomes: redeemed -> one record, card reset, visit kept.
  //                    undone   -> no record, card back to needed - 1, visit voided.
  const consistent =
    (redeemed && !undone && rows.length === 1 && stamps === 0 && !voided) ||
    (!redeemed && undone && rows.length === 0 && stamps === needed - 1 && Boolean(voided));
  check(
    `${label}: the record matches the card`,
    consistent,
    `blocked ${waiting}, redeem ${redeem.status}, undo ${undo.status} ${undo.body.error ?? ""}, records ${rows.length}, stamps ${stamps}, visit voided ${Boolean(voided)}`,
  );
}

try {
  db = await openDb();
  await checkRoles();
  await checkScratch();
  await checkRedemptions();
} catch (error) {
  console.error("check stopped:", error);
  failures += 1;
} finally {
  if (db) await db.end().catch(() => {});
}

console.log(`\n${failures === 0 ? "all checks passed" : `${failures} check(s) failed`}${skipped ? `, ${skipped} skipped` : ""}`);
process.exit(failures === 0 ? 0 : 1);
