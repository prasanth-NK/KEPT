/**
 * Checks the Phase 5 growth loops against a running server:
 *
 *   1. a friend joins from a share link, and the first staff stamp pays both
 *   2. a card asks for a private rating after enough visits
 *   3. a 5-star review can open Google, and a link works once
 *   4. a low rating stays private and shows no Google button
 *   5. one offer is live at a time, it shows on the member page, and staff mark it used
 *
 * It uses the demo shop and makes throwaway cards. Run it only against a dev server.
 *
 * Usage: node scripts/check-growth.mjs [baseUrl]
 *        npm run check:growth
 */
import JSZip from "jszip";

const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const email = process.env.DEMO_STAFF_EMAIL || "maya@marlow.test";
const password = process.env.DEMO_STAFF_PASSWORD || "stamps1234";
const demoSerial = "marlow-demo";
const demoMemberCode = "K4M8TA";

let failures = 0;

function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

function dayString(ms) {
  return new Date(ms).toISOString().slice(0, 10);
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

async function join(name, ref, marketingOptIn = false) {
  const response = await fetch(`${base}/api/demo/join`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, ref, marketingOptIn }),
  });
  return { status: response.status, body: await json(response) };
}

async function readCode(serial, token) {
  return json(await fetch(`${base}/api/cards/${encodeURIComponent(serial)}/code?token=${encodeURIComponent(token)}`));
}

async function passBack(serial, token) {
  const query = token ? `?token=${encodeURIComponent(token)}` : "";
  const response = await fetch(`${base}/api/passes/${encodeURIComponent(serial)}${query}`);
  if (!response.ok) return null;
  const zip = await JSZip.loadAsync(await response.arrayBuffer());
  const file = zip.file("pass.json");
  if (!file) return null;
  const pass = JSON.parse(await file.async("string"));
  return pass.storeCard.backFields.find((field) => field.key === "back-message")?.value ?? null;
}

async function rate(body) {
  const response = await fetch(`${base}/api/rate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await json(response) };
}

function cardOf(snapshot, serial) {
  return snapshot.cards.find((card) => card.serial === serial);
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

  const staffStamp = async (memberCode, code) => {
    const response = await fetch(`${base}/api/counter/stamp`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ memberCode, code }),
    });
    return { status: response.status, body: await json(response) };
  };

  const before = await growth();
  check("growth endpoint answers", Array.isArray(before.cards), `${before.cards?.length ?? "?"} cards`);

  const demo = before.cards.find((card) => card.serial === demoSerial);
  check("demo card has a share code", Boolean(demo?.referral_code), demo?.referral_code ?? "missing");
  if (!demo?.referral_code || !demo?.code_token) {
    throw new Error("The demo card has no share code or code link. Open a page once to run the seed.");
  }

  // 1. Referral: join with a link, then pay on the first staff stamp.
  const friend = await join("Check Ref Friend", demo.referral_code);
  check("a friend joins from a share link", friend.status === 200 && Boolean(friend.body.serial), `status ${friend.status}`);
  if (!friend.body.serial) throw new Error(friend.body.error || "join failed");

  const pending = (await growth()).referrals.find((row) => row.referred_serial === friend.body.serial);
  check("the referral waits for a visit", pending?.status === "pending", pending?.status ?? "missing");

  const friendCode = await readCode(friend.body.serial, friend.body.token);
  const friendStamp = await staffStamp(friend.body.memberCode, friendCode.code);
  check("the friend's first stamp lands", friendStamp.status === 200 && !friendStamp.body.error, friendStamp.body.error ?? "ok");

  const paid = await growth();
  const paidRow = paid.referrals.find((row) => row.referred_serial === friend.body.serial);
  check("the referral is paid at once", paidRow?.status === "rewarded", paidRow?.status ?? "missing");
  check(
    "the friend gets a welcome stamp, a visit stamp and a referral stamp",
    cardOf(paid, friend.body.serial)?.stamps === 3,
    `stamps ${cardOf(paid, friend.body.serial)?.stamps ?? "?"}`,
  );
  check(
    "the referrer gets one stamp",
    cardOf(paid, demoSerial)?.stamps === demo.stamps + 1,
    `stamps ${cardOf(paid, demoSerial)?.stamps ?? "?"} (was ${demo.stamps})`,
  );

  const friendPage = await (await fetch(`${base}/card/${friend.body.serial}/${friend.body.token}`)).text();
  check("the friend's card offers a share link", /Bring a friend/.test(friendPage) && /ref=[A-Z0-9]{6}/.test(friendPage));

  const referrerBack = await passBack(demoSerial);
  check("the referrer's pass carries the friend stamp message", /friend joined/i.test(referrerBack ?? ""), referrerBack ?? "missing");

  const friendBack = await passBack(friend.body.serial, friend.body.token);
  check("the friend's pass carries the welcome bonus", /welcome bonus/i.test(friendBack ?? ""), friendBack ?? "missing");

  // 2 and 3. Review: enough visits, then a 5-star rating.
  const makeVisitedCard = async (name) => {
    const joined = await join(name, undefined, true);
    if (!joined.body.serial) throw new Error(joined.body.error || "join failed");
    await fetch(`${base}/api/demo/set-visits`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serial: joined.body.serial, visits: 4 }),
    });
    const code = await readCode(joined.body.serial, joined.body.token);
    const stamped = await staffStamp(joined.body.memberCode, code.code);
    return { joined, stamped };
  };

  const happy = await makeVisitedCard("Check Review Friend");
  check("the review visit lands", happy.stamped.status === 200 && !happy.stamped.body.error, happy.stamped.body.error ?? "ok");

  const withInvite = await growth();
  const invite = withInvite.invites.find((row) => row.card_serial === happy.joined.body.serial);
  check("a visit at the threshold sends a rating invite", Boolean(invite) && invite.used_ms === null, invite?.id ?? "missing");

  const five = await rate({ id: invite?.id, token: invite?.token, rating: 5, comment: "Great flat white." });
  check("a 5-star rating saves", five.status === 200 && five.body.ok === true, `status ${five.status}`);

  const again = await rate({ id: invite?.id, token: invite?.token, rating: 5, comment: "Twice." });
  check("a rating link works once", again.status === 422 && /already rated/i.test(again.body.error ?? ""), again.body.error ?? "no error");

  const bad = await rate({ id: invite?.id, token: invite?.token, rating: 0 });
  check("a rating outside 1 to 5 is refused", bad.status === 422, `status ${bad.status}`);

  const ratedPage = await (await fetch(`${base}/rate/${invite?.id}/${invite?.token}`)).text();
  check(
    "the rated page offers the Google button for 5 stars",
    /already rated this visit/i.test(ratedPage) && /Open Google review/.test(ratedPage),
  );

  const low = await makeVisitedCard("Check Low Friend");
  const secondSnapshot = await growth();
  const lowInvite = secondSnapshot.invites.find((row) => row.card_serial === low.joined.body.serial);
  const two = await rate({ id: lowInvite?.id, token: lowInvite?.token, rating: 2, comment: "The milk was cold." });
  check("a low rating saves", two.status === 200 && two.body.ok === true, `status ${two.status}`);

  const lowPage = await (await fetch(`${base}/rate/${lowInvite?.id}/${lowInvite?.token}`)).text();
  check(
    "a low rating shows no Google button",
    /already rated this visit/i.test(lowPage) && !/Open Google review/.test(lowPage),
  );

  const reviewsPage = await (await fetch(`${base}/counter/reviews`, { headers: { cookie } })).text();
  check("the staff page shows the reviews", /Check Review Friend/.test(reviewsPage) && /Check Low Friend/.test(reviewsPage));

  // 5. Offers: one live at a time, visible to members, marked used once.
  // Clear an offer left by an earlier run, so this check starts from zero.
  const running = (await growth()).offers.find(
    (row) => row.starts_ms <= Date.now() && row.ends_ms > Date.now(),
  );
  if (running) {
    await fetch(`${base}/api/counter/offers`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ action: "end", id: running.id }),
    });
  }

  const create = async (title) => {
    const response = await fetch(`${base}/api/counter/offers`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({
        action: "create",
        title,
        details: "Show this card before you order.",
        endsOn: dayString(Date.now() + 10 * 86_400_000),
      }),
    });
    return { status: response.status, body: await json(response) };
  };

  const offer = await create("Check free cookie");
  check("staff creates an offer", offer.status === 200 && offer.body.ok === true, `status ${offer.status}`);

  const secondOffer = await create("Check second offer");
  check("a second live offer is refused", secondOffer.status === 422 && /already live/i.test(secondOffer.body.error ?? ""), secondOffer.body.error ?? "no error");

  const offerPage = await (await fetch(`${base}/card/${demoSerial}/${demo.code_token}`)).text();
  check("the offer shows on the member page", /Check free cookie/.test(offerPage));

  const use = async (memberCode) => {
    const response = await fetch(`${base}/api/counter/offers`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ action: "use", memberCode }),
    });
    return { status: response.status, body: await json(response) };
  };

  const firstUse = await use(demoMemberCode);
  check("staff marks the offer used", firstUse.status === 200 && firstUse.body.ok === true, `status ${firstUse.status}`);

  const secondUse = await use(demoMemberCode);
  check("the same card cannot use it twice", secondUse.status === 422 && /already used/i.test(secondUse.body.error ?? ""), secondUse.body.error ?? "no error");

  const usedPage = await (await fetch(`${base}/card/${demoSerial}/${demo.code_token}`)).text();
  check("the member page shows the offer was used", /Used on this card/.test(usedPage));

  const end = await fetch(`${base}/api/counter/offers`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ action: "end", id: offer.body.offer?.id }),
  });
  check("staff ends the offer", end.ok && (await json(end)).ok === true, `status ${end.status}`);

  const endedPage = await (await fetch(`${base}/card/${demoSerial}/${demo.code_token}`)).text();
  check("an ended offer leaves the member page", !/Check free cookie/.test(endedPage));

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The check could not run: ${error instanceof Error ? error.message : String(error)}`);
  console.error(`Is the server running at ${base}?`);
  process.exit(1);
}
