/**
 * Checks signup against a running dev server:
 *
 *   1. the signup page renders
 *   2. a new shop is made for all eight card kinds
 *   3. each join page names its kind and reward
 *   4. each owner can sign in and open the right counter
 *   5. the owner sees the ?new=1 setup panel on their own join page
 *   6. the setup panel stays hidden from visitors and other shops
 *   7. a customer joins each shop with the chosen kind
 *   8. a repeated email is refused
 *   9. /cards and the stamp demo still answer
 *
 * It adds one test shop per kind on each run. The demo shops are not changed.
 *
 * Usage: node scripts/check-signup.mjs [baseUrl]
 *        npm run check:signup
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

const cases = [
  {
    kind: "stamps",
    label: "Stamps",
    heading: "Get your stamp card",
    counter: "Add a stamp",
    reward: "A free test coffee",
  },
  {
    kind: "points",
    label: "Points",
    heading: "Get your points card",
    counter: "Add points",
    reward: "A free test bun",
  },
  {
    kind: "coupon",
    label: "Coupon",
    heading: "Get your coupon",
    counter: "Use a coupon",
    reward: "20% off a test order",
  },
  {
    kind: "spin",
    label: "Spin to win",
    heading: "Get your spin card",
    counter: "Add a stamp",
    reward: "A free test margarita",
  },
  {
    kind: "levels",
    label: "Levels",
    heading: "Get your level card",
    counter: "Add a visit",
    reward: "15% off a test cut",
  },
  {
    kind: "prepaid",
    label: "Prepaid",
    heading: "Get your prepaid card",
    counter: "Prepaid card",
    reward: "10% extra on a test top-up",
  },
  {
    kind: "membership",
    label: "Membership",
    heading: "Get your membership card",
    counter: "Membership check-in",
    reward: "Test nail club",
  },
  {
    kind: "pack",
    label: "Visit pack",
    heading: "Get your visit pack",
    counter: "Use a visit",
    reward: "10 test class pack",
  },
];

const firstEmails = [];
const ownerCookies = {};
const shopSlugs = {};

try {
  const page = await fetch(`${base}/signup`);
  const pageHtml = await page.text();
  check(
    "the signup page renders",
    page.ok && pageHtml.includes("Create my shop") && pageHtml.includes("Your shop."),
    `status ${page.status}`,
  );
  const prepaidOffered = pageHtml.includes(">Prepaid<");
  check(
    "the signup page offers the other seven kinds",
    ["Stamps", "Spin to win", "Points", "Levels", "Membership", "Visit pack", "Coupon"].every((word) =>
      pageHtml.includes(word),
    ),
  );
  check(
    "the signup page offers Prepaid only while prepaid is on",
    prepaidOffered || pageHtml.includes("seven card kinds"),
    prepaidOffered ? "prepaid offered" : "prepaid hidden",
  );

  for (const item of cases) {
    const suffix = `${stamp}-${item.kind}`;
    const shopName = `Signup Check ${item.label} ${suffix}`;
    const email = `check+${item.kind}+${stamp}@signup.test`;
    firstEmails.push(email);

    const created = await fetch(`${base}/api/demo/signup`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        shopName,
        ownerName: "Signup Check Owner",
        email,
        password,
        kind: item.kind,
        reward: item.reward,
      }),
    });
    const shop = await readJson(created);
    if (item.kind === "prepaid" && created.status === 422) {
      check(
        "prepaid: a new prepaid shop is refused while prepaid is off",
        /aren.t available yet/.test(shop.error ?? ""),
        JSON.stringify(shop),
      );
      continue;
    }
    check(
      `${item.kind}: makes a shop`,
      created.status === 201 && Boolean(shop.slug) && shop.kind === item.kind,
      created.status === 201 ? shop.slug : JSON.stringify(shop),
    );
    if (!shop.slug) continue;

    const joinPage = await fetch(`${base}/join/${shop.slug}`);
    const joinHtml = await joinPage.text();
    check(
      `${item.kind}: join page names the kind`,
      joinPage.ok && joinHtml.includes(item.heading) && joinHtml.includes(shopName),
      `status ${joinPage.status}`,
    );
    check(`${item.kind}: join page shows the reward`, joinHtml.includes(item.reward));

    const publicSetup = await fetch(`${base}/join/${shop.slug}?new=1`);
    const publicSetupHtml = await publicSetup.text();
    check(
      `${item.kind}: setup panel stays hidden from visitors`,
      publicSetup.ok && !publicSetupHtml.includes("Your shop is live"),
      `status ${publicSetup.status}`,
    );

    const login = await fetch(`${base}/api/staff/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const setCookie = login.headers.getSetCookie?.()[0] ?? login.headers.get("set-cookie") ?? "";
    const cookie = setCookie.split(";")[0];
    check(
      `${item.kind}: owner signs in`,
      login.ok && cookie.startsWith("kept_session="),
      `status ${login.status}`,
    );
    ownerCookies[item.kind] = cookie;
    shopSlugs[item.kind] = shop.slug;

    const setupPage = await fetch(`${base}/join/${shop.slug}?new=1`, { headers: { cookie } });
    const setupHtml = await setupPage.text();
    check(
      `${item.kind}: owner sees the setup panel`,
      setupPage.ok &&
        setupHtml.includes("Your shop is live") &&
        setupHtml.includes("Open the counter") &&
        setupHtml.includes("Print the poster"),
      `status ${setupPage.status}`,
    );
    check(
      `${item.kind}: setup panel links to the counter and poster`,
      setupHtml.includes('href="/counter"') && setupHtml.includes('href="/counter/poster"'),
    );
    check(
      `${item.kind}: setup panel keeps the join page`,
      setupHtml.includes(shopName) && setupHtml.includes(item.heading),
    );

    const plainJoin = await fetch(`${base}/join/${shop.slug}`, { headers: { cookie } });
    const plainHtml = await plainJoin.text();
    check(
      `${item.kind}: setup panel needs ?new=1`,
      plainJoin.ok && !plainHtml.includes("Your shop is live"),
      `status ${plainJoin.status}`,
    );

    const posterPage = await fetch(`${base}/counter/poster`, { headers: { cookie } });
    const posterHtml = await posterPage.text();
    check(
      `${item.kind}: the setup panel poster link works`,
      posterPage.ok && posterHtml.includes("Point your phone camera here"),
      `status ${posterPage.status}`,
    );

    const counterPage = await fetch(`${base}/counter`, { headers: { cookie } });
    const counterHtml = await counterPage.text();
    check(
      `${item.kind}: counter uses the kind`,
      counterPage.ok && counterHtml.includes(shopName) && counterHtml.includes(item.counter),
      `status ${counterPage.status}`,
    );

    const joined = await fetch(`${base}/api/demo/join`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ shop: shop.slug, name: "Check Guest" }),
    });
    const card = await readJson(joined);
    check(
      `${item.kind}: customer joins with the kind`,
      joined.ok && card.kind === item.kind && Boolean(card.serial),
      `status ${joined.status} · kind ${card.kind ?? "none"}`,
    );
  }

  const crossed = await fetch(`${base}/join/${shopSlugs.points}?new=1`, {
    headers: { cookie: ownerCookies.stamps },
  });
  const crossedHtml = await crossed.text();
  check(
    "the setup panel belongs to one shop",
    crossed.ok && !crossedHtml.includes("Your shop is live"),
    `stamps owner on the points join page · status ${crossed.status}`,
  );

  const duplicate = await fetch(`${base}/api/demo/signup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      shopName: `Signup Check Duplicate ${stamp}`,
      ownerName: "Signup Check Owner",
      email: firstEmails[0],
      password,
      kind: "stamps",
      reward: "A free test coffee",
    }),
  });
  const duplicateBody = await readJson(duplicate);
  check(
    "a repeated email is refused",
    duplicate.status === 422 && /already has a shop/i.test(duplicateBody.error ?? ""),
    duplicateBody.error ?? `status ${duplicate.status}`,
  );

  const cards = await fetch(`${base}/cards`);
  const cardsHtml = await cards.text();
  check("the /cards demo still answers", cards.ok && cardsHtml.includes("Which card"), `status ${cards.status}`);

  const demoJoin = await fetch(`${base}/join/marlow-coffee`);
  const demoHtml = await demoJoin.text();
  check(
    "the stamp demo shop still answers",
    demoJoin.ok && demoHtml.includes("Get your stamp card"),
    `status ${demoJoin.status}`,
  );

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The check could not run: ${error instanceof Error ? error.message : String(error)}`);
  console.error(`Is the server running at ${base}?`);
  process.exit(1);
}
