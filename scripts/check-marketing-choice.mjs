/**
 * Comprehensive check for customer marketing choice, consent history, send-time
 * enforcement, silent birthday stamps, halfway gift, shop counts, iPhone pass
 * alert rules across all 8 card layouts, and old-database migration safety.
 *
 * Usage: node scripts/check-marketing-choice.mjs [baseUrl]
 *        npm run check:marketing-choice
 */
import { readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import JSZip from "jszip";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const email = process.env.DEMO_STAFF_EMAIL || "maya@marlow.test";
const password = process.env.DEMO_STAFF_PASSWORD || "stamps1234";

let failures = 0;

function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

async function json(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

async function join(payload) {
  const response = await fetch(`${base}/api/demo/join`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  return { status: response.status, body: await json(response) };
}

async function inspect(serial) {
  const response = await fetch(
    `${base}/api/demo/marketing-choice?serial=${encodeURIComponent(serial)}`,
  );
  return json(response);
}

async function shopCounts(shop = "marlow-coffee") {
  const response = await fetch(
    `${base}/api/demo/marketing-choice?shop=${encodeURIComponent(shop)}`,
  );
  return json(response);
}

async function demoAction(body) {
  const response = await fetch(`${base}/api/demo/marketing-choice`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await json(response) };
}

async function toggleCardMarketing(serial, token, optedIn) {
  const response = await fetch(`${base}/api/cards/${encodeURIComponent(serial)}/marketing`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token, optedIn }),
  });
  return { status: response.status, body: await json(response) };
}

async function passJsonFor(serial, token) {
  const query = token ? `?token=${encodeURIComponent(token)}` : "";
  const response = await fetch(`${base}/api/passes/${encodeURIComponent(serial)}${query}`);
  if (!response.ok) throw new Error(`pass ${serial} failed: ${response.status}`);
  const zip = await JSZip.loadAsync(await response.arrayBuffer());
  return JSON.parse(await zip.file("pass.json").async("string"));
}

function allFields(pass) {
  const sc = pass.storeCard ?? {};
  return [
    ...(sc.headerFields ?? []),
    ...(sc.primaryFields ?? []),
    ...(sc.secondaryFields ?? []),
    ...(sc.auxiliaryFields ?? []),
    ...(sc.backFields ?? []),
  ];
}

async function readCode(serial, token) {
  return json(
    await fetch(
      `${base}/api/cards/${encodeURIComponent(serial)}/code?token=${encodeURIComponent(token)}`,
    ),
  );
}

async function staffStamp(cookie, memberCode, code) {
  const response = await fetch(`${base}/api/counter/stamp`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ memberCode, code }),
  });
  return { status: response.status, body: await json(response) };
}

// ---------------------------------------------------------------------------
// 1. Old-style database migration test (standalone PGlite)
// ---------------------------------------------------------------------------
async function checkMigrationOnOldDatabase() {
  const dir = path.join(os.tmpdir(), `kept-mig-check-${Date.now().toString(36)}`);
  const pg = new PGlite(dir);
  try {
    await pg.waitReady;
    const migDir = path.join(root, "migrations");
    const files = (await readdir(migDir)).filter((f) => f.endsWith(".sql")).sort();
    const beforeFiles = files.filter((f) => f <= "20261224050000_shops_default_timezone_london.sql");
    const newFiles = files.filter((f) => f > "20261224050000_shops_default_timezone_london.sql");
    check("new migration sorts after 20261224050000", newFiles.length >= 1, newFiles.join(", "));

    for (const file of beforeFiles) {
      await pg.exec(await readFile(path.join(migDir, file), "utf8"));
    }

    const now = Date.now();
    await pg.query(
      `insert into shops (id, slug, name, reward, colors, code_secret, created_ms)
       values ('old-shop', 'old-shop', 'Old Coffee', 'Free coffee', '{}'::jsonb, 'sec', $1)`,
      [now],
    );
    await pg.query(
      `insert into cards (serial, pass_type, version, auth_token, content, updated_ms, shop_id, member_code)
       values ('old-card-1', 'storeCard', 1, 'tok', '{"memberName":"Old"}'::jsonb, $1, 'old-shop', 'OLD123')`,
      [now],
    );

    for (const file of newFiles) {
      await pg.exec(await readFile(path.join(migDir, file), "utf8"));
    }

    const row = (await pg.query("select marketing_opt_in_ms, silent_update from cards where serial = 'old-card-1'")).rows[0];
    check("old card stays opted out after migration", row?.marketing_opt_in_ms === null, String(row?.marketing_opt_in_ms));
    check("old card starts with silent_update = false", row?.silent_update === false, String(row?.silent_update));

    const rls = (
      await pg.query(
        `select relrowsecurity from pg_class c
           join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = 'public' and c.relname = 'marketing_consent_events'`,
      )
    ).rows[0];
    check("marketing_consent_events has RLS enabled", rls?.relrowsecurity === true, String(rls?.relrowsecurity));
  } finally {
    await pg.close().catch(() => {});
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

try {
  await checkMigrationOnOldDatabase();

  // Sign in as Marlow Coffee staff
  const login = await fetch(`${base}/api/staff/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const setCookie = login.headers.getSetCookie?.()[0] ?? login.headers.get("set-cookie") ?? "";
  const cookie = setCookie.split(";")[0];
  check("staff signs in", login.ok && cookie.startsWith("kept_session="), `status ${login.status}`);

  // 2. Join page UI copy & privacy link
  const joinHtml = await (await fetch(`${base}/join/marlow-coffee`)).text();
  check(
    "join form shows exact opt-in wording with shop name",
    joinHtml.includes("Send me offers, news and rating requests from Marlow Coffee"),
  );
  check("join form has a privacy link beside the box", /href="\/privacy"/.test(joinHtml));
  check("join form checkbox is unticked by default", !/name="marketingOptIn"[^>]*checked/i.test(joinHtml));

  // 3. Joined unticked vs joined ticked
  const unticked = await join({ name: "Unticked Member", marketingOptIn: false });
  check("joining unticked works", unticked.status === 200 && unticked.body.marketingOptIn === false);
  const untickedState = await inspect(unticked.body.serial);
  check("unticked card has null marketing_opt_in_ms and 0 history rows", untickedState.card.optedIn === false && untickedState.events.length === 0);

  const ticked = await join({ name: "Ticked Member", marketingOptIn: true });
  check("joining ticked turns marketing on", ticked.status === 200 && ticked.body.marketingOptIn === true);
  const tickedState = await inspect(ticked.body.serial);
  check(
    "ticked join writes one join_form history row with uk-pilot-1",
    tickedState.card.optedIn === true &&
      tickedState.events.length === 1 &&
      tickedState.events[0].opted_in === true &&
      tickedState.events[0].source === "join_form" &&
      tickedState.events[0].wording_version === "uk-pilot-1",
    JSON.stringify(tickedState.events[0]),
  );

  // 4. Rejoin both ways
  const rejoinStillOff = await join({
    name: "Unticked Member",
    marketingOptIn: false,
    existingSerial: unticked.body.serial,
    existingToken: unticked.body.token,
  });
  check(
    "rejoin unticked on off card keeps same card and stays off",
    rejoinStillOff.body.serial === unticked.body.serial && rejoinStillOff.body.marketingOptIn === false,
  );
  check("rejoin unticked with no change writes 0 history rows", (await inspect(unticked.body.serial)).events.length === 0);

  const rejoinTurnOn = await join({
    name: "Unticked Member",
    marketingOptIn: true,
    existingSerial: unticked.body.serial,
    existingToken: unticked.body.token,
  });
  check(
    "rejoin ticked turns marketing on for existing card",
    rejoinTurnOn.body.serial === unticked.body.serial && rejoinTurnOn.body.marketingOptIn === true,
  );
  const afterRejoinOn = await inspect(unticked.body.serial);
  check(
    "rejoin ticked writes join_form history row",
    afterRejoinOn.events.length === 1 && afterRejoinOn.events[0].source === "join_form" && afterRejoinOn.events[0].opted_in === true,
  );

  const rejoinUntickedKeepsOn = await join({
    name: "Unticked Member",
    marketingOptIn: false,
    existingSerial: unticked.body.serial,
    existingToken: unticked.body.token,
  });
  check(
    "rejoin unticked leaves earlier opted-in choice unchanged",
    rejoinUntickedKeepsOn.body.serial === unticked.body.serial && rejoinUntickedKeepsOn.body.marketingOptIn === true,
  );
  check("rejoin unticked on opted-in card writes no extra history row", (await inspect(unticked.body.serial)).events.length === 1);

  // 5. Card page control, toggling, history rows, and another person's card refused
  const cardHtml = await (await fetch(`${base}/card/${ticked.body.serial}/${ticked.body.token}`)).text();
  check(
    "card page shows marketing control with shop name and privacy link",
    cardHtml.includes("Send me offers, news and rating requests from Marlow Coffee") && /href="\/privacy"/.test(cardHtml),
  );

  const wrongToken = await toggleCardMarketing(ticked.body.serial, unticked.body.token, false);
  check("another person's token is refused on card page control", wrongToken.status === 403);
  check("refused toggle leaves card unchanged", (await inspect(ticked.body.serial)).card.optedIn === true);

  const badRejoin = await join({
    name: "Wrong Owner",
    marketingOptIn: true,
    existingSerial: unticked.body.serial,
    existingToken: "00000000000000000000000000000000",
  });
  check("rejoin with wrong token does not touch existing card", badRejoin.body.serial !== unticked.body.serial);

  const turnOff = await toggleCardMarketing(ticked.body.serial, ticked.body.token, false);
  check("card page toggles marketing off", turnOff.status === 200 && turnOff.body.optedIn === false && turnOff.body.changed === true);
  const turnOffAgain = await toggleCardMarketing(ticked.body.serial, ticked.body.token, false);
  check("repeating same state writes no change", turnOffAgain.status === 200 && turnOffAgain.body.changed === false);
  const turnBackOn = await toggleCardMarketing(ticked.body.serial, ticked.body.token, true);
  check("card page toggles marketing back on", turnBackOn.status === 200 && turnBackOn.body.optedIn === true && turnBackOn.body.changed === true);

  const toggleHistory = (await inspect(ticked.body.serial)).events;
  check(
    "history rows match exact changes only (join on, card_page off, card_page on)",
    toggleHistory.length === 3 &&
      toggleHistory[0].source === "join_form" && toggleHistory[0].opted_in === true &&
      toggleHistory[1].source === "card_page" && toggleHistory[1].opted_in === false &&
      toggleHistory[2].source === "card_page" && toggleHistory[2].opted_in === true &&
      toggleHistory.every((e) => e.wording_version === "uk-pilot-1"),
    JSON.stringify(toggleHistory.map((e) => [e.source, e.opted_in, e.wording_version])),
  );

  // Card deletion removes consent history
  const delGuest = await join({ name: "Delete History Guest", marketingOptIn: true });
  check("delete-test guest has 1 history row before delete", (await inspect(delGuest.body.serial)).events.length === 1);
  const delRes = await fetch(`${base}/api/demo/delete-card`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ serial: delGuest.body.serial, token: delGuest.body.token }),
  });
  check("delete-test guest deletes cleanly", delRes.ok);
  check("deleting card removes consent history rows", (await inspect(delGuest.body.serial)).events.length === 0);

  // 6. Never-chose vs opted-in for every covered kind + cap:"none" + opt-out mid-queue
  const neverChose = await join({ name: "Never Chose", marketingOptIn: false });
  const optedIn = await join({ name: "Opted In", marketingOptIn: true });

  // cap:"none" still enforces marketing consent
  const capNoneOff = await demoAction({ action: "send_cap_none", serial: neverChose.body.serial, text: "Should not send" });
  check("sendCardUpdate with cap:none refuses never-chose member", capNoneOff.body.result === "opted_out", capNoneOff.body.result);
  check("never-chose card got no message from cap:none", (await inspect(neverChose.body.serial)).sends.length === 0);

  const capNoneOn = await demoAction({ action: "send_cap_none", serial: optedIn.body.serial, text: "Cap-none opted-in" });
  check("sendCardUpdate with cap:none sends to opted-in member", capNoneOn.body.result === "sent", capNoneOn.body.result);

  // Opting out between queueing a campaign and sending stops the send (recorded skipped, not sent/failed)
  const midOptOut = await join({ name: "Mid Queue Opt Out", marketingOptIn: true });
  const campStayOn = await join({ name: "Campaign Stay On", marketingOptIn: true });
  const queued = await demoAction({
    action: "queue_and_run_campaign",
    text: "Mid-queue opt-out check",
    seedDeliveries: true,
    serials: [neverChose.body.serial, midOptOut.body.serial, campStayOn.body.serial],
  });
  await toggleCardMarketing(midOptOut.body.serial, midOptOut.body.token, false);
  const ran = await demoAction({ action: "run_campaign_now", id: queued.body.campaign.id });
  const delivMap = Object.fromEntries(ran.body.deliveries.map((d) => [d.serial, d]));
  check(
    "campaign settles as sent with 0 failed",
    ran.body.campaign.status === "sent" && Number(ran.body.campaign.failed) === 0,
    JSON.stringify(ran.body.campaign),
  );
  check(
    "never-chose member in campaign is skipped, not sent or failed",
    delivMap[neverChose.body.serial]?.status === "skipped",
    JSON.stringify(delivMap[neverChose.body.serial]),
  );
  check(
    "member who opted out after queueing is skipped, not sent or failed",
    delivMap[midOptOut.body.serial]?.status === "skipped",
    JSON.stringify(delivMap[midOptOut.body.serial]),
  );
  check(
    "opted-in member in campaign is sent",
    delivMap[campStayOn.body.serial]?.status === "sent",
    JSON.stringify(delivMap[campStayOn.body.serial]),
  );
  check("opted-out member has 0 campaign sends", (await inspect(midOptOut.body.serial)).sends.length === 0);

  // Win-back: never-chose gets nothing, opted-in gets win-back
  const wbOff = await join({ name: "Winback Off", marketingOptIn: false });
  const wbOn = await join({ name: "Winback On", marketingOptIn: true });
  await fetch(`${base}/api/demo/age`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ serial: wbOff.body.serial, days: 45 }) });
  await fetch(`${base}/api/demo/age`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ serial: wbOn.body.serial, days: 45 }) });

  // Second-visit booster: never-chose gets nothing, opted-in gets second_visit
  const svOff = await join({ name: "Second Visit Off", marketingOptIn: false });
  const svOn = await join({ name: "Second Visit On", marketingOptIn: true });
  await demoAction({ action: "prep_second_visit", serial: svOff.body.serial });
  await demoAction({ action: "prep_second_visit", serial: svOn.body.serial });

  // Birthday: never-chose gets SILENT stamp (even at weekly cap!), once a year; opted-in gets birthday message + stamp
  const bdayOff = await join({ name: "Bday Silent", marketingOptIn: false });
  const bdayOn = await join({ name: "Bday Opted In", marketingOptIn: true });
  await demoAction({ action: "set_birthday_today", serial: bdayOff.body.serial });
  await demoAction({ action: "set_birthday_today", serial: bdayOn.body.serial });
  // Fill weekly cap on bdayOff to prove silent birthday stamp bypasses and does not count in cap
  const filled = await demoAction({ action: "fill_weekly_cap", serial: bdayOff.body.serial });
  const capBefore = filled.body.weeklyCount;

  const bdayOffBefore = (await inspect(bdayOff.body.serial)).card.stamps;
  const bdayOnBefore = (await inspect(bdayOn.body.serial)).card.stamps;

  await demoAction({ action: "run_automations" });

  // Check win-back
  check("win-back: never-chose gets nothing", (await inspect(wbOff.body.serial)).sends.filter((s) => s.kind === "winback").length === 0);
  check("win-back: opted-in gets win-back message", (await inspect(wbOn.body.serial)).sends.filter((s) => s.kind === "winback").length === 1);

  // Check second-visit
  check("second-visit: never-chose gets nothing", (await inspect(svOff.body.serial)).sends.filter((s) => s.kind === "second_visit").length === 0);
  check("second-visit: opted-in gets second-visit message", (await inspect(svOn.body.serial)).sends.filter((s) => s.kind === "second_visit").length === 1);

  // Check birthday (opted-in)
  const bdayOnAfter = await inspect(bdayOn.body.serial);
  check(
    "birthday (opted-in): gets stamp + birthday message + message_sends row",
    bdayOnAfter.card.stamps === bdayOnBefore + 1 &&
      /happy birthday/i.test(bdayOnAfter.card.message ?? "") &&
      bdayOnAfter.sends.filter((s) => s.kind === "birthday").length === 1 &&
      bdayOnAfter.card.silentUpdate === false,
  );

  // Check birthday (never-chose, at weekly cap!)
  const bdayOffAfter = await inspect(bdayOff.body.serial);
  check(
    "birthday (not opted in, at weekly cap): still gets +1 stamp silently",
    bdayOffAfter.card.stamps === bdayOffBefore + 1 &&
      bdayOffAfter.card.silentUpdate === true &&
      !/birthday/i.test(bdayOffAfter.card.note ?? "") &&
      !/birthday/i.test(bdayOffAfter.card.message ?? ""),
    JSON.stringify(bdayOffAfter.card),
  );
  check(
    "silent birthday stamp is NOT counted in weekly cap and writes no birthday send row",
    bdayOffAfter.weeklyCount === capBefore &&
      bdayOffAfter.sends.filter((s) => s.kind === "birthday").length === 0,
    `weekly ${bdayOffAfter.weeklyCount} vs ${capBefore}`,
  );

  // Check silent birthday pass.json has ZERO changeMessage fields (even when fetched late)
  const silentPass = await passJsonFor(bdayOff.body.serial, bdayOff.body.token);
  const silentAlertFields = allFields(silentPass).filter((f) => "changeMessage" in f);
  check(
    "silent birthday pass.json removes changeMessage from every field",
    silentAlertFields.length === 0,
    `alert fields: ${silentAlertFields.length}`,
  );

  // Birthday stamp on cards already above their target (10 of 8) must keep 10, not lower to 8
  const bdayAboveSilent = await join({ name: "Bday Above Silent", marketingOptIn: false });
  const bdayAboveMsg = await join({ name: "Bday Above Msg", marketingOptIn: true });
  for (const c of [bdayAboveSilent, bdayAboveMsg]) {
    await fetch(`${base}/api/demo/set-stamps`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serial: c.body.serial, stamps: 10 }),
    });
    await demoAction({ action: "set_birthday_today", serial: c.body.serial });
  }
  await demoAction({ action: "run_automations" });
  const aboveSilentAfter = await inspect(bdayAboveSilent.body.serial);
  const aboveMsgAfter = await inspect(bdayAboveMsg.body.serial);
  check(
    "silent birthday stamp keeps stamp count above target (10 stays 10)",
    aboveSilentAfter.card.stamps === 10 && aboveSilentAfter.card.silentUpdate === true,
    `stamps ${aboveSilentAfter.card.stamps}, silent ${aboveSilentAfter.card.silentUpdate}`,
  );
  check(
    "opted-in birthday stamp with message keeps stamp count above target (10 stays 10)",
    aboveMsgAfter.card.stamps === 10 && /happy birthday/i.test(aboveMsgAfter.card.message ?? ""),
    `stamps ${aboveMsgAfter.card.stamps}, msg ${aboveMsgAfter.card.message}`,
  );

    // Running automations again does NOT award a second birthday stamp
  await demoAction({ action: "run_automations" });
  const bdayOffSecondRun = await inspect(bdayOff.body.serial);
  check(
    "silent birthday stamp is awarded once a year only",
    bdayOffSecondRun.card.stamps === bdayOffBefore + 1,
    `stamps ${bdayOffSecondRun.card.stamps}`,
  );

  // Next visible update clears silent_update = false and restores alert text
  const bdayCode = await readCode(bdayOff.body.serial, bdayOff.body.token);
  await staffStamp(cookie, bdayOff.body.memberCode, bdayCode.code);
  const bdayAfterStamp = await inspect(bdayOff.body.serial);
  check("next visible stamp clears silent_update", bdayAfterStamp.card.silentUpdate === false);
  const visiblePass = await passJsonFor(bdayOff.body.serial, bdayOff.body.token);
  const visibleAlertFields = allFields(visiblePass).filter((f) => "changeMessage" in f);
  check("after visible stamp, exactly 1 field carries changeMessage", visibleAlertFields.length === 1);

  // 7. Rating invite: never-chose gets NO review_invites row, NO message; opted-in gets review invite
  const revOff = await join({ name: "Review Off", marketingOptIn: false });
  const revOn = await join({ name: "Review On", marketingOptIn: true });
  for (const c of [revOff, revOn]) {
    await fetch(`${base}/api/demo/set-visits`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serial: c.body.serial, visits: 4 }),
    });
    const code = await readCode(c.body.serial, c.body.token);
    await staffStamp(cookie, c.body.memberCode, code.code);
  }
  const revOffAfter = await inspect(revOff.body.serial);
  const revOnAfter = await inspect(revOn.body.serial);
  check(
    "rating invite: never-chose gets no invite row, no link, no message",
    revOffAfter.invites.length === 0 && revOffAfter.sends.length === 0 && !/\/rate\//.test(revOffAfter.card.message ?? ""),
  );
  check(
    "rating invite: opted-in gets invite row and review message",
    revOnAfter.invites.length === 1 && revOnAfter.sends.filter((s) => s.kind === "review").length === 1,
  );

  // 8. Halfway gift: both keep the gift stamp; not-opted-in sees ordinary stamp note only
  const hwOff = await join({ name: "Halfway Off", marketingOptIn: false });
  const hwOn = await join({ name: "Halfway On", marketingOptIn: true });
  for (const c of [hwOff, hwOn]) {
    await fetch(`${base}/api/demo/set-stamps`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serial: c.body.serial, stamps: 3 }),
    });
    const code = await readCode(c.body.serial, c.body.token);
    await staffStamp(cookie, c.body.memberCode, code.code);
  }
  const hwOffAfter = await inspect(hwOff.body.serial);
  const hwOnAfter = await inspect(hwOn.body.serial);
  check(
    "halfway gift (not opted in): keeps gift stamp (5 of 8) with ordinary stamp note only",
    hwOffAfter.card.stamps === 5 && !/halfway/i.test(hwOffAfter.card.note ?? "") && !/halfway/i.test(hwOffAfter.card.message ?? ""),
    JSON.stringify({ stamps: hwOffAfter.card.stamps, note: hwOffAfter.card.note, msg: hwOffAfter.card.message }),
  );
  check(
    "halfway gift (opted in): keeps gift stamp (5 of 8) with halfway message",
    hwOnAfter.card.stamps === 5 && /halfway/i.test(hwOnAfter.card.message ?? ""),
    JSON.stringify({ stamps: hwOnAfter.card.stamps, msg: hwOnAfter.card.message }),
  );

  // 9. Counts per shop and not across shops
  const marlowBefore = await shopCounts("marlow-coffee");
  const couponBefore = await shopCounts("marlow-coupon");
  await join({ name: "Other Shop Opted In", shop: "marlow-coupon", marketingOptIn: true });
  await join({ name: "Other Shop Opted Out", shop: "marlow-coupon", marketingOptIn: false });
  const marlowAfter = await shopCounts("marlow-coffee");
  const couponAfter = await shopCounts("marlow-coupon");
  check(
    "opted-in count increments only for its own shop, not across shops",
    marlowAfter.optedIn === marlowBefore.optedIn &&
      couponAfter.optedIn === couponBefore.optedIn + 1 &&
      couponAfter.audiences.everyone === couponBefore.audiences.everyone + 1,
    `marlow ${marlowBefore.optedIn}->${marlowAfter.optedIn}, coupon ${couponBefore.optedIn}->${couponAfter.optedIn}`,
  );

  const mktApi = await json(await fetch(`${base}/api/counter/marketing`, { headers: { cookie } }));
  check(
    "marketing API reports shop opted-in count matching shared rule",
    mktApi.reach?.optedInCards === marlowAfter.optedIn,
    `api ${mktApi.reach?.optedInCards} vs ${marlowAfter.optedIn}`,
  );

  const customersHtml = await (await fetch(`${base}/counter/customers`, { headers: { cookie } })).text();
  check(
    "customers page shows opted-in count for this shop",
    customersHtml.includes(`${marlowAfter.optedIn} opted in to messages`),
  );

  // 9b. Shop settings save (syncShopCards) preserves marketing_opt_in_ms and clears silent_update
  const syncOptIn = await join({ name: "Sync OptIn", marketingOptIn: true });
  const syncSilent = await join({ name: "Sync Silent", marketingOptIn: false });
  await demoAction({ action: "set_birthday_today", serial: syncSilent.body.serial });
  await demoAction({ action: "run_automations" });
  const beforeSyncSilent = await inspect(syncSilent.body.serial);
  const beforeSyncOptIn = await inspect(syncOptIn.body.serial);
  check("sync-test silent card has silent_update = true before settings save", beforeSyncSilent.card.silentUpdate === true);
  await demoAction({ action: "sync_shop_cards", shop: "marlow-coffee" });
  const afterSyncSilent = await inspect(syncSilent.body.serial);
  const afterSyncOptIn = await inspect(syncOptIn.body.serial);
  check(
    "settings save preserves marketing_opt_in_ms on opted-in and opted-out cards",
    afterSyncOptIn.card.optedIn === true &&
      String(afterSyncOptIn.card.marketingOptInMs) === String(beforeSyncOptIn.card.marketingOptInMs) &&
      afterSyncSilent.card.optedIn === false &&
      afterSyncSilent.card.marketingOptInMs === null,
  );
  check(
    "settings save clears silent_update on cards so visible updates alert again",
    afterSyncSilent.card.silentUpdate === false,
  );

    // 10. All 8 card layouts pass.json alert rules
  const passAlerts = await demoAction({ action: "check_pass_alerts" });
  check(
    "all 8 card layouts satisfy every iPhone pass alert rule",
    passAlerts.status === 200 && passAlerts.body.ok === true,
    passAlerts.body.ok ? "32/32 layout rules passed" : JSON.stringify(passAlerts.body.results),
  );

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The check could not run: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
