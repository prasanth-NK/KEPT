/**
 * Checks the coupon card against a running dev server:
 *
 *   1. a customer joins the coupon shop and gets a coupon card
 *   2. the joined page, member page and pass show the offer, not stamps
 *   3. the coupon staff can use it once
 *   4. the same code cannot use it again
 *   5. an expired coupon is refused
 *   6. the coupon shop dashboard counts the use
 *
 * Usage: node scripts/check-coupon.mjs [baseUrl]
 *        npm run check:coupon
 */
import JSZip from "jszip";

const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const email = process.env.DEMO_COUPON_EMAIL || "maya+coupon@marlow.test";
const password = process.env.DEMO_STAFF_PASSWORD || "stamps1234";
const shopSlug = "marlow-coupon";
const offer = "20% off your first loaf";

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

async function join(name, marketingOptIn = false) {
  const response = await fetch(`${base}/api/demo/join`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, shop: shopSlug, marketingOptIn }),
  });
  return { status: response.status, body: await readJson(response) };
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
  const first = await join("Coupon Guest", true);
  check("customer joins the coupon shop", first.status === 200 && Boolean(first.body.serial), `status ${first.status}`);
  check("the new card is a coupon", first.body.kind === "coupon", first.body.kind ?? "no kind");
  if (!first.body.serial || !first.body.token) throw new Error("The coupon join returned no card token.");

  const before = await passFor(first.body.serial, first.body.token);
  check("the coupon pass builds", before.status === 200 && Boolean(before.pass), `status ${before.status}`);
  check(
    "the pass header says COUPON and Ready",
    before.pass?.storeCard?.headerFields?.[0]?.label === "COUPON" &&
      before.pass?.storeCard?.headerFields?.[0]?.value === "Ready",
    `${before.pass?.storeCard?.headerFields?.[0]?.label} ${before.pass?.storeCard?.headerFields?.[0]?.value}`,
  );
  check(
    "the pass shows the offer",
    before.pass?.storeCard?.secondaryFields?.some((field) => field.value === offer),
    before.pass?.storeCard?.secondaryFields?.map((field) => field.value).join(" / "),
  );
  check(
    "the pass describes a coupon card",
    /coupon card$/i.test(before.pass?.description ?? ""),
    before.pass?.description ?? "missing",
  );

  const joinedPage = await fetch(
    `${base}/join/${shopSlug}/joined/${first.body.serial}/${first.body.token}`,
  );
  const joinedHtml = await joinedPage.text();
  check("the joined page shows the coupon", joinedPage.ok && joinedHtml.includes("Your coupon"));
  check("the joined page shows the offer", joinedHtml.includes(offer));

  const memberPage = await fetch(`${base}/card/${first.body.serial}/${first.body.token}`);
  const memberHtml = await memberPage.text();
  check("the member page shows the coupon", memberPage.ok && /Coupon/.test(memberHtml) && memberHtml.includes(offer));
  check("the member page shows Ready", memberHtml.includes("Ready"));

  const login = await fetch(`${base}/api/staff/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const setCookie = login.headers.getSetCookie?.()[0] ?? login.headers.get("set-cookie") ?? "";
  const cookie = setCookie.split(";")[0];
  check("coupon staff signs in", login.ok && cookie.startsWith("kept_session="), `status ${login.status}`);

  const shopPage = await fetch(`${base}/counter/shop`, { headers: { cookie } });
  const shopHtml = await shopPage.text();
  check(
    "the shop page offers coupon settings",
    shopPage.ok && shopHtml.includes("Coupon card") && shopHtml.includes("Coupon details") && shopHtml.includes("Valid for, days"),
  );
  check("the coupon shop page hides stamp settings", !shopHtml.includes("Stamps for a reward"));

  const counterPage = await fetch(`${base}/counter`, { headers: { cookie } });
  const counterHtml = await counterPage.text();
  check("the counter says Use a coupon", counterPage.ok && counterHtml.includes("Use a coupon"));
  check("the coupon counter hides Add a stamp", !counterHtml.includes("Add a stamp"));

  const customersPage = await fetch(`${base}/counter/customers`, { headers: { cookie } });
  const customersHtml = await customersPage.text();
  check("the customer list names the kind", customersPage.ok && customersHtml.includes("Coupon"));

  const firstCode = await readCode(first.body.serial, first.body.token);
  check(
    "the coupon card gives a 6-digit code",
    firstCode.status === 200 && /^\d{6}$/.test(firstCode.body.code ?? ""),
    `code ${firstCode.body.code}`,
  );

  const stamp = await fetch(`${base}/api/counter/stamp`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ memberCode: first.body.memberCode, code: firstCode.body.code }),
  });
  const stamped = await readJson(stamp);
  check(
    "the counter uses the coupon",
    stamp.status === 200 && !stamped.error && stamped.member?.kind === "coupon" && stamped.member?.used === true,
    stamped.error || `used ${stamped.member?.used}`,
  );
  check("the counter says it cannot be used again", /cannot be used again/i.test(stamped.note ?? ""), stamped.note ?? "no note");

  const usedPage = await fetch(`${base}/card/${first.body.serial}/${first.body.token}`);
  const usedHtml = await usedPage.text();
  check(
    "a used coupon can still ask for a rating",
    usedPage.ok && /Rate it in 20 seconds/.test(usedHtml),
  );

  const after = await passFor(first.body.serial, first.body.token);
  check(
    "the pass changes to Used",
    after.pass?.storeCard?.primaryFields?.[0]?.value === "Used",
    after.pass?.storeCard?.primaryFields?.[0]?.value ?? "missing",
  );

  const replay = await fetch(`${base}/api/counter/stamp`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ memberCode: first.body.memberCode, code: firstCode.body.code }),
  });
  const replayed = await readJson(replay);
  check(
    "a used coupon is refused",
    Boolean(replayed.error) && /already used/i.test(replayed.error),
    replayed.error || "no error",
  );
  check("the replay does not use it twice", replayed.member?.used === true);

  const dashboard = await fetch(`${base}/api/counter/dashboard?days=30`, { headers: { cookie } });
  const data = await readJson(dashboard);
  check(
    "the coupon dashboard counts the use",
    dashboard.ok && (data.visits ?? 0) >= 1 && (data.rewards ?? 0) >= 1,
    `visits ${data.visits ?? "?"} · rewards ${data.rewards ?? "?"}`,
  );
  check(
    "the coupon dashboard counts the new card",
    (data.newCards ?? 0) >= 1 && (data.totalCards ?? 0) >= 1,
    `new ${data.newCards ?? "?"} · total ${data.totalCards ?? "?"}`,
  );

  const expiredCard = await join("Expired Guest");
  check("a second coupon joins", expiredCard.status === 200 && expiredCard.body.kind === "coupon");
  const expire = await fetch(`${base}/api/demo/coupon-expire`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ serial: expiredCard.body.serial }),
  });
  check("dev can expire a coupon", expire.ok, `status ${expire.status}`);

  const expiredPass = await passFor(expiredCard.body.serial, expiredCard.body.token);
  check(
    "the expired pass says Expired",
    expiredPass.pass?.storeCard?.primaryFields?.[0]?.value === "Expired",
    expiredPass.pass?.storeCard?.primaryFields?.[0]?.value ?? "missing",
  );

  const expiredCode = await readCode(expiredCard.body.serial, expiredCard.body.token);
  const expiredUse = await fetch(`${base}/api/counter/stamp`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ memberCode: expiredCard.body.memberCode, code: expiredCode.body.code }),
  });
  const expiredResult = await readJson(expiredUse);
  check(
    "the counter refuses an expired coupon",
    Boolean(expiredResult.error) && /expired/i.test(expiredResult.error),
    expiredResult.error || "no error",
  );
  check("the expired coupon stays unused", expiredResult.member?.used === false);

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The check could not run: ${error instanceof Error ? error.message : String(error)}`);
  console.error(`Is the server running at ${base}?`);
  process.exit(1);
}
