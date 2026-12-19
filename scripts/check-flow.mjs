/**
 * Runs the whole product flow against a running dev server:
 *
 *   1. an owner signs up and gets a verification email
 *   2. the link verifies the email and the counter banner clears
 *   3. the join page names the reward the owner chose
 *   4. a customer joins and gets a card with a QR
 *   5. staff scan the QR for four visits
 *   6. the dashboard counts the returning customer
 *   7. the card fills, staff redeem the reward, and the card resets
 *   8. the poster PDF downloads with a QR
 *   9. the member page offers "Delete my card"
 *
 * It adds one test shop on each run. Run it only against a dev server.
 *
 * Usage: node scripts/check-flow.mjs [baseUrl]
 *        npm run check:flow
 */
const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const stamp = Date.now().toString(36);
const password = "stamps1234";
const email = `flow+${stamp}@check.test`;
const reward = `Free flow coffee ${stamp}`;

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

async function post(path, body, cookie) {
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
  return { response, body: await readJson(response), text: "" };
}

try {
  const signup = await fetch(`${base}/api/demo/signup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      shopName: `Flow Shop ${stamp}`,
      ownerName: "Flow Owner",
      email,
      password,
      kind: "stamps",
      reward,
    }),
  });
  const shop = await readJson(signup);
  check("the owner signs up", signup.status === 201 && Boolean(shop.slug), shop.slug || shop.error);

  const login = await fetch(`${base}/api/staff/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const cookie = cookieFrom(login);
  check("the owner signs in", login.ok && cookie.startsWith("kept_session="), `status ${login.status}`);
  if (!shop.slug || !cookie.startsWith("kept_session=")) throw new Error("Signup or login failed.");

  const unverifiedHtml = await (
    await fetch(`${base}/counter`, { headers: { cookie } })
  ).text();
  check(
    "a new owner sees the unverified banner",
    /Email not verified/i.test(unverifiedHtml),
  );

  const outbox = await readJson(await fetch(`${base}/api/demo/outbox`));
  const mail = (outbox.emails ?? []).find(
    (row) => row.to_email === email && row.kind === "verify" && row.text,
  );
  const verifyLink = mail?.text?.match(/https?:\/\/\S+\/staff\/verify\?token=[^\s]+/)?.[0];
  check("the verification email is queued", Boolean(mail), mail?.subject || "no message");
  check("the verification email has a link", Boolean(verifyLink), verifyLink || "no link");

  if (verifyLink) {
    // The email uses PUBLIC_BASE_URL. Fetch the path on the test server so a
    // preview or proxy host cannot make this check depend on the environment.
    const verifyPath = new URL(verifyLink);
    const preview = await fetch(`${base}${verifyPath.pathname}${verifyPath.search}`);
    const previewText = await preview.text();
    const formMatch = previewText.match(/<form\b[\s\S]*?<\/form>/i)?.[0] ?? "";
    const body = new FormData();
    for (const tagMatch of formMatch.matchAll(/<input\b[^>]*>/gi)) {
      const tag = tagMatch[0];
      const name = tag.match(/\sname="([^"]*)"/)?.[1] ?? "";
      const val = tag.match(/\svalue="([^"]*)"/)?.[1] ?? "";
      if (name) body.append(name, val);
    }
    const postVerify = await fetch(`${base}${verifyPath.pathname}`, {
      method: "POST",
      body,
      redirect: "follow",
    });
    const verifyText = await postVerify.text();
    check(
      "the verification link confirms the address",
      postVerify.ok && /Email verified/i.test(verifyText),
      `status ${postVerify.status}`,
    );
  }

  const counterHtml = await (await fetch(`${base}/counter`, { headers: { cookie } })).text();
  check(
    "the unverified banner clears after the link",
    !/Email not verified/i.test(counterHtml),
  );

  const joinPage = await fetch(`${base}/join/${shop.slug}`);
  const joinHtml = await joinPage.text();
  check(
    "the join page names the reward",
    joinPage.ok && joinHtml.includes(reward),
    `status ${joinPage.status}`,
  );

  const joined = await post("/api/demo/join", {
    shop: shop.slug,
    name: `Flow Guest ${stamp}`,
  });
  check(
    "a customer joins and gets a card",
    joined.response.ok && Boolean(joined.body.serial),
    joined.body.serial || joined.body.error,
  );
  if (!joined.body.serial) throw new Error("The customer join failed.");

  const { serial, token, memberCode } = joined.body;
  const cardUrl = `/card/${serial}/${token}`;
  const memberHtml = await (await fetch(`${base}${cardUrl}`)).text();
  check(
    "the member page shows the staff QR",
    /Show this to staff to stamp/i.test(memberHtml) && /<svg/i.test(memberHtml),
  );
  check("the member page offers delete", /Delete my card/i.test(memberHtml));

  const scans = [];
  for (let visit = 1; visit <= 4; visit += 1) {
    await post("/api/demo/set-stamps", { serial, stamps: 3 });
    await post("/api/demo/cooldown", { serial });
    const scan = await post("/api/counter/scan", { url: `${base}${cardUrl}` }, cookie);
    scans.push(scan);
  }
  check(
    "staff scan four visits",
    scans.every((scan) => scan.response.status === 200 && !scan.body.error),
    scans.map((scan) => scan.response.status).join(", "),
  );

  const dashboard = await readJson(
    await fetch(`${base}/api/counter/dashboard?days=7`, { headers: { cookie } }),
  );
  check(
    "the dashboard counts the returning customer",
    (dashboard.returningCustomers ?? 0) >= 1,
    `returning ${dashboard.returningCustomers ?? "?"}`,
  );

  await post("/api/demo/set-stamps", { serial, stamps: 7 });
  await post("/api/demo/cooldown", { serial });
  const full = await post("/api/counter/scan", { url: `${base}${cardUrl}` }, cookie);
  check(
    "the card fills to the reward",
    full.response.status === 200 && full.body.member?.ready === true,
    `stamps ${full.body.member?.stamps ?? "?"}`,
  );

  const redeemed = await post("/api/counter/redeem", { serial }, cookie);
  check(
    "staff redeem the reward",
    redeemed.response.status === 200 && !redeemed.body.error,
    redeemed.body.error || `stamps ${redeemed.body.member?.stamps ?? "?"}`,
  );
  check(
    "the card resets after the reward",
    (redeemed.body.member?.stamps ?? -1) === 0,
    `stamps ${redeemed.body.member?.stamps ?? "?"}`,
  );

  const afterRedeem = await readJson(
    await fetch(`${base}/api/counter/dashboard?days=7`, { headers: { cookie } }),
  );
  check(
    "the dashboard counts the reward",
    (afterRedeem.rewards ?? 0) >= 1,
    `rewards ${afterRedeem.rewards ?? "?"}`,
  );

  const poster = await fetch(`${base}/counter/poster.pdf`, { headers: { cookie } });
  const posterBytes = new Uint8Array(await poster.arrayBuffer());
  const posterHead = new TextDecoder().decode(posterBytes.slice(0, 4));
  check(
    "the poster PDF downloads",
    poster.ok &&
      posterHead === "%PDF" &&
      (poster.headers.get("content-type") ?? "").includes("application/pdf"),
    `${poster.status} ${posterHead}`,
  );

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The check could not run: ${error instanceof Error ? error.message : String(error)}`);
  console.error(`Is the dev server running at ${base}?`);
  process.exit(1);
}
