/**
 * Proves shop isolation against a running dev server:
 *
 *   1. two shops are made through the real signup path
 *   2. each shop has a customer card
 *   3. shop A cannot stamp, redeem or scan shop B's card, or its wallet serial
 *   4. shop A's customer list and dashboard do not contain shop B's data
 *   5. each shop can still stamp its own card
 *
 * It adds two test shops on each run. Run it only against a dev server.
 *
 * Usage: node scripts/check-tenancy.mjs [baseUrl]
 *        npm run check:tenancy
 */
const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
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

function cookieFrom(response) {
  const setCookie = response.headers.getSetCookie?.()[0] ?? response.headers.get("set-cookie") ?? "";
  return setCookie.split(";")[0];
}

async function makeShop(label) {
  const email = `tenant+${label}+${stamp}@check.test`;
  const signup = await fetch(`${base}/api/demo/signup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      shopName: `Tenant ${label} ${stamp}`,
      ownerName: `Owner ${label}`,
      email,
      password,
      kind: "stamps",
      reward: `${label} reward ${stamp}`,
    }),
  });
  const shop = await readJson(signup);
  if (!signup.ok || !shop.slug) return { error: shop.error || `signup ${signup.status}` };

  const login = await fetch(`${base}/api/staff/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const cookie = cookieFrom(login);
  if (!login.ok || !cookie.startsWith("kept_session=")) return { error: "login failed" };

  const join = await fetch(`${base}/api/demo/join`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ shop: shop.slug, name: `Guest ${label} ${stamp}` }),
  });
  const card = await readJson(join);
  if (!join.ok || !card.serial) return { error: card.error || `join ${join.status}` };

  return { slug: shop.slug, cookie, card };
}

try {
  const a = await makeShop("A");
  const b = await makeShop("B");
  check("shop A is ready", Boolean(a.slug), a.error || a.slug);
  check("shop B is ready", Boolean(b.slug), b.error || b.slug);
  if (!a.slug || !b.slug) throw new Error("Both shops must exist for the isolation test.");

  const bCodeResponse = await fetch(
    `${base}/api/cards/${b.card.serial}/code?token=${b.card.token}`,
  );
  const bCode = await readJson(bCodeResponse);
  check("shop B has a card code", bCodeResponse.ok && /^\d{6}$/.test(bCode.code), bCode.code);

  const crossStamp = await fetch(`${base}/api/counter/stamp`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: a.cookie },
    body: JSON.stringify({ memberCode: b.card.memberCode, code: bCode.code }),
  });
  const crossStampBody = await readJson(crossStamp);
  check(
    "shop A cannot stamp shop B's card",
    crossStamp.status === 422 && /No card .* in this shop/i.test(crossStampBody.error ?? ""),
    crossStampBody.error || `status ${crossStamp.status}`,
  );

  const crossRedeem = await fetch(`${base}/api/counter/redeem`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: a.cookie },
    body: JSON.stringify({ serial: b.card.serial }),
  });
  const crossRedeemBody = await readJson(crossRedeem);
  check(
    "shop A cannot redeem shop B's card",
    crossRedeem.status === 422 && Boolean(crossRedeemBody.error),
    crossRedeemBody.error || `status ${crossRedeem.status}`,
  );

  const crossScan = await fetch(`${base}/api/counter/scan`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: a.cookie },
    body: JSON.stringify({ url: `${base}/card/${b.card.serial}/${b.card.token}` }),
  });
  const crossScanBody = await readJson(crossScan);
  check(
    "shop A cannot scan shop B's card",
    crossScan.status === 422 && Boolean(crossScanBody.error),
    crossScanBody.error || `status ${crossScan.status}`,
  );

  const crossSerial = await fetch(`${base}/api/counter/scan`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: a.cookie },
    body: JSON.stringify({ scan: b.card.serial }),
  });
  const crossSerialBody = await readJson(crossSerial);
  check(
    "shop A cannot scan shop B's wallet serial",
    crossSerial.status === 422 && crossSerialBody.error === "We can't find that card at this shop. Check it's the right card.",
    crossSerialBody.error || `status ${crossSerial.status}`,
  );

  const list = await fetch(`${base}/counter/customers`, { headers: { cookie: a.cookie } });
  const listHtml = await list.text();
  check(
    "shop A's customer list hides shop B",
    list.ok &&
      !listHtml.includes(b.card.memberCode) &&
      !listHtml.includes(`Guest B ${stamp}`) &&
      !listHtml.includes(b.card.serial),
    `status ${list.status}`,
  );

  const dashboard = await fetch(`${base}/api/counter/dashboard?days=7`, {
    headers: { cookie: a.cookie },
  });
  const dashboardBody = await readJson(dashboard);
  const dashboardText = JSON.stringify(dashboardBody);
  check(
    "shop A's dashboard hides shop B",
    dashboard.ok &&
      !dashboardText.includes(b.card.memberCode) &&
      !dashboardText.includes(`Guest B ${stamp}`) &&
      !dashboardText.includes(b.card.serial),
    `status ${dashboard.status}`,
  );

  // A failed cross-shop stamp must not start B's three-hour window. If it did,
  // shop B's own scan below would be refused.
  await fetch(`${base}/api/demo/cooldown`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ serial: b.card.serial }),
  });
  const bScan = await fetch(`${base}/api/counter/scan`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: b.cookie },
    body: JSON.stringify({ url: `${base}/card/${b.card.serial}/${b.card.token}` }),
  });
  const bScanBody = await readJson(bScan);
  check(
    "shop B can still stamp its own card",
    bScan.status === 200 && !bScanBody.error,
    bScanBody.error || `status ${bScan.status}`,
  );

  await fetch(`${base}/api/demo/cooldown`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ serial: a.card.serial }),
  });
  const aScan = await fetch(`${base}/api/counter/scan`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: a.cookie },
    body: JSON.stringify({ url: `${base}/card/${a.card.serial}/${a.card.token}` }),
  });
  const aScanBody = await readJson(aScan);
  check(
    "shop A can stamp its own card",
    aScan.status === 200 && !aScanBody.error,
    aScanBody.error || `status ${aScan.status}`,
  );

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The check could not run: ${error instanceof Error ? error.message : String(error)}`);
  console.error(`Is the dev server running at ${base}?`);
  process.exit(1);
}
