/**
 * Checks a deployed Kept site:
 *
 *   1. /api/health answers 200 and says the database and signer are ready
 *   2. the home page answers 200
 *   3. the demo join page answers 200
 *
 * Point a scheduler (cron, UptimeRobot, Better Stack) at this script or at
 * /api/health. A failed run exits 1, so the scheduler can alert.
 *
 * Usage: node scripts/check-uptime.mjs [baseUrl]
 *        UPTIME_URL=https://your.site npm run check:uptime
 */
const base = (
  process.argv[2] ||
  process.env.UPTIME_URL ||
  "https://again-loyalty.fly.dev"
).replace(/\/+$/, "");

let failures = 0;
const started = Date.now();

function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

async function get(path) {
  const response = await fetch(`${base}${path}`, {
    headers: { "user-agent": "kept-uptime/1" },
    signal: AbortSignal.timeout(10_000),
  });
  return { response, text: await response.text() };
}

try {
  const health = await get("/api/health");
  let body = {};
  try {
    body = JSON.parse(health.text);
  } catch {
    body = {};
  }

  check("health answers 200", health.response.status === 200, `status ${health.response.status}`);
  check("health says ok", body.ok === true, String(body.ok));
  check("database is ready", body.database === true, String(body.database));
  check(
    "pass signer is ready",
    body.signer === "apple" || body.signer === "dev",
    String(body.signer),
  );

  const home = await get("/");
  check("home page answers 200", home.response.status === 200, `status ${home.response.status}`);

  const join = await get("/join/marlow-coffee");
  check(
    "demo join page answers 200",
    join.response.status === 200,
    `status ${join.response.status}`,
  );

  console.log(`checked ${base} in ${Date.now() - started}ms`);
  console.log(failures === 0 ? "RESULT: the site is up" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The site did not answer: ${error instanceof Error ? error.message : String(error)}`);
  console.error(`URL: ${base}`);
  process.exit(1);
}
