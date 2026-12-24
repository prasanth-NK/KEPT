/**
 * Checks the five wallet card kinds against a running dev server:
 *
 *   1. spin: 8 stamps, a weighted prize, one spin, hand over and restart
 *   2. levels: visits move Regular -> Silver, no reward to redeem
 *   3. prepaid: top up with the bonus, charge, refuse too much
 *   4. membership: start, use visits, refuse an empty card, renew
 *   5. pack: sell a pack, use a visit, show the end date
 *   6. each pass, join page and counter use the right words
 *
 * Usage: node scripts/check-card-kinds.mjs [baseUrl]
 *        npm run check:card-kinds
 */
import JSZip from "jszip";

const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const password = process.env.DEMO_STAFF_PASSWORD || "stamps1234";
// Each run uses its own address, so repeated checks do not fill the login bucket.
const checkIp = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;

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

async function join(shop, name) {
  const response = await fetch(`${base}/api/demo/join`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, shop }),
  });
  return { status: response.status, body: await readJson(response) };
}

async function face(serial) {
  const response = await fetch(`${base}/api/demo/face?serial=${encodeURIComponent(serial)}`);
  return readJson(response);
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
  return readJson(response);
}

async function clearCooldown(serial) {
  await fetch(`${base}/api/demo/cooldown`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ serial }),
  });
}

async function login(email) {
  const response = await fetch(`${base}/api/staff/login`, {
    method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": checkIp },
      body: JSON.stringify({ email, password }),
    });
  const setCookie = response.headers.getSetCookie?.()[0] ?? response.headers.get("set-cookie") ?? "";
  return { ok: response.ok, cookie: setCookie.split(";")[0] };
}

async function stamp(cookie, memberCode, code) {
  const response = await fetch(`${base}/api/counter/stamp`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ memberCode, code }),
  });
  return { status: response.status, body: await readJson(response) };
}

async function wallet(cookie, serial, intent, amount = "") {
  const response = await fetch(`${base}/api/counter/wallet`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ serial, intent, amount }),
  });
  return { status: response.status, body: await readJson(response) };
}

async function redeem(cookie, serial) {
  const response = await fetch(`${base}/api/counter/redeem`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ serial }),
  });
  return { status: response.status, body: await readJson(response) };
}

async function html(path, cookie) {
  const response = await fetch(`${base}${path}`, { headers: cookie ? { cookie } : undefined });
  return { status: response.status, text: await response.text() };
}

try {
  // The public card chooser must show all eight kinds.
  const chooser = await html("/cards");
  const chooserWords = ["Stamps", "Spin to win", "Points", "Levels", "Membership", "Visit pack", "Coupon"];
  check(
    "the card chooser shows the other seven kinds",
    chooser.status === 200 && chooserWords.every((word) => chooser.text.includes(word)),
    chooserWords.filter((word) => !chooser.text.includes(word)).join(", "),
  );
  // Prepaid shows only while it is on. While it is off the page says seven kinds.
  const chooserHasPrepaid = chooser.text.includes("Prepaid");
  check(
    "the card chooser shows Prepaid only while prepaid is on",
    chooserHasPrepaid || chooser.text.includes("All seven are real and live."),
    chooserHasPrepaid ? "prepaid shown" : "prepaid hidden",
  );

  // --- spin -----------------------------------------------------------------
  const spinLogin = await login("maya+spin@marlow.test");
  check("spin staff signs in", spinLogin.ok && spinLogin.cookie.startsWith("kept_session="));
  const spinJoin = await join("marlow-spin", "Spin Guest");
  check("a spin card joins", spinJoin.status === 200 && spinJoin.body.kind === "spin", spinJoin.body.error);
  const spin = spinJoin.body;
  check("the spin face starts at 0 of 8", (await face(spin.serial)).value === "0" && (await face(spin.serial)).target === "of 8");

  const spinPass = await passFor(spin.serial, spin.token);
  check(
    "the spin pass shows stamps and prizes",
    /spin card$/i.test(spinPass.pass?.description ?? "") &&
      spinPass.pass?.storeCard?.primaryFields?.[0]?.label === "STAMPS" &&
      spinPass.pass?.storeCard?.secondaryFields?.some((field) => /margarita|nachos|pint/i.test(field.value)),
    spinPass.pass?.description ?? "missing",
  );
  check(
    "the spin shop page offers prizes",
    (await html("/counter/shop", spinLogin.cookie)).text.includes("Prizes, one per line"),
  );
  check(
    "the spin counter says Add a stamp",
    (await html("/counter", spinLogin.cookie)).text.includes("Add a stamp"),
  );

  for (let visit = 1; visit <= 8; visit += 1) {
    await clearCooldown(spin.serial);
    const code = await readCode(spin.serial, spin.token);
    const used = await stamp(spinLogin.cookie, spin.memberCode, code.code);
    check(`spin visit ${visit} lands`, used.status === 200 && !used.body.error, used.body.error);
  }
  const full = await face(spin.serial);
  check("the spin card is full and ready", full.ready && full.earned === 8 && !full.prize);
  await clearCooldown(spin.serial);
  const ninthCode = await readCode(spin.serial, spin.token);
  const ninth = await stamp(spinLogin.cookie, spin.memberCode, ninthCode.code);
  check("a full spin card refuses a ninth stamp", /spin the wheel/i.test(ninth.body.error ?? ""), ninth.body.error);

  const wrongSpin = await fetch(`${base}/api/cards/${spin.serial}/spin`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-card-token": "wrong" },
    body: "{}",
  });
  check("a wrong card token cannot spin", wrongSpin.status === 404, `status ${wrongSpin.status}`);

  const spinResponse = await fetch(`${base}/api/cards/${spin.serial}/spin`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-card-token": spin.token },
    body: "{}",
  });
  const won = await readJson(spinResponse);
  check("the wheel gives a prize", spinResponse.ok && typeof won.prize === "string" && won.prize.length > 0, won.error || won.prize);
  const wonFace = await face(spin.serial);
  check("the card remembers the prize", wonFace.prize === won.prize && wonFace.ready, wonFace.prize ?? "missing");
  const prizePass = await passFor(spin.serial, spin.token);
  check(
    "the pass shows the prize",
    prizePass.pass?.storeCard?.secondaryFields?.some((field) => field.value === won.prize),
    prizePass.pass?.storeCard?.secondaryFields?.map((field) => field.value).join(" / "),
  );

  const spinRedeem = await redeem(spinLogin.cookie, spin.serial);
  check(
    "the prize is handed over and the card restarts",
    spinRedeem.status === 200 && !spinRedeem.body.error && spinRedeem.body.member?.face?.value === "0",
    spinRedeem.body.error || spinRedeem.body.note,
  );
  const secondSpin = await fetch(`${base}/api/cards/${spin.serial}/spin`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-card-token": spin.token },
    body: "{}",
  });
  check("a restarted card cannot spin again", secondSpin.status === 409, `status ${secondSpin.status}`);

  // --- levels ---------------------------------------------------------------
  const levelsLogin = await login("maya+levels@marlow.test");
  check("levels staff signs in", levelsLogin.ok && levelsLogin.cookie.startsWith("kept_session="));
  const levelsJoin = await join("marlow-levels", "Levels Guest");
  check("a level card joins", levelsJoin.status === 200 && levelsJoin.body.kind === "levels", levelsJoin.body.error);
  const levels = levelsJoin.body;
  const levelStart = await face(levels.serial);
  check(
    "the level face starts at Regular",
    levelStart.value === "Regular" && levelStart.toGo === "5 to Silver",
    `${levelStart.value} · ${levelStart.toGo}`,
  );
  for (let visit = 1; visit <= 5; visit += 1) {
    await clearCooldown(levels.serial);
    const code = await readCode(levels.serial, levels.token);
    const used = await stamp(levelsLogin.cookie, levels.memberCode, code.code);
    check(`level visit ${visit} lands`, used.status === 200 && !used.body.error, used.body.error);
  }
  const silver = await face(levels.serial);
  check("five visits make Silver", silver.value === "Silver" && silver.toGo === "7 to Gold", `${silver.value} · ${silver.toGo}`);
  const silverPass = await passFor(levels.serial, levels.token);
  check(
    "the level pass shows Silver and the perk",
    /levels card$/i.test(silverPass.pass?.description ?? "") &&
      silverPass.pass?.storeCard?.headerFields?.[0]?.value === "Silver" &&
      silverPass.pass?.storeCard?.secondaryFields?.[0]?.value === "A free beard trim with every cut",
    silverPass.pass?.storeCard?.headerFields?.[0]?.value ?? "missing",
  );
  const noReward = await redeem(levelsLogin.cookie, levels.serial);
  check("a level card has no reward to redeem", /no reward/i.test(noReward.body.error ?? ""), noReward.body.error);
  check(
    "the level shop page offers level rows",
    (await html("/counter/shop", levelsLogin.cookie)).text.includes("Levels, one per line"),
  );

  // --- prepaid --------------------------------------------------------------
  const prepaidLogin = await login("maya+prepaid@marlow.test");
  check("prepaid staff signs in", prepaidLogin.ok && prepaidLogin.cookie.startsWith("kept_session="));
  const prepaidJoin = await join("marlow-prepaid", "Prepaid Guest");
  if (prepaidJoin.status === 200) {
    check("a prepaid card joins", prepaidJoin.body.kind === "prepaid", prepaidJoin.body.error);
    const prepaid = prepaidJoin.body;
    const empty = await face(prepaid.serial);
    check("the prepaid face starts empty", empty.value === "£0.00" && empty.status === "Empty", `${empty.value} · ${empty.status}`);
    const prepaidPass = await passFor(prepaid.serial, prepaid.token);
    check(
      "the prepaid pass shows the balance",
      /prepaid card$/i.test(prepaidPass.pass?.description ?? "") &&
        prepaidPass.pass?.storeCard?.headerFields?.[0]?.label === "BALANCE",
      prepaidPass.pass?.description ?? "missing",
    );
    check(
      "the prepaid shop page offers a bonus",
      (await html("/counter/shop", prepaidLogin.cookie)).text.includes("Bonus on every top-up"),
    );
    check(
      "the prepaid counter says Prepaid card",
      (await html("/counter", prepaidLogin.cookie)).text.includes("Prepaid card"),
    );

    const topup = await wallet(prepaidLogin.cookie, prepaid.serial, "topup", "20.00");
    check(
      "a £20 top up adds the 10% bonus",
      topup.status === 200 && !topup.body.error && topup.body.member?.face?.value === "£22.00",
      topup.body.error || topup.body.member?.face?.value,
    );
    const charge = await wallet(prepaidLogin.cookie, prepaid.serial, "charge", "5.00");
    check(
      "a £5 charge leaves £17.00",
      charge.status === 200 && !charge.body.error && charge.body.member?.face?.value === "£17.00",
      charge.body.error || charge.body.member?.face?.value,
    );
    const tooMuch = await wallet(prepaidLogin.cookie, prepaid.serial, "charge", "99.00");
    check("a charge over the balance is refused", tooMuch.status === 422 && /balance/i.test(tooMuch.body.error ?? ""), tooMuch.body.error);
  } else {
    // Prepaid is off for the UK trial.
    check(
      "prepaid off: a new customer cannot join a prepaid shop",
      prepaidJoin.status === 422 && /aren.t available yet/.test(prepaidJoin.body.error ?? ""),
      `${prepaidJoin.status} ${prepaidJoin.body.error ?? ""}`,
    );
    const prepaidSignup = await fetch(`${base}/api/demo/signup`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        shopName: `Prepaid Off ${Date.now().toString(36)}`,
        ownerName: "Prepaid Off Owner",
        email: `check+prepaidoff+${Date.now().toString(36)}@signup.test`,
        password: "stamps1234",
        kind: "prepaid",
        reward: "10% extra",
      }),
    });
    const prepaidSignupBody = await readJson(prepaidSignup);
    check(
      "prepaid off: a new prepaid shop is refused",
      prepaidSignup.status === 422 && /aren.t available yet/.test(prepaidSignupBody.error ?? ""),
      `${prepaidSignup.status} ${JSON.stringify(prepaidSignupBody)}`,
    );
    const cardsPage = await html("/cards", "");
    check("prepaid off: the cards page does not show prepaid", !/prepaid/i.test(cardsPage.text.replace(/<script[\s\S]*?<\/script>/gi, " ")));
    const signupPage = await html("/signup", "");
    check("prepaid off: signup does not offer prepaid", !signupPage.text.includes(">Prepaid<"));

    const existing = "marlow-prepaid-existing";
    const before = await face(existing);
    check("prepaid off: the existing prepaid card still opens and shows its balance", /^£\d/.test(before.value ?? ""), JSON.stringify(before));
    const beforeCents = Math.round(Number(String(before.value ?? "").replace(/[^0-9.]/g, "")) * 100);
    const refusedTopup = await wallet(prepaidLogin.cookie, existing, "topup", "5.00");
    check(
      "prepaid off: a top-up is refused",
      refusedTopup.status === 422 && /aren.t available yet/.test(refusedTopup.body.error ?? ""),
      `${refusedTopup.status} ${refusedTopup.body.error ?? ""}`,
    );
    const afterTopup = await face(existing);
    check("prepaid off: the refused top-up leaves the balance unchanged", afterTopup.value === before.value, `${before.value} -> ${afterTopup.value}`);
    const counterHtml = (await html("/counter", prepaidLogin.cookie)).text;
    check("prepaid off: the existing prepaid shop can still open its counter", counterHtml.includes("Prepaid card"));
    if (beforeCents >= 100) {
      const spend = await wallet(prepaidLogin.cookie, existing, "charge", "1.00");
      const afterSpend = await face(existing);
      const afterCents = Math.round(Number(String(afterSpend.value ?? "").replace(/[^0-9.]/g, "")) * 100);
      check(
        "prepaid off: the existing balance can still be spent",
        spend.status === 200 && !spend.body.error && afterCents === beforeCents - 100,
        spend.body.error || `${before.value} -> ${afterSpend.value}`,
      );
    } else {
      check("prepaid off: the existing balance can still be spent", false, `balance ${before.value} is too low`);
    }
    const customers = (await html("/counter/customers", prepaidLogin.cookie)).text;
    check("prepaid off: the existing prepaid card is still in the customer list", customers.includes("Existing Prepaid Guest"));
    const csv = await fetch(`${base}/api/counter/customers/export`, { headers: { cookie: prepaidLogin.cookie } });
    const csvText = await csv.text();
    check("prepaid off: the existing prepaid card is still in the export", csv.ok && csvText.includes("Existing Prepaid Guest"), `status ${csv.status}`);
  }

  // --- membership -----------------------------------------------------------
  const memberLogin = await login("maya+membership@marlow.test");
  check("membership staff signs in", memberLogin.ok && memberLogin.cookie.startsWith("kept_session="));
  const memberJoin = await join("marlow-membership", "Member Guest");
  check("a membership card joins", memberJoin.status === 200 && memberJoin.body.kind === "membership", memberJoin.body.error);
  const membership = memberJoin.body;
  const inactive = await face(membership.serial);
  check(
    "a new membership is not active",
    inactive.value === "0" && inactive.toGo === "Not active. Start at the counter.",
    `${inactive.value} · ${inactive.toGo}`,
  );
  const start = await wallet(memberLogin.cookie, membership.serial, "renew");
  check(
    "the membership starts with 2 visits",
    start.status === 200 && !start.body.error && start.body.member?.face?.value === "2",
    start.body.error || start.body.member?.face?.value,
  );
  const useOne = await wallet(memberLogin.cookie, membership.serial, "usevisit");
  check(
    "a membership visit is used",
    useOne.status === 200 && !useOne.body.error && useOne.body.member?.face?.value === "1",
    useOne.body.error || useOne.body.member?.face?.value,
  );
  await wallet(memberLogin.cookie, membership.serial, "usevisit");
  const emptyMember = await wallet(memberLogin.cookie, membership.serial, "usevisit");
  check("an empty membership refuses a visit", emptyMember.status === 422 && /no visits/i.test(emptyMember.body.error ?? ""), emptyMember.body.error);
  const renew = await wallet(memberLogin.cookie, membership.serial, "renew");
  check(
    "a renewal adds 2 visits",
    renew.status === 200 && !renew.body.error && renew.body.member?.face?.value === "2",
    renew.body.error || renew.body.member?.face?.value,
  );
  const memberPass = await passFor(membership.serial, membership.token);
  check(
    "the membership pass shows the plan and the visits",
    /membership card$/i.test(memberPass.pass?.description ?? "") &&
      memberPass.pass?.storeCard?.secondaryFields?.[0]?.value === "Nail club" &&
      memberPass.pass?.storeCard?.headerFields?.[0]?.label === "VISITS LEFT",
    memberPass.pass?.description ?? "missing",
  );

  // --- pack -----------------------------------------------------------------
  const packLogin = await login("maya+pack@marlow.test");
  check("pack staff signs in", packLogin.ok && packLogin.cookie.startsWith("kept_session="));
  const packJoin = await join("marlow-pack", "Pack Guest");
  check("a visit pack card joins", packJoin.status === 200 && packJoin.body.kind === "pack", packJoin.body.error);
  const pack = packJoin.body;
  const noPack = await face(pack.serial);
  check("a new pack is not active", noPack.value === "0" && noPack.toGo === "Not active. Sell a pack at the counter.");
  const sold = await wallet(packLogin.cookie, pack.serial, "sellpack");
  check(
    "a pack sale adds 10 visits",
    sold.status === 200 && !sold.body.error && sold.body.member?.face?.value === "10",
    sold.body.error || sold.body.member?.face?.value,
  );
  const usePack = await wallet(packLogin.cookie, pack.serial, "usevisit");
  check(
    "a pack visit is used",
    usePack.status === 200 && !usePack.body.error && usePack.body.member?.face?.value === "9",
    usePack.body.error || usePack.body.member?.face?.value,
  );
  const packPass = await passFor(pack.serial, pack.token);
  check(
    "the pack pass shows the pack and the end date",
    /visit pack card$/i.test(packPass.pass?.description ?? "") &&
      packPass.pass?.storeCard?.secondaryFields?.[0]?.value === "10 class pack" &&
      packPass.pass?.storeCard?.secondaryFields?.[1]?.label === "VALID UNTIL",
    packPass.pass?.description ?? "missing",
  );

  // --- staff and public pages ------------------------------------------------
  const staffPages = [
    ["/counter", spinLogin.cookie, "Latest stamps"],
    ["/counter/shop", prepaidLogin.cookie, "Prepaid card"],
    ["/features", "", "kinds of card"],
    ["/support", "", "Questions"],
    ["/terms", "", "Terms"],
    ["/privacy", "", "Privacy"],
    ["/refunds", "", "Refunds"],
  ];
  for (const [path, cookie, word] of staffPages) {
    const page = await html(path, cookie);
    check(`${path} answers with its words`, page.status === 200 && page.text.includes(word), `status ${page.status}`);
  }

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The check could not run: ${error instanceof Error ? error.message : String(error)}`);
  console.error(`Is the server running at ${base}?`);
  process.exit(1);
}
