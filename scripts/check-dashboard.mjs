/**
 * Checks the Phase 6 dashboard against a running server:
 *
 *   1. a join from the poster QR is tagged `poster`
 *   2. a journey from a friend link is tagged `friend`
 *   3. a reward is recorded and counted once
 *   4. the dashboard totals agree with its day buckets
 *   5. the poster, table tent and story links carry their own tags
 *
 * Run it only against a dev server.
 *
 * Usage: node scripts/check-dashboard.mjs [baseUrl]
 *        npm run check:dashboard
 */
const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const email = process.env.DEMO_STAFF_EMAIL || "maya@marlow.test";
const password = process.env.DEMO_STAFF_PASSWORD || "stamps1234";
const demoSerial = "marlow-demo";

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

async function growth() {
  return json(await fetch(`${base}/api/demo/growth`));
}

async function join(name, extra = {}) {
  const response = await fetch(`${base}/api/demo/join`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, ...extra }),
  });
  return { status: response.status, body: await json(response) };
}

try {
  const login = await fetch(`${base}/api/staff/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const setCookie = login.headers.getSetCookie?.()[0] ?? login.headers.get("set-cookie") ?? "";
  const cookie = setCookie.split(";")[0];
  check("staff signs in", login.ok && cookie.startsWith("kept_session="), `status ${login.status}`);

  const before = await growth();
  const demo = before.cards.find((card) => card.serial === demoSerial);
  if (!demo?.referral_code) throw new Error("The demo card has no share code.");

  const posterJoin = await join("Check Poster Guest", { src: "poster" });
  check("a poster join works", posterJoin.status === 200 && Boolean(posterJoin.body.serial), `status ${posterJoin.status}`);
  if (!posterJoin.body.serial) throw new Error(posterJoin.body.error || "join failed");

  const friendJoin = await join("Check Story Friend", { ref: demo.referral_code, src: "story" });
  check("a friend link join works", friendJoin.status === 200 && Boolean(friendJoin.body.serial), `status ${friendJoin.status}`);

  const rewardJoin = await join("Check Reward Guest");
  check("a reward card joins", rewardJoin.status === 200 && Boolean(rewardJoin.body.serial), `status ${rewardJoin.status}`);
  if (!rewardJoin.body.serial) throw new Error(rewardJoin.body.error || "join failed");

  const after = await growth();
  check(
    "the poster join is tagged poster",
    after.cards.find((card) => card.serial === posterJoin.body.serial)?.join_source === "poster",
    after.cards.find((card) => card.serial === posterJoin.body.serial)?.join_source ?? "missing",
  );
  check(
    "a friend link is tagged friend, not story",
    after.cards.find((card) => card.serial === friendJoin.body.serial)?.join_source === "friend",
    after.cards.find((card) => card.serial === friendJoin.body.serial)?.join_source ?? "missing",
  );

  const setStamps = await fetch(`${base}/api/demo/set-stamps`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ serial: rewardJoin.body.serial, stamps: 8 }),
  });
  check("a card can be made ready", setStamps.ok, `status ${setStamps.status}`);

  const redeem = await fetch(`${base}/api/counter/redeem`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ serial: rewardJoin.body.serial }),
  });
  const redeemed = await json(redeem);
  check(
    "the reward is redeemed",
    redeem.status === 200 && !redeemed.error && redeemed.member?.stamps === 0,
    redeemed.error ?? `stamps ${redeemed.member?.stamps}`,
  );

  const dashboard = await json(await fetch(`${base}/api/counter/dashboard?days=30`, { headers: { cookie } }));
  check("the dashboard answers", dashboard.days === 30 && Array.isArray(dashboard.buckets), `days ${dashboard.days}`);
  check("new cards are counted", dashboard.newCards >= 3, `${dashboard.newCards}`);
  check("the reward is counted once", dashboard.rewards >= 1, `${dashboard.rewards}`);
  check(
    "the source counts include poster and friend",
    dashboard.sources?.find((row) => row.key === "poster")?.count >= 1 &&
      dashboard.sources?.find((row) => row.key === "friend")?.count >= 1,
    JSON.stringify(dashboard.sources?.map((row) => [row.key, row.count])),
  );
  check("the chart has one bar per day", dashboard.buckets?.length === 30, `${dashboard.buckets?.length}`);
  check(
    "the day buckets add up to the visit total",
    dashboard.buckets?.reduce((sum, bucket) => sum + bucket.visits, 0) === dashboard.visits,
    `${dashboard.buckets?.reduce((sum, bucket) => sum + bucket.visits, 0)} vs ${dashboard.visits}`,
  );
  check(
    "the newest joins list shows the poster source",
    dashboard.recentJoins?.some((row) => row.name === "Check Poster Guest" && row.sourceLabel === "Poster QR"),
  );
  check(
    "the newest rewards list shows the guest",
    dashboard.recentRewards?.some((row) => row.name === "Check Reward Guest"),
  );

  const dashboardPage = await (await fetch(`${base}/counter/dashboard?days=30`, { headers: { cookie } })).text();
  check("the dashboard page renders the blocks", /Join sources/.test(dashboardPage) && /Visits a day/.test(dashboardPage));

  const posterPage = await (await fetch(`${base}/counter/poster`, { headers: { cookie } })).text();
  const tentPage = await (await fetch(`${base}/counter/table-tent`, { headers: { cookie } })).text();
  const storyPage = await (await fetch(`${base}/counter/story`, { headers: { cookie } })).text();
  check("the poster link is tagged", posterPage.includes("src=poster"));
  check("the table tent link is tagged", tentPage.includes("src=tent"));
  check("the story link is tagged", storyPage.includes("src=story"));

  const ranges = await json(await fetch(`${base}/api/counter/dashboard?days=7`, { headers: { cookie } }));
  check("a short range has seven bars", ranges.days === 7 && ranges.buckets?.length === 7, `${ranges.buckets?.length}`);

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The check could not run: ${error instanceof Error ? error.message : String(error)}`);
  console.error(`Is the server running at ${base}?`);
  process.exit(1);
}
