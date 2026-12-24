/**
 * Checks that saving shop settings never loses customer progress or value.
 *
 *   1. colours and reward text still reach every card and its pass
 *   2. a smaller pack or membership size keeps visits already paid for,
 *      and a larger size still shows on the card
 *   3. lowering the stamps needed keeps the stamps already earned
 *   4. a stamp, a top-up or a used visit that lands while settings are being
 *      saved is still on the card afterwards
 *   5. every card gets a new version, so installed passes refresh
 *
 * Step 4 needs a real Postgres server, because the local database allows one
 * connection only. Set CHECK_DATABASE_URL to the same throwaway database the
 * server uses. Without it, step 4 is skipped and says so.
 *
 * Usage: node scripts/check-settings-save.mjs [baseUrl]
 */
import pg from "pg";

const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const password = "settings-check-pass";
const checkIp = "198.51.100." + (Math.floor(Math.random() * 200) + 1);
const dbUrl = process.env.CHECK_DATABASE_URL || "";
const stamp = Date.now().toString(36);

let failures = 0;
let skipped = 0;

function check(name, ok, detail = "") {
  console.log((ok ? "ok  " : "FAIL") + "  " + name + (detail ? " · " + detail : ""));
  if (!ok) failures += 1;
}

function skip(name, why) {
  console.log("skip  " + name + " · " + why);
  skipped += 1;
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

async function signup(kind, label) {
  const email = "check+settings+" + label + "+" + stamp + "@signup.test";
  const created = await fetch(base + "/api/demo/signup", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      shopName: "Settings " + label + " " + stamp,
      ownerName: "Settings Owner",
      email,
      password,
      kind,
      reward: "A free test reward",
    }),
  });
  const body = await readJson(created);
  const login = await fetch(base + "/api/staff/login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": checkIp },
    body: JSON.stringify({ email, password }),
  });
  const cookie = (login.headers.getSetCookie?.()[0] ?? login.headers.get("set-cookie") ?? "").split(";")[0];
  if (created.status !== 201 || !cookie.startsWith("kept_session=")) {
    throw new Error("Could not open a " + kind + " shop: " + created.status);
  }
  return { slug: body.slug, cookie };
}

async function join(shop, name) {
  const response = await fetch(base + "/api/demo/join", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, shop }),
  });
  const body = await readJson(response);
  if (response.status !== 200) throw new Error("join failed " + response.status);
  return body;
}

async function wallet(cookie, serial, intent, amount = "") {
  const response = await fetch(base + "/api/counter/wallet", {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ serial, intent, amount }),
  });
  return { status: response.status, body: await readJson(response) };
}

async function setStamps(serial, stamps) {
  await fetch(base + "/api/demo/set-stamps", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ serial, stamps }),
  });
}

async function face(serial) {
  return readJson(await fetch(base + "/api/demo/face?serial=" + encodeURIComponent(serial)));
}

async function codeFor(serial, token) {
  return readJson(await fetch(base + "/api/cards/" + serial + "/code?token=" + encodeURIComponent(token)));
}

async function stampCard(cookie, memberCode, code) {
  const response = await fetch(base + "/api/counter/stamp", {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ memberCode, code }),
  });
  return { status: response.status, body: await readJson(response) };
}

function decode(text) {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function attr(tag, name) {
  const match = new RegExp(name + '="([^"]*)"').exec(tag);
  return match ? decode(match[1]) : null;
}

/** Read the Shop page form and send it back with some fields changed. */
async function saveShop(cookie, changes, untick = []) {
  const page = await fetch(base + "/counter/shop", { headers: { cookie } });
  const html = await page.text();
  const form = [...html.matchAll(/<form[\s\S]*?<\/form>/g)].map((m) => m[0]).find((f) => f.includes('name="reward"'));
  if (!form) throw new Error("The Shop page has no settings form.");
  const data = new FormData();
  for (const tag of form.match(/<input[^>]*>/g) ?? []) {
    const name = attr(tag, "name");
    if (!name) continue;
    const type = (attr(tag, "type") ?? "text").toLowerCase();
    if ((type === "checkbox" || type === "radio") && !/\schecked/.test(tag)) continue;
    if (type === "password" || type === "file") continue;
    data.append(name, attr(tag, "value") ?? (type === "checkbox" ? "on" : ""));
  }
  for (const m of form.matchAll(/<select[^>]*>[\s\S]*?<\/select>/g)) {
    const name = attr(m[0], "name");
    const options = [...m[0].matchAll(/<option[^>]*>/g)].map((o) => o[0]);
    const chosen = options.find((o) => /\sselected/.test(o)) ?? options[0];
    if (name && chosen) data.append(name, attr(chosen, "value") ?? "");
  }
  for (const m of form.matchAll(/<textarea[^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/textarea>/g)) {
    data.append(m[1], decode(m[2]));
  }
  for (const [key, value] of Object.entries(changes)) data.set(key, String(value));
  for (const key of untick) data.delete(key);
  const response = await fetch(base + "/counter/shop", { method: "POST", headers: { cookie }, body: data });
  const text = await response.text();
  const saved = /Saved\. (\d+) card/.exec(text);
  return { status: response.status, saved: Boolean(saved), cards: saved ? Number(saved[1]) : -1, text };
}

async function saveDesign(cookie, colors) {
  const response = await fetch(base + "/api/counter/design", {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ colors }),
  });
  return { status: response.status, body: await readJson(response) };
}

async function customers(cookie) {
  const response = await fetch(base + "/api/counter/customers/export", { headers: { cookie } });
  const text = await response.text();
  const rows = text.trim().split(/\r?\n/).slice(1).map((line) => {
    const cells = [...line.matchAll(/"((?:[^"]|"")*)"/g)].map((m) => m[1].replace(/""/g, '"'));
    return {
      name: cells[0],
      code: cells[1],
      kind: cells[2],
      stamps: Number(cells[3]),
      needed: Number(cells[4]),
      points: cells[5] === "" ? null : Number(cells[5]),
      balance: cells[6] === "" ? null : Number(cells[6]),
      visitsLeft: cells[7] === "" ? null : Number(cells[7]),
    };
  });
  return rows;
}

async function customerRow(cookie, name) {
  return (await customers(cookie)).find((row) => row.name === name) ?? null;
}

async function passJson(serial, token) {
  const response = await fetch(base + "/api/passes/" + encodeURIComponent(serial) + "?token=" + encodeURIComponent(token));
  if (!response.ok) return null;
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(await response.arrayBuffer());
  const file = zip.file("pass.json");
  return file ? JSON.parse(await file.async("string")) : null;
}

async function customersPage(cookie) {
  // Drop the markers React puts between neighbouring text pieces.
  const html = await (await fetch(base + "/counter/customers", { headers: { cookie } })).text();
  return html.replace(/<!--[\s\S]*?-->/g, "");
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

try {
  // --- 1. settings still reach the cards -----------------------------------
  const stampsShop = await signup("stamps", "stamps");
  const stampCards = [];
  for (let i = 0; i < 4; i++) stampCards.push(await join(stampsShop.slug, "Stamp Guest " + "ABCD"[i]));
  await setStamps(stampCards[0].serial, 3);

  const colour = { background: "#123456", foreground: "#fefefe", accent: "#abcdef" };
  const design = await saveDesign(stampsShop.cookie, colour);
  check("a design save succeeds", design.status === 200, "status " + design.status);
  const coloured = await passJson(stampCards[1].serial, stampCards[1].token);
  check(
    "new colours reach the card pass",
    (coloured?.backgroundColor ?? "").replace(/\s/g, "") === "rgb(18,52,86)",
    coloured?.backgroundColor ?? "no pass",
  );

  const renamed = await saveShop(stampsShop.cookie, { reward: "A free test pastry", name: "Renamed " + stamp });
  check("a settings save succeeds", renamed.saved, "status " + renamed.status + ", cards " + renamed.cards);
  check("the settings save reports every card rebuilt", renamed.cards === stampCards.length, "cards " + renamed.cards);
  const rewarded = await passJson(stampCards[2].serial, stampCards[2].token);
  const passText = JSON.stringify(rewarded ?? {});
  check("new reward text reaches the card pass", passText.includes("A free test pastry"));
  check("the new shop name reaches the card pass", passText.includes("Renamed " + stamp));
  check("stamps already earned stay after a settings save", (await customerRow(stampsShop.cookie, "Stamp Guest A"))?.stamps === 3);

  // --- 3. lowering the stamps needed ---------------------------------------
  await setStamps(stampCards[3].serial, 7);
  const lowered = await saveShop(stampsShop.cookie, { stampsNeeded: 5 });
  const loweredRow = await customerRow(stampsShop.cookie, "Stamp Guest D");
  check("lowering the stamps needed saves", lowered.saved, "status " + lowered.status);
  check(
    "lowering the stamps needed keeps the stamps already earned",
    loweredRow?.stamps === 7 && loweredRow?.needed === 5,
    "stamps " + loweredRow?.stamps + ", needed " + loweredRow?.needed,
  );
  const loweredFace = await face(stampCards[3].serial);
  check("the card with more stamps than needed shows as full", loweredFace.ready === true || loweredFace.value === "5", JSON.stringify({ value: loweredFace.value, ready: loweredFace.ready, status: loweredFace.status }));

  // --- 2. pack and membership sizes ----------------------------------------
  const packShop = await signup("pack", "pack");
  const packCard = await join(packShop.slug, "Pack Guest");
  const sold = await wallet(packShop.cookie, packCard.serial, "sellpack");
  const usedPack = await wallet(packShop.cookie, packCard.serial, "usevisit");
  const packBefore = await customerRow(packShop.cookie, "Pack Guest");
  check("a pack is sold and one visit used", sold.status === 200 && usedPack.status === 200 && packBefore?.visitsLeft === 9, "left " + packBefore?.visitsLeft);

  const smallPack = await saveShop(packShop.cookie, { packVisits: 5, reward: "Smaller pack" });
  const packAfter = await customerRow(packShop.cookie, "Pack Guest");
  const packFace = await face(packCard.serial);
  check("a smaller pack size saves", smallPack.saved, "status " + smallPack.status);
  check("a smaller pack size keeps the visits already paid for", packAfter?.visitsLeft === 9, "left " + packAfter?.visitsLeft);
  check(
    "the pack card still shows the visits already paid for",
    packFace.value === "9" && !/^of [0-8]$/.test(packFace.target ?? ""),
    "face " + packFace.value + " " + packFace.target,
  );
  const packPage = await customersPage(packShop.cookie);
  check("the customer list does not show more pack visits than the pack size", !/9\/5 visits/.test(packPage), /9\/\d+ visits/.exec(packPage)?.[0] ?? "");

  const bigPack = await saveShop(packShop.cookie, { packVisits: 12 });
  const packBigger = await customersPage(packShop.cookie);
  check("a larger pack size saves", bigPack.saved);
  check("a larger pack size still shows on a sold pack", /9\/12 visits/.test(packBigger), /9\/\d+ visits/.exec(packBigger)?.[0] ?? "not found");

  const nextPack = await join(packShop.slug, "Next Pack Guest");
  await saveShop(packShop.cookie, { packVisits: 4 });
  const nextSold = await wallet(packShop.cookie, nextPack.serial, "sellpack");
  const nextRow = await customerRow(packShop.cookie, "Next Pack Guest");
  check("the next pack sale uses the new smaller size", nextSold.status === 200 && nextRow?.visitsLeft === 4, "left " + nextRow?.visitsLeft);

  const memberShop = await signup("membership", "member");
  const memberCard = await join(memberShop.slug, "Member Guest");
  const started = await wallet(memberShop.cookie, memberCard.serial, "renew");
  const memberBefore = await customerRow(memberShop.cookie, "Member Guest");
  check("a membership starts", started.status === 200 && (memberBefore?.visitsLeft ?? 0) > 0, "left " + memberBefore?.visitsLeft);
  const smallMember = await saveShop(memberShop.cookie, { membershipVisits: 1 });
  const memberAfter = await customerRow(memberShop.cookie, "Member Guest");
  const memberFace = await face(memberCard.serial);
  check("a smaller membership size saves", smallMember.saved, "status " + smallMember.status);
  check(
    "a smaller membership size keeps the visits already paid for",
    memberAfter?.visitsLeft === memberBefore?.visitsLeft,
    "before " + memberBefore?.visitsLeft + ", after " + memberAfter?.visitsLeft,
  );
  check(
    "the membership card still shows the visits already paid for",
    memberFace.value === String(memberBefore?.visitsLeft),
    "face " + memberFace.value + " " + memberFace.target,
  );

  // --- 4. changes that land while settings are being saved -----------------
  if (!dbUrl) {
    skip("a stamp, top-up or used visit during a settings save", "needs CHECK_DATABASE_URL for a Postgres server");
  } else {
    const client = new pg.Client({ connectionString: dbUrl });
    await client.connect();

    async function cardContent(serial) {
      const res = await client.query("select content, version from cards where serial = $1", [serial]);
      return res.rows[0];
    }

    // Lock waits are seen through a separate connection that is not in a
    // transaction, so each look is fresh.
    const watcher = new pg.Client({ connectionString: dbUrl });
    await watcher.connect();

    async function waitForBlockedSave(timeoutMs = 15000) {
      const until = Date.now() + timeoutMs;
      while (Date.now() < until) {
        const res = await watcher.query(
          "select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock' and query ilike '%cards%'",
        );
        if (res.rows[0].n > 0) return true;
        await sleep(50);
      }
      return false;
    }

    /**
     * Hold one card, start a settings save, change the held card the way the
     * counter would, then let the save continue.
     */
    async function duringSave(serial, changeSql, changeParams, startSave) {
      await client.query("begin");
      await client.query("select serial from cards where serial = $1 for update", [serial]);
      const saving = startSave();
      const blocked = await waitForBlockedSave();
      await client.query(changeSql, changeParams);
      await client.query("commit");
      const result = await saving;
      return { blocked, result };
    }

    // Stamp card: one more stamp lands while the design is saved.
    const raceShop = await signup("stamps", "race");
    const raceCards = [];
    for (let i = 0; i < 6; i++) raceCards.push(await join(raceShop.slug, "Race Guest " + i));
    for (const card of raceCards) await setStamps(card.serial, 2);
    const versionsBefore = {};
    for (const card of raceCards) versionsBefore[card.serial] = (await cardContent(card.serial)).version;

    // Hold every card of the shop in turn? Hold all of them so the save waits
    // whichever card it reaches first.
    await client.query("begin");
    await client.query(
      "select serial from cards where shop_id = (select shop_id from cards where serial = $1) for update",
      [raceCards[0].serial],
    );
    const savingDesign = saveDesign(raceShop.cookie, { background: "#654321", foreground: "#ffffff", accent: "#111111" });
    const blockedStamp = await waitForBlockedSave();
    await client.query(
      "update cards set content = jsonb_set(content, '{stamps}', to_jsonb((content->>'stamps')::int + 1)), version = version + 1 where serial = any($1::text[])",
      [raceCards.map((c) => c.serial)],
    );
    await client.query("commit");
    const designResult = await savingDesign;
    check("the settings save waited for the held cards", blockedStamp);
    check("the design save finished", designResult.status === 200, "status " + designResult.status);
    let kept = 0;
    let recoloured = 0;
    let bumped = 0;
    for (const card of raceCards) {
      const row = await cardContent(card.serial);
      if (row.content.stamps === 3) kept += 1;
      if (String(row.content.colors?.background).toLowerCase() === "#654321") recoloured += 1;
      if (row.version > versionsBefore[card.serial] + 1) bumped += 1;
    }
    check("a stamp made during a settings save is kept on every card", kept === raceCards.length, kept + " of " + raceCards.length);
    check("the settings still reach every card after the wait", recoloured === raceCards.length, recoloured + " of " + raceCards.length);
    check("every card version moves on for the stamp and the save", bumped === raceCards.length, bumped + " of " + raceCards.length);

    // held: skipped while prepaid is off for the UK trial.
    const heldProbe = await signup("prepaid", "heldprobe");
    if (!heldProbe.slug) {
      skip("held prepaid race", "prepaid is off, so no new prepaid shop can be made");
    } else {
      // Prepaid card: a top-up lands while settings are saved.
      const prepaidShop = await signup("prepaid", "prepaid");
      const prepaidCard = await join(prepaidShop.slug, "Prepaid Guest");
      await wallet(prepaidShop.cookie, prepaidCard.serial, "topup", "10.00");
      const prepaidBefore = (await cardContent(prepaidCard.serial)).content.balanceCents;
      const topup = await duringSave(
        prepaidCard.serial,
        "update cards set content = jsonb_set(content, '{balanceCents}', to_jsonb(coalesce((content->>'balanceCents')::int, 0) + 2500)), version = version + 1 where serial = $1",
        [prepaidCard.serial],
        () => saveShop(prepaidShop.cookie, { reward: "Prepaid club", bonusPercent: 20 }),
      );
      const prepaidAfter = (await cardContent(prepaidCard.serial)).content;
      check("the settings save waited for the held prepaid card", topup.blocked);
      check(
        "a top-up made during a settings save is kept",
        prepaidAfter.balanceCents === prepaidBefore + 2500,
        "before " + prepaidBefore + ", after " + prepaidAfter.balanceCents,
      );
      check("the new top-up bonus reaches the prepaid card", prepaidAfter.bonusPercent === 20, "bonus " + prepaidAfter.bonusPercent);

    }
    // Pack card: a used visit lands while the pack size is made smaller.
    const racePack = await signup("pack", "racepack");
    const racePackCard = await join(racePack.slug, "Race Pack Guest");
    await wallet(racePack.cookie, racePackCard.serial, "sellpack");
    const visit = await duringSave(
      racePackCard.serial,
      "update cards set content = jsonb_set(content, '{visitsLeft}', to_jsonb((content->>'visitsLeft')::int - 1)), version = version + 1 where serial = $1",
      [racePackCard.serial],
      () => saveShop(racePack.cookie, { packVisits: 3 }),
    );
    const packRaceAfter = (await cardContent(racePackCard.serial)).content;
    check("the settings save waited for the held pack card", visit.blocked);
    check("a pack visit used during a settings save is counted", packRaceAfter.visitsLeft === 9, "left " + packRaceAfter.visitsLeft);

    // The same changes through the real counter, run together with a save.
    // Each card ends with the value it had plus every action the counter
    // accepted, read back from the card after each round.
    async function clearCooldown(cards) {
      for (const card of cards) {
        await fetch(base + "/api/demo/cooldown", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ serial: card.serial }),
        });
      }
    }

    async function liveRace(label, shop, cards, act, value) {
      const expected = {};
      for (const card of cards) expected[card.serial] = value((await cardContent(card.serial)).content);
      let accepted = 0;
      for (let round = 0; round < 3; round++) {
        const saving = saveDesign(shop.cookie, {
          background: round % 2 ? "#222222" : "#333333",
          foreground: "#ffffff",
          accent: "#444444",
        });
        const results = await Promise.all(cards.map((card) => act(card)));
        await saving;
        // Actions the counter accepted are counted from the card as it is now.
        // A save that overwrote one leaves the card behind this count.
        for (let i = 0; i < cards.length; i++) {
          if (results[i].status === 200 && !results[i].body.error) {
            accepted += 1;
            expected[cards[i].serial] += results[i].delta;
          }
        }
        await clearCooldown(cards);
      }
      let matched = 0;
      const seen = [];
      for (const card of cards) {
        const now = value((await cardContent(card.serial)).content);
        seen.push(now + "/" + expected[card.serial]);
        if (now === expected[card.serial]) matched += 1;
      }
      check(
        label,
        matched === cards.length && accepted > 0,
        matched + " of " + cards.length + " cards match, " + accepted + " actions accepted (" + seen.join(" ") + ")",
      );
    }

    const liveShop = await signup("stamps", "live");
    // Without the halfway gift every accepted stamp adds exactly one.
    const giftOff = await saveShop(liveShop.cookie, {}, ["halfwayGift"]);
    check("the halfway gift is turned off for the counter race", giftOff.saved, "status " + giftOff.status);
    const liveCards = [];
    for (let i = 0; i < 8; i++) liveCards.push(await join(liveShop.slug, "Live Guest " + i));
    for (const card of liveCards) await setStamps(card.serial, 1);
    await liveRace(
      "counter stamps sent together with settings saves are all kept",
      liveShop,
      liveCards,
      async (card) => {
        const code = await codeFor(card.serial, card.token);
        const r = await stampCard(liveShop.cookie, card.memberCode, String(code.code ?? ""));
        return { ...r, delta: 1 };
      },
      (content) => content.stamps,
    );

    // live: skipped while prepaid is off for the UK trial.
    const liveProbe = await signup("prepaid", "liveprobe");
    if (!liveProbe.slug) {
      skip("live prepaid race", "prepaid is off, so no new prepaid shop can be made");
    } else {
      // Prepaid top-ups through the counter.
      const livePrepaid = await signup("prepaid", "liveprepaid");
      const noBonus = await saveShop(livePrepaid.cookie, { bonusPercent: 0 });
      check("the top-up bonus is turned off for the counter race", noBonus.saved, "status " + noBonus.status);
      const livePrepaidCards = [];
      for (let i = 0; i < 6; i++) livePrepaidCards.push(await join(livePrepaid.slug, "Live Prepaid Guest"));
      await liveRace(
        "counter top-ups sent together with settings saves are all kept",
        livePrepaid,
        livePrepaidCards,
        // The shop has no top-up bonus, so each accepted top-up adds exactly 5.00.
        async (card) => ({ ...(await wallet(livePrepaid.cookie, card.serial, "topup", "5.00")), delta: 500 }),
        (content) => content.balanceCents ?? 0,
      );

    }
    // Pack visits used through the counter.
    const livePack = await signup("pack", "livepack");
    const livePackCards = [];
    for (let i = 0; i < 6; i++) {
      const card = await join(livePack.slug, "Live Pack Guest");
      await wallet(livePack.cookie, card.serial, "sellpack");
      livePackCards.push(card);
    }
    await liveRace(
      "pack visits used through the counter together with settings saves are all counted",
      livePack,
      livePackCards,
      async (card) => ({ ...(await wallet(livePack.cookie, card.serial, "usevisit")), delta: -1 }),
      (content) => content.visitsLeft ?? 0,
    );

    await watcher.end();
    await client.end();
  }
} catch (error) {
  check("the check ran to the end", false, error instanceof Error ? error.stack : String(error));
}

console.log((failures ? failures + " failure(s)" : "all checks passed") + (skipped ? ", " + skipped + " skipped" : ""));
process.exit(failures ? 1 : 0);
