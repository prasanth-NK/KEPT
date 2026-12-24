/**
 * Checks the counter rules against a running server:
 *
 *   1. the demo card resets, and a staff login works
 *   2. the pass carries the live-code link
 *   3. a fresh code adds one stamp, plus the halfway gift stamp
 *   4. the same code again is refused and adds no stamp
 *   5. a new code inside the three-hour window is refused and adds no stamp
 *   6. the visit can be undone once, and only once
 *   7. the scanned card QR adds a visit without typing a code
 *
 * It uses the demo shop and the demo card. Run it only against a dev server.
 *
 * Usage: node scripts/check-counter.mjs [baseUrl]
 *        npm run check:counter
 */
import JSZip from "jszip";

const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const email = process.env.DEMO_STAFF_EMAIL || "maya@marlow.test";
const password = process.env.DEMO_STAFF_PASSWORD || "stamps1234";
const serial = "marlow-demo";

let failures = 0;

function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

try {
  const reset = await fetch(`${base}/api/demo/reset`, { method: "POST" });
  check("demo card resets to 3 stamps", reset.ok, `status ${reset.status}`);

  const login = await fetch(`${base}/api/staff/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const setCookie = login.headers.getSetCookie?.()[0] ?? login.headers.get("set-cookie") ?? "";
  const cookie = setCookie.split(";")[0];
  check("staff signs in", login.ok && cookie.startsWith("kept_session="), `status ${login.status}`);

  const passResponse = await fetch(`${base}/api/passes/${serial}`);
  const zip = await JSZip.loadAsync(await passResponse.arrayBuffer());
  const passFile = zip.file("pass.json");
  const pass = JSON.parse(await passFile.async("string"));

  const codeField = pass.storeCard.backFields.find((field) => field.key === "back-code");
  const match = codeField?.value.match(/\/card\/([^/\s]+)\/([a-f0-9]{16,})/);
  check("pass carries the live-code link", Boolean(match), match ? match[0] : "missing");
  if (!match) throw new Error("The pass has no live-code link. Rebuild the demo card.");

  const cardToken = match[2];
  const memberCode = pass.storeCard.auxiliaryFields.find((field) => field.key === "code")?.value;

  // Opt the demo card into marketing messages through the card-page control so
  // the halfway gift promotional message check below tests an opted-in member.
  const optIn = await fetch(`${base}/api/cards/${serial}/marketing`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: cardToken, optedIn: true }),
  });
  check("demo card opts in through the card page control", optIn.ok, `status ${optIn.status}`);

  const readCode = async () => {
    const response = await fetch(`${base}/api/cards/${serial}/code?token=${cardToken}`);
    return { status: response.status, body: await readJson(response) };
  };

  const stamp = async (code) => {
    const response = await fetch(`${base}/api/counter/stamp`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ memberCode, code }),
    });
    return { status: response.status, body: await readJson(response) };
  };

  const undo = async (stampId) => {
    const response = await fetch(`${base}/api/counter/undo`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ stampId }),
    });
    return { status: response.status, body: await readJson(response) };
  };

  const first = await readCode();
  check(
    "member can read a fresh code",
    first.status === 200 && /^\d{6}$/.test(first.body.code),
    `code ${first.body.code}`,
  );

  const one = await stamp(first.body.code);
  const afterOne = one.body.member?.stamps;
  // The reset card has 3 of 8. Stamp 4 is the halfway mark, so a gift stamp
  // lands at once and the card shows 5.
  check(
    "a fresh code adds a stamp and the halfway gift",
    one.status === 200 && !one.body.error && afterOne === 5,
    `stamps ${afterOne ?? "?"}`,
  );
  check(
    "the halfway gift is named on screen",
    /halfway gift/i.test(one.body.note ?? ""),
    one.body.note || "no note",
  );
  check(
    "the visit offers a 10-minute undo",
    Boolean(one.body.undo?.id) && one.body.undo.expiresMs > Date.now(),
    one.body.undo?.id ?? "no undo",
  );

  const giftedPass = JSON.parse(
    await (await JSZip.loadAsync(await (await fetch(`${base}/api/passes/${serial}`)).arrayBuffer()))
      .file("pass.json")
      .async("string"),
  );
  check(
    "the pass shows 5 of 8 after the gift",
    giftedPass.storeCard.primaryFields[0]?.value === "5 of 8",
    giftedPass.storeCard.primaryFields[0]?.value ?? "missing",
  );
  const giftBack = giftedPass.storeCard.backFields.find((field) => field.key === "back-message");
  check(
    "the gift message sits on the back of the pass",
    /halfway/i.test(giftBack?.value ?? ""),
    giftBack?.value ?? "missing",
  );

  const replay = await stamp(first.body.code);
  check(
    "a used code is refused",
    Boolean(replay.body.error) && /already used/i.test(replay.body.error),
    replay.body.error || "no error",
  );
  check("the refused code adds no stamp", replay.body.member?.stamps === afterOne, `stamps ${replay.body.member?.stamps}`);

  // Wait for the next 20-second window, so this is a new code but the same
  // card is still inside its three-hour visit window.
  const waitMs = Math.max(0, (first.body.stepEndsAt ?? 0) - Date.now()) + 1500;
  console.log(`     waiting ${Math.ceil(waitMs / 1000)}s for a new code…`);
  await sleep(Math.min(waitMs, 25_000));

  const second = await readCode();
  check(
    "the next code is different",
    second.status === 200 && second.body.code !== first.body.code,
    `code ${second.body.code}`,
  );

  const window = await stamp(second.body.code);
  check(
    "a new code inside the three-hour window is refused",
    Boolean(window.body.error) && /3 hours/i.test(window.body.error),
    window.body.error || "no error",
  );
  check(
    "the time window adds no stamp",
    window.body.member?.stamps === afterOne,
    `stamps ${window.body.member?.stamps}`,
  );

  const undone = await undo(one.body.undo.id);
  check(
    "the visit can be undone",
    undone.status === 200 && !undone.body.error && undone.body.member?.stamps === 3,
    `stamps ${undone.body.member?.stamps ?? "?"}`,
  );
  const undoneTwice = await undo(one.body.undo.id);
  check(
    "the same visit cannot be undone twice",
    undoneTwice.status === 422 && Boolean(undoneTwice.body.error),
    undoneTwice.body.error || "no error",
  );

  // The QR on the member page is a stable card URL. The staff scanner sends it
  // to the server, which checks the shop and uses the current code.
  const scan = await fetch(`${base}/api/counter/scan`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ url: `${base}${match[0]}` }),
  });
  const scanned = await readJson(scan);
  check(
    "a scanned card adds a visit without a typed code",
    scan.status === 200 && !scanned.error && scanned.member?.stamps === 5,
    `stamps ${scanned.member?.stamps ?? "?"}`,
  );
  check("the scan offers the same undo", Boolean(scanned.undo?.id), scanned.undo?.id ?? "no undo");

  if (scanned.undo?.id) {
    const scanUndo = await undo(scanned.undo.id);
    check(
      "the scanned visit can be undone",
      scanUndo.status === 200 && !scanUndo.body.error && scanUndo.body.member?.stamps === 3,
      `stamps ${scanUndo.body.member?.stamps ?? "?"}`,
    );
  }

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The check could not run: ${error instanceof Error ? error.message : String(error)}`);
  console.error(`Is the server running at ${base}?`);
  process.exit(1);
}
