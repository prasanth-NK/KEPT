/**
 * Checks the free-visit meter against a running dev server:
 *
 *   1. a new shop starts at 0 of 100
 *   2. a real visit counts once
 *   3. undoing that visit returns the meter to 0
 *   4. a second visit counts once again
 *
 * It adds one test shop. Run it only against a dev server.
 *
 * Usage: node scripts/check-allowance.mjs [baseUrl]
 *        npm run check:allowance
 */
const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const stamp = Date.now().toString(36);
const email = `allowance+${stamp}@check.test`;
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

async function post(path, body, cookie) {
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
  return { response, body: await readJson(response) };
}

try {
  const signup = await post("/api/demo/signup", {
    shopName: `Allowance Check ${stamp}`,
    ownerName: "Allowance Owner",
    email,
    password,
    kind: "stamps",
    reward: "A free test coffee",
  });
  check("the test shop is made", signup.response.status === 201 && Boolean(signup.body.slug), signup.body.error);

  const login = await fetch(`${base}/api/staff/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const cookie = cookieFrom(login);
  check("the owner signs in", login.ok && cookie.startsWith("kept_session="));

  const joined = await post("/api/demo/join", { shop: signup.body.slug, name: "Allowance Guest" });
  check("a card joins", joined.response.ok && Boolean(joined.body.serial), joined.body.error);
  const { serial, token, memberCode } = joined.body;

  const counterText = async () => (await fetch(`${base}/counter`, { headers: { cookie } })).text();
  const atZero = await counterText();
  check("the shop starts at 0 of 100", atZero.includes("Free plan · 0 of 100 visits"));

  const code = await readJson(await fetch(`${base}/api/cards/${serial}/code?token=${token}`));
  const first = await post("/api/counter/stamp", { memberCode, code: code.code }, cookie);
  check("a real visit counts once", first.response.ok && (await counterText()).includes("Free plan · 1 of 100 visits"));

  const undone = await post("/api/counter/undo", { stampId: first.body.undo?.id }, cookie);
  check("the visit can be undone", undone.response.ok && !undone.body.error);
  check(
    "an undone visit does not use the free meter",
    (await counterText()).includes("Free plan · 0 of 100 visits"),
  );

  await post("/api/demo/cooldown", { serial });
  const nextCode = await readJson(await fetch(`${base}/api/cards/${serial}/code?token=${token}`));
  const second = await post("/api/counter/stamp", { memberCode, code: nextCode.code }, cookie);
  check("a new visit counts once after the undo", second.response.ok);
  check(
    "the meter is 1, not 2",
    (await counterText()).includes("Free plan · 1 of 100 visits"),
  );

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The check could not run: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
