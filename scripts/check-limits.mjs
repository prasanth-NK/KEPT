/**
 * Checks the rate limits against a running dev server:
 *
 *   1. a normal join and login still work
 *   2. a demo API burst gets 429 with Retry-After
 *   3. another address is not affected
 *   4. a join form burst gets the ?slow=1 note
 *   5. a page read does not use a POST bucket
 *   6. a signup burst gets the same note
 *   7. each path has its own bucket
 *   8. the slow note shows on the three forms
 *
 * Each burst uses its own test address in x-forwarded-for, so the rest of the
 * check suite is not affected. This script adds two demo cards.
 *
 * Usage: node scripts/check-limits.mjs [baseUrl]
 *        npm run check:limits
 */
const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const stamp = Date.now().toString(36);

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

async function post(path, { ip, body, redirect = "follow" } = {}) {
  const headers = {};
  if (ip) headers["x-forwarded-for"] = ip;
  if (body !== undefined) headers["content-type"] = "application/json";
  return fetch(`${base}${path}`, {
    method: "POST",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect,
  });
}

try {
  // 1. A normal join and the staff login still work.
  const normal = await post("/api/demo/join", {
    body: { shop: "marlow-coffee", name: `Limit Guest ${stamp}` },
  });
  const normalBody = await readJson(normal);
  check("a normal join works", normal.status === 200 && Boolean(normalBody.serial), normalBody.error || `status ${normal.status}`);

  const login = await post("/api/staff/login", {
    body: { email: "maya@marlow.test", password: "stamps1234" },
  });
  check("a normal login works", login.status === 200, `status ${login.status}`);

  // 2. The demo join endpoint has a bucket of 120 a minute per address.
  const burstIp = "203.0.113.42";
  let allowed = 0;
  let limited = null;
  for (let index = 0; index < 122; index += 1) {
    const response = await post("/api/demo/join", { ip: burstIp, body: {} });
    if (response.status === 429) {
      limited = { response, body: await readJson(response) };
      break;
    }
    allowed += 1;
    await response.text();
  }
  check(
    "a demo API burst is limited",
    limited !== null && allowed === 120,
    limited ? `429 after ${allowed}` : `no 429 after ${allowed}`,
  );
  check(
    "the 429 names the wait",
    limited?.response.headers.get("retry-after")?.match(/^\d+$/) !== null &&
      /Too many requests/i.test(limited?.body?.error ?? ""),
    limited ? `${limited.response.headers.get("retry-after")}s · ${limited.body.error}` : "no response",
  );

  // 3. Another address keeps its own bucket.
  const otherIp = "203.0.113.99";
  const other = await post("/api/demo/join", {
    ip: otherIp,
    body: { shop: "marlow-coffee", name: `Other Guest ${stamp}` },
  });
  check("a second address is not limited", other.status === 200, `status ${other.status}`);

  // 4. The join form allows 60 posts in ten minutes, then shows the note.
  const joinIp = "203.0.113.7";
  let pageAllowed = 0;
  let slow = null;
  for (let index = 0; index < 62; index += 1) {
    const response = await post("/join/marlow-coffee", { ip: joinIp, redirect: "manual" });
    const location = response.headers.get("location") ?? "";
    if (response.status === 303 && location.includes("slow=1")) {
      slow = { status: response.status, location };
      break;
    }
    pageAllowed += 1;
    await response.text();
  }
  check("a join form burst is redirected", slow !== null && pageAllowed === 60, slow ? `after ${pageAllowed} posts` : `no redirect after ${pageAllowed}`);

  // 5. Reading the page does not use the POST bucket.
  const readIp = "203.0.113.8";
  for (let index = 0; index < 70; index += 1) {
    await (await fetch(`${base}/join/marlow-coffee`, { headers: { "x-forwarded-for": readIp } })).text();
  }
  const afterReads = await post("/join/marlow-coffee", { ip: readIp, redirect: "manual" });
  const afterReadLocation = afterReads.headers.get("location") ?? "";
  check(
    "page reads do not use the limit",
    !(afterReads.status === 303 && afterReadLocation.includes("slow=1")),
    `status ${afterReads.status}`,
  );

  // 6. Signup allows 20 posts in ten minutes.
  const signupIp = "203.0.113.9";
  let signupAllowed = 0;
  let signupSlow = false;
  for (let index = 0; index < 22; index += 1) {
    const response = await post("/signup", { ip: signupIp, redirect: "manual" });
    const location = response.headers.get("location") ?? "";
    if (response.status === 303 && location.includes("slow=1")) {
      signupSlow = true;
      break;
    }
    signupAllowed += 1;
    await response.text();
  }
  check("a signup burst is redirected", signupSlow && signupAllowed === 20, `${signupAllowed} posts`);

  // 7. A full demo join bucket does not block another demo path.
  const otherPath = await post("/api/demo/signup", { ip: burstIp, body: {} });
  check("each path has its own bucket", otherPath.status !== 429, `status ${otherPath.status}`);

  // 8. The note is visible on each form.
  const joinHtml = await (await fetch(`${base}/join/marlow-coffee?slow=1`)).text();
  const signupHtml = await (await fetch(`${base}/signup?slow=1`)).text();
  const loginHtml = await (await fetch(`${base}/staff/login?slow=1`)).text();
  check("the join page shows the slow note", joinHtml.includes("Too many tries. Wait a minute, then try again."));
  check("the signup page shows the slow note", signupHtml.includes("Too many tries. Wait a minute and try again."));
  check("the login page shows the slow note", loginHtml.includes("Too many tries. Wait a minute and try again."));

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The check could not run: ${error instanceof Error ? error.message : String(error)}`);
  console.error(`Is the server running at ${base}?`);
  process.exit(1);
}
