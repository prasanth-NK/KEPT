/**
 * Checks the points card against a running dev server:
 *
 *   1. a customer joins the points shop and gets a points card
 *   2. the join, joined, member and pass views show points, not stamps
 *   3. three staff visits add 25 points each
 *   4. a reward costs 60 points and keeps the remaining 15
 *   5. a second redeem is refused
 *   6. the dashboard counts the visits and the reward
 *
 * Usage: node scripts/check-points.mjs [baseUrl]
 *        npm run check:points
 */
import JSZip from "jszip";

const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const email = process.env.DEMO_POINTS_EMAIL || "maya+points@marlow.test";
const password = process.env.DEMO_STAFF_PASSWORD || "stamps1234";
const shopSlug = "marlow-points";
const reward = "A free cinnamon bun";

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

async function passFor(serial, token) {
  const query = token ? `?token=${encodeURIComponent(token)}` : "";
  const response = await fetch(`${base}/api/passes/${serial}${query}`);
  if (!response.ok) return { status: response.status, pass: null };
  const zip = await JSZip.loadAsync(await response.arrayBuffer());
  const file = zip.file("pass.json");
  return { status: response.status, pass: file ? JSON.parse(await file.async("string")) : null };
}

async function readCode(serial, token) {
  const response = await fetch(`${base}/api/cards/${serial}/code?token=${encodeURIComponent(token)}`);
  return { status: response.status, body: await readJson(response) };
}

try {
  const joined = await fetch(`${base}/api/demo/join`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Points Guest", shop: shopSlug }),
  });
  const card = await readJson(joined);
  check("customer joins the points shop", joined.status === 200 && Boolean(card.serial), `status ${joined.status}`);
  check("the new card is a points card", card.kind === "points", card.kind ?? "no kind");
  if (!card.serial || !card.token) throw new Error("The points join returned no card token.");

  const faceResponse = await fetch(`${base}/api/demo/face?serial=${encodeURIComponent(card.serial)}`);
  const face = await readJson(faceResponse);
  check(
    "the points face starts at 0 of 60",
    face.kind === "points" && face.value === "0" && face.target === "of 60" && face.unit === "points",
    `${face.value} ${face.target} ${face.unit}`,
  );
  check("the points face says 25 each visit", face.actionLabel === "Add 25 points", face.actionLabel);

  const before = await passFor(card.serial, card.token);
  check("the points pass builds", before.status === 200 && Boolean(before.pass), `status ${before.status}`);
  check(
    "the pass describes a points card",
    /points card$/i.test(before.pass?.description ?? ""),
    before.pass?.description ?? "missing",
  );
  check(
    "the pass shows 0 of 60 points",
    before.pass?.storeCard?.primaryFields?.[0]?.label === "POINTS" &&
      before.pass?.storeCard?.primaryFields?.[0]?.value === "0 of 60",
    `${before.pass?.storeCard?.primaryFields?.[0]?.label} ${before.pass?.storeCard?.primaryFields?.[0]?.value}`,
  );
  check(
    "the pass shows the reward",
    before.pass?.storeCard?.secondaryFields?.some((field) => field.value === reward),
    before.pass?.storeCard?.secondaryFields?.map((field) => field.value).join(" / "),
  );

  const joinPage = await fetch(`${base}/join/${shopSlug}`);
  const joinHtml = await joinPage.text();
  check("the join page says points card", joinPage.ok && joinHtml.includes("Get your points card"));
  check("the join page shows the reward", joinHtml.includes(reward));

  const joinedPage = await fetch(`${base}/join/${shopSlug}/joined/${card.serial}/${card.token}`);
  const joinedHtml = await joinedPage.text();
  check("the joined page shows points", joinedPage.ok && joinedHtml.includes("Your points"));

  const login = await fetch(`${base}/api/staff/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const setCookie = login.headers.getSetCookie?.()[0] ?? login.headers.get("set-cookie") ?? "";
  const cookie = setCookie.split(";")[0];
  check("points staff signs in", login.ok && cookie.startsWith("kept_session="), `status ${login.status}`);

  const shopPage = await fetch(`${base}/counter/shop`, { headers: { cookie } });
  const shopHtml = await shopPage.text();
  check(
    "the shop page offers points settings",
    shopPage.ok && shopHtml.includes("Points for each visit") && shopHtml.includes("Points for a reward"),
  );
  check("the points shop page hides stamp settings", !shopHtml.includes("Stamps for a reward"));

  const counterPage = await fetch(`${base}/counter`, { headers: { cookie } });
  const counterHtml = await counterPage.text();
  check("the counter says Add points", counterPage.ok && counterHtml.includes("Add points"));
  check("the points counter hides Add a stamp", !counterHtml.includes("Add a stamp"));

  const customersPage = await fetch(`${base}/counter/customers`, { headers: { cookie } });
  const customersHtml = await customersPage.text();
  check("the customer list names points", customersPage.ok && customersHtml.includes("Points"));

  const staffVisit = async (code) => {
    const response = await fetch(`${base}/api/counter/stamp`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ memberCode: card.memberCode, code }),
    });
    return { status: response.status, body: await readJson(response) };
  };

  for (let visit = 1; visit <= 3; visit += 1) {
    if (visit > 1) {
      const clear = await fetch(`${base}/api/demo/cooldown`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ serial: card.serial }),
      });
      check(`the visit ${visit} cooldown clears`, clear.ok, `status ${clear.status}`);
    }

    const code = await readCode(card.serial, card.token);
    const used = await staffVisit(code.body.code);
    const expected = String(visit * 25);
    check(
      `visit ${visit} adds 25 points`,
      used.status === 200 && !used.body.error && used.body.member?.face?.value === expected,
      used.body.error || `${used.body.member?.face?.value} points`,
    );
  }

  const readyPass = await passFor(card.serial, card.token);
  check(
    "the pass is ready at 75 of 60",
    readyPass.pass?.storeCard?.headerFields?.[0]?.value === "Reward ready" &&
      readyPass.pass?.storeCard?.primaryFields?.[0]?.value === "75 of 60",
    `${readyPass.pass?.storeCard?.headerFields?.[0]?.value} · ${readyPass.pass?.storeCard?.primaryFields?.[0]?.value}`,
  );

  const redeem = await fetch(`${base}/api/counter/redeem`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ serial: card.serial }),
  });
  const redeemed = await readJson(redeem);
  check(
    "the reward takes 60 points and keeps 15",
    redeem.status === 200 && !redeemed.error && redeemed.member?.face?.value === "15",
    redeemed.error || `${redeemed.member?.face?.value} points left`,
  );
  check("the counter names the points left", /15 points are still/i.test(redeemed.note ?? ""), redeemed.note ?? "no note");

  const after = await passFor(card.serial, card.token);
  check(
    "the pass shows 15 of 60 after the reward",
    after.pass?.storeCard?.primaryFields?.[0]?.value === "15 of 60",
    after.pass?.storeCard?.primaryFields?.[0]?.value ?? "missing",
  );

  const second = await fetch(`${base}/api/counter/redeem`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ serial: card.serial }),
  });
  const secondBody = await readJson(second);
  check(
    "a card with 15 points cannot redeem again",
    second.status === 422 && /enough points/i.test(secondBody.error ?? ""),
    secondBody.error || "no error",
  );

  const dashboard = await fetch(`${base}/api/counter/dashboard?days=30`, { headers: { cookie } });
  const data = await readJson(dashboard);
  check(
    "the points dashboard counts the visits and the reward",
    dashboard.ok && (data.visits ?? 0) >= 3 && (data.rewards ?? 0) >= 1,
    `visits ${data.visits ?? "?"} · rewards ${data.rewards ?? "?"}`,
  );
  check(
    "the points dashboard counts the new card",
    (data.newCards ?? 0) >= 1 && (data.totalCards ?? 0) >= 1,
    `new ${data.newCards ?? "?"} · total ${data.totalCards ?? "?"}`,
  );

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The check could not run: ${error instanceof Error ? error.message : String(error)}`);
  console.error(`Is the server running at ${base}?`);
  process.exit(1);
}
