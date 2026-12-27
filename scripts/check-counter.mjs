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
 *   8. a wallet QR, which holds only the card serial, adds a visit for staff
 *      of the same shop, and is refused for another shop, when signed out,
 *      when malformed, when repeated inside 3 hours, and after too many
 *      failed tries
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

  // ---------------------------------------------------------------------
  // Wallet QR codes. Apple and Google Wallet passes carry only the card
  // serial, so the counter accepts a bare serial from signed-in staff, for a
  // card in their own shop.
  // ---------------------------------------------------------------------
  const scanAs = async (value, cookieHeader) => {
    const response = await fetch(base + "/api/counter/scan", {
      method: "POST",
      headers: { "content-type": "application/json", ...(cookieHeader ? { cookie: cookieHeader } : {}) },
      body: JSON.stringify({ scan: value }),
    });
    return { status: response.status, body: await readJson(response) };
  };
  const post = async (path, body) => {
    const response = await fetch(base + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await readJson(response) };
  };
  const clearWindow = (cardSerial) => post("/api/demo/cooldown", { serial: cardSerial });
  const stampsOf = async (card) => {
    const response = await fetch(base + "/api/cards/" + card.serial + "/code?token=" + card.token);
    const body = await readJson(response);
    return body.stamps;
  };

  const run = Date.now().toString(36);
  const makeShop = async (label) => {
    const shopEmail = "scan+" + label + "+" + run + "@check.test";
    const signup = await post("/api/demo/signup", {
      shopName: "Scan " + label + " " + run,
      ownerName: "Owner " + label,
      email: shopEmail,
      password: "stamps1234",
      kind: "stamps",
      reward: "Scan reward",
    });
    const shop = signup.body;
    const login = await fetch(base + "/api/staff/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: shopEmail, password: "stamps1234" }),
    });
    const setCookie = login.headers.getSetCookie?.()[0] ?? login.headers.get("set-cookie") ?? "";
    const join = await post("/api/demo/join", { shop: shop.slug, name: "Wallet Guest " + label });
    return { slug: shop.slug, cookie: setCookie.split(";")[0], card: join.body };
  };

  const shopA = await makeShop("a");
  const shopB = await makeShop("b");
  check(
    "two shops with wallet cards are ready",
    Boolean(shopA.card.serial && shopB.card.serial && shopA.cookie.startsWith("kept_session=")),
    shopA.card.serial + " / " + shopB.card.serial,
  );
  check(
    "a joined card serial has the wallet serial format",
    /^[a-z0-9][a-z0-9-]*-[0-9a-f]{12}$/.test(shopA.card.serial),
    shopA.card.serial,
  );

  const walletPass = JSON.parse(
    await (
      await JSZip.loadAsync(
        await (await fetch(base + "/api/passes/" + shopA.card.serial + "?token=" + shopA.card.token)).arrayBuffer(),
      )
    )
      .file("pass.json")
      .async("string"),
  );
  check(
    "the Apple Wallet QR holds only the card serial",
    walletPass.barcodes?.[0]?.message === shopA.card.serial,
    walletPass.barcodes?.[0]?.message ?? "missing",
  );

  const startStamps = await stampsOf(shopA.card);
  const startStampsB = await stampsOf(shopB.card);
  const own = await scanAs(shopA.card.serial, shopA.cookie);
  check(
    "staff can scan a wallet serial from their own shop",
    own.status === 200 && !own.body.error && own.body.member?.serial === shopA.card.serial,
    own.body.error || "stamps " + own.body.member?.stamps,
  );
  check(
    "the wallet serial scan adds a stamp",
    (own.body.member?.stamps ?? -1) > (startStamps ?? 0),
    "before " + startStamps + ", after " + own.body.member?.stamps,
  );
  const upper = await (async () => {
    await clearWindow(shopA.card.serial);
    return scanAs(shopA.card.serial.toUpperCase(), shopA.cookie);
  })();
  check(
    "a wallet serial in capitals is read the same way",
    upper.status === 200 && !upper.body.error,
    upper.body.error || "stamps " + upper.body.member?.stamps,
  );

  const repeat = await scanAs(shopA.card.serial, shopA.cookie);
  const afterRepeat = await stampsOf(shopA.card);
  // The dev cooldown helper also frees the last code, so the refusal can name
  // the used code instead of the 3-hour window. Either way it is refused.
  check(
    "the same wallet serial again inside 3 hours is refused",
    repeat.status === 422 && /(3 hours|already used)/i.test(repeat.body.error ?? ""),
    repeat.body.error || "no error",
  );
  check(
    "the refused repeat adds no stamp",
    afterRepeat === upper.body.member?.stamps,
    "stamps " + afterRepeat,
  );

  const other = await scanAs(shopB.card.serial, shopA.cookie);
  const unknown = await scanAs(shopA.slug + "-ffffffffffff", shopA.cookie);
  check(
    "another shop's wallet serial is refused",
    other.status === 422 && other.body.error === "We can't find that card at this shop. Check it's the right card.",
    other.body.error || "status " + other.status,
  );
  check(
    "an unknown wallet serial gets the same message as another shop's",
    unknown.status === 422 && unknown.body.error === other.body.error,
    unknown.body.error || "status " + unknown.status,
  );
  check(
    "the refused serial does not stamp the other shop's card",
    (await stampsOf(shopB.card)) === startStampsB,
    "stamps " + (await stampsOf(shopB.card)),
  );

  for (const bad of [shopA.card.serial.slice(0, -1), shopA.card.serial + "0", "marlow-demo", "hello world"]) {
    const malformed = await scanAs(bad, shopA.cookie);
    check(
      "a malformed scan is refused: " + bad,
      malformed.status === 422 && malformed.body.error === "That QR code isn't a loyalty card. Ask the customer to open their card.",
      malformed.body.error || "status " + malformed.status,
    );
  }

  await clearWindow(shopA.card.serial);
  const signedOut = await scanAs(shopA.card.serial, "");
  check("a wallet serial is refused when signed out", signedOut.status === 401, "status " + signedOut.status);
  const stillZero = await stampsOf(shopA.card);

  // Public and customer routes must not treat a bare serial as a card.
  const codeNoToken = await fetch(base + "/api/cards/" + shopA.card.serial + "/code");
  check("the customer code route refuses a serial without its token", codeNoToken.status === 404, "status " + codeNoToken.status);
  const cardPage = await fetch(base + "/card/" + shopA.card.serial + "/" + shopA.card.serial);
  check("the card page refuses a serial used as its token", cardPage.status === 404, "status " + cardPage.status);
  const passNoToken = await fetch(base + "/api/passes/" + shopA.card.serial);
  check("the pass download refuses a serial without its token", passNoToken.status === 404, "status " + passNoToken.status);
  const typed = await post("/api/counter/stamp", { memberCode: shopA.card.serial, code: "" });
  check("the typed-code route refuses a serial when signed out", typed.status === 401, "status " + typed.status);
  check(
    "none of the signed-out or public tries added a stamp",
    (await stampsOf(shopA.card)) === stillZero,
    "stamps " + (await stampsOf(shopA.card)),
  );

  // Existing card page QR links keep working, by full URL and by path.
  const link = await scanAs(base + "/card/" + shopA.card.serial + "/" + shopA.card.token, shopA.cookie);
  check(
    "the card page QR link still adds a visit",
    link.status === 200 && !link.body.error,
    link.body.error || "stamps " + link.body.member?.stamps,
  );
  await clearWindow(shopA.card.serial);
  const wrongToken = await scanAs("/card/" + shopA.card.serial + "/0000000000000000", shopA.cookie);
  check(
    "a card link with the wrong token is still refused",
    wrongToken.status === 422 && wrongToken.body.error === "We can't find that card at this shop. Check it's the right card.",
    wrongToken.body.error || "status " + wrongToken.status,
  );

  // Failed wallet-serial scans are limited per staff member.
  const shopC = await makeShop("c");
  let limited = null;
  for (let i = 0; i < 12 && !limited; i++) {
    const attempt = await scanAs(shopC.slug + "-" + String(i).padStart(12, "0").replace(/[^0-9a-f]/g, "a"), shopC.cookie);
    if (/Too many scans didn't match a card/i.test(attempt.body.error ?? "")) limited = attempt;
  }
  check(
    "too many failed wallet serial scans are limited",
    Boolean(limited) && limited.status === 422,
    limited?.body.error ?? "no limit after 12 failures",
  );
  const blockedOwn = await scanAs(shopC.card.serial, shopC.cookie);
  check(
    "while limited, even the shop's own wallet serial waits",
    blockedOwn.status === 422 && /Too many scans didn't match a card/i.test(blockedOwn.body.error ?? ""),
    blockedOwn.body.error || "status " + blockedOwn.status,
  );
  const linkWhileLimited = await scanAs("/card/" + shopC.card.serial + "/" + shopC.card.token, shopC.cookie);
  check(
    "while limited, the card page QR link still works",
    linkWhileLimited.status === 200 && !linkWhileLimited.body.error,
    linkWhileLimited.body.error || "stamps " + linkWhileLimited.body.member?.stamps,
  );

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The check could not run: ${error instanceof Error ? error.message : String(error)}`);
  console.error(`Is the server running at ${base}?`);
  process.exit(1);
}
