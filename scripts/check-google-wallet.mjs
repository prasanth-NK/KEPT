/**
 * Checks Google Wallet payloads across all 8 card kinds, live saved-card sync,
 * transient retry scheduling, and the 3-alerts-per-24h limit against PGlite.
 *
 * Usage: node scripts/check-google-wallet.mjs
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { register } from "node:module";

const root = process.cwd();
const srcRoot = path.join(root, "src");

// Resolve TypeScript imports (@/* and relative extensionless .ts) in Node ESM.
register(
  `data:text/javascript,${encodeURIComponent(`
    import { existsSync } from "node:fs";
    import path from "node:path";
    import { fileURLToPath, pathToFileURL } from "node:url";
    const srcRoot = ${JSON.stringify(srcRoot)};
    export async function resolve(specifier, context, nextResolve) {
      if (specifier.startsWith("@/")) {
        const base = path.join(srcRoot, specifier.slice(2));
        for (const ext of ["", ".ts", ".tsx", "/index.ts"]) {
          if (existsSync(base + ext)) {
            return nextResolve(pathToFileURL(base + ext).href, context);
          }
        }
      }
      if ((specifier.startsWith("./") || specifier.startsWith("../")) && !/\\.[a-z]+$/i.test(specifier) && context.parentURL?.startsWith("file:")) {
        const parent = fileURLToPath(context.parentURL);
        const base = path.resolve(path.dirname(parent), specifier);
        for (const ext of [".ts", ".tsx", "/index.ts"]) {
          if (existsSync(base + ext)) {
            return nextResolve(pathToFileURL(base + ext).href, context);
          }
        }
      }
      return nextResolve(specifier, context);
    }
  `)}`,
  pathToFileURL(`${root}/package.json`),
);

const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "kept-gwallet-"));
process.env.DATABASE_DIR = path.join(tempDir, "pg");
await fs.mkdir(process.env.DATABASE_DIR, { recursive: true });

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

const { db } = await import("../src/lib/db.ts");
const { buildGooglePayloads } = await import("../src/lib/wallet/google.ts");
const { markGoogleCardSaved, syncGoogleCardOnUpdate, runDueGoogleSyncs } = await import(
  "../src/lib/wallet/google-sync.ts"
);

const baseState = {
  shopName: "Marlow Coffee",
  shopSlug: "marlow",
  reward: "Free flat white",
  stamps: 3,
  stampsNeeded: 8,
  memberName: "Ana",
  memberCode: "K4M8TA",
  colors: { background: "#1B1917", foreground: "#FFFFFF", accent: "#6EE755" },
  note: "Stamp 3 of 8 added",
  message: "Double stamps Friday",
};

const kinds = [
  { kind: "stamps", expectLabel: "STAMPS", expectBalance: "3 / 8", expectTier: "Stamp card" },
  { kind: "coupon", expectLabel: "COUPON", expectBalance: "Ready", expectTier: "Coupon", reward: "20% off" },
  { kind: "points", expectLabel: "POINTS", expectBalance: "45", expectTier: "Points card", points: 45, pointsNeeded: 60, pointsPerVisit: 15 },
  { kind: "spin", expectLabel: "STAMPS", expectBalance: "8 / 8", expectTier: "Prize wheel", stamps: 8, spinPrizes: [{ label: "Free mug", weight: 1 }], spinPrize: "Free mug" },
  { kind: "levels", expectLabel: "LEVEL", expectBalance: "Regular", expectTier: "Levels card", stamps: 1, levels: [{ name: "Regular", visits: 0, perk: "Free oat milk" }, { name: "VIP", visits: 5, perk: "Free coffee" }] },
  { kind: "prepaid", expectLabel: "BALANCE", expectBalance: "£12.50", expectTier: "Prepaid card", balanceCents: 1250 },
  { kind: "membership", expectLabel: "VISITS LEFT", expectBalance: "4", expectTier: "Membership", visitsLeft: 4, visitsPerPeriod: 6, period: "month", periodEndMs: Date.now() + 10 * 86_400_000 },
  { kind: "pack", expectLabel: "VISITS LEFT", expectBalance: "7", expectTier: "Visit pack", packVisits: 10, visitsLeft: 7, packEndMs: Date.now() + 20 * 86_400_000 },
];

for (const sample of kinds) {
  const state = { ...baseState, ...sample };
  const built = buildGooglePayloads(`test-${sample.kind}`, state, "3388000", "https://example.com/logo.png");
  check(
    `labels match for ${sample.kind}`,
    built.loyaltyPoints?.label === undefined &&
      built.loyaltyObject.loyaltyPoints.label === sample.expectLabel &&
      built.loyaltyObject.loyaltyPoints.balance.string === sample.expectBalance &&
      built.loyaltyClass.rewardsTierLabel === sample.expectTier,
    `${built.loyaltyObject.loyaltyPoints.label}: ${built.loyaltyObject.loyaltyPoints.balance.string} (${built.loyaltyClass.rewardsTierLabel})`,
  );
}

try {
  const pg = await db();
  const shopId = "shop-gw-test";
  const serial = "card-gw-1";
  const now = 1_800_000_000_000;

  await pg.query(
    `insert into shops (id, slug, name, reward, stamps_needed, colors, code_secret, created_ms, card_type)
     values ($1, 'gw-shop', 'GW Shop', 'Free coffee', 8, $2::jsonb, 'test-secret', $3, 'stamps')`,
    [shopId, JSON.stringify(baseState.colors), now],
  );
  await pg.query(
    `insert into cards (serial, pass_type, version, auth_token, content, updated_ms, shop_id, member_code, card_type)
     values ($1, 'pass.test', 2, 'tok', $2::jsonb, $3, $4, 'GW1234', 'stamps')`,
    [serial, JSON.stringify(baseState), now, shopId],
  );

  // Unsaved card skips cleanly
  const unsaved = await syncGoogleCardOnUpdate(serial, { now });
  check("unsaved Google card skips cleanly", unsaved.status === "skipped");

  // Save link visited -> marks saved, subsequent updates patch & notify
  await markGoogleCardSaved(serial, now);
  const calls = [];
  let failNextPatch = false;
  let patchStatus = 200;
  const mockFetch = async (url, init) => {
    const u = String(url);
    calls.push({ method: init?.method, url: u, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (u.endsWith("/addMessage")) {
      return new Response(JSON.stringify({}), { status: 200 });
    }
    if (failNextPatch) {
      failNextPatch = false;
      return new Response("upstream error", { status: patchStatus });
    }
    return new Response(JSON.stringify({ id: serial }), { status: 200 });
  };
  const transport = { fetchImpl: mockFetch, issuerId: "3388000", accessToken: "fake-oauth-token" };

  const first = await syncGoogleCardOnUpdate(serial, { now, transport });
  check("1st update patches card and sends alert", first.status === "synced" && first.alertSent === true);

  const second = await syncGoogleCardOnUpdate(serial, { now: now + 60_000, transport });
  const third = await syncGoogleCardOnUpdate(serial, { now: now + 120_000, transport });
  check("2nd & 3rd updates within 24h send alerts", second.alertSent && third.alertSent);

  // 4th update within 24h: MUST still patch card, MUST NOT send addMessage alert
  const fourth = await syncGoogleCardOnUpdate(serial, { now: now + 180_000, transport });
  check(
    "4th update within 24h patches card without sending a 4th alert",
    fourth.status === "synced" && fourth.alertSent === false && fourth.alertCapped === true,
    JSON.stringify(fourth),
  );

  // After 24h window passes, alerts resume
  const nextDay = await syncGoogleCardOnUpdate(serial, { now: now + 86_400_001, transport });
  check("update after 24h window resumes sending alert", nextDay.status === "synced" && nextDay.alertSent === true);

  // Transient 503 failure -> retries cleanly on runDueGoogleSyncs
  failNextPatch = true;
  patchStatus = 503;
  const failedAttempt = await syncGoogleCardOnUpdate(serial, { now: now + 86_500_000, notify: false, transport });
  check("transient 503 queues job for retry", failedAttempt.status === "retried");

  const retried = await runDueGoogleSyncs(now + 86_600_000, transport);
  check("scheduled retry delivers queued Google card update", retried.synced === 1 && retried.retried === 0, JSON.stringify(retried));

  // Permanent 404 stops retries cleanly
  failNextPatch = true;
  patchStatus = 404;
  const notFound = await syncGoogleCardOnUpdate(serial, { now: now + 86_700_000, notify: false, transport });
  check("404 object not found stops retries cleanly", notFound.status === "failed");
} finally {
  await fs.rm(tempDir, { recursive: true, force: true });
}

console.log(failures === 0 ? "RESULT: all Google Wallet checks passed" : `RESULT: ${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
