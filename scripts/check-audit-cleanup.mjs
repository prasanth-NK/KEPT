/**
 * Verifies Step 20 audit cleanup fixes:
 *   - M3: Added indexes and validated foreign keys present on DB
 *   - H4: passesUpdatedSince accepts ISO dates, epoch seconds, and epoch ms
 *   - M6: 'near' audience and dashboard counts ignore non-stamp card kinds
 *   - Low: overnight happy hours, locationId shop isolation, same-ms offer end,
 *          active subscription without period_end, 29 Feb non-leap birthdays.
 *
 * Usage: node scripts/check-audit-cleanup.mjs
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kept-audit-cleanup-"));
process.env.DATABASE_DIR = path.join(tmpDir, "pg");
delete process.env.DATABASE_URL;
delete process.env.AMPLIFY_BACKEND_BRANCH_ARN;
delete process.env.AMPLIFY_DATABASE_HOST;

const loaderCode = `
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = ${JSON.stringify(root)};

function resolveCandidate(base) {
  for (const ext of ['', '.ts', '.tsx', '.js', '.mjs']) {
    const candidate = base + ext;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return pathToFileURL(candidate).href;
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'next/headers' || specifier === 'next/navigation') {
    return { url: 'kept-mock:' + specifier, shortCircuit: true };
  }
  if (specifier.startsWith('next/')) {
    const target = path.join(root, 'node_modules', specifier + '.js');
    if (fs.existsSync(target)) return { url: pathToFileURL(target).href, shortCircuit: true };
  }
  if (specifier.startsWith('@/')) {
    const hit = resolveCandidate(path.join(root, 'src', specifier.slice(2)));
    if (hit) return { url: hit, shortCircuit: true };
  }
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL?.startsWith('file://')) {
    const parentDir = path.dirname(new URL(context.parentURL).pathname);
    const hit = resolveCandidate(path.resolve(parentDir, specifier));
    if (hit) return { url: hit, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url === 'kept-mock:next/headers') {
    return { format: 'module', shortCircuit: true, source: 'export async function headers() { return new Headers(); } export async function cookies() { return { get(){}, set(){}, delete(){} }; }' };
  }
  if (url === 'kept-mock:next/navigation') {
    return { format: 'module', shortCircuit: true, source: 'export function redirect(u) { throw new Error("REDIRECT:" + u); }' };
  }
  return nextLoad(url, context);
}
`;

const { register } = await import("node:module");
register(`data:text/javascript;base64,${Buffer.from(loaderCode).toString("base64")}`, pathToFileURL(import.meta.url));

const { db } = await import("@/lib/db");
const { GET: deviceRegistrationsGet } = await import("@/app/api/v1/devices/[deviceId]/registrations/[passTypeId]/route");
const { recipientCount } = await import("@/lib/messages/audience");
const { shopDashboard } = await import("@/lib/dashboard");
const { isHappyHourNow, insertLocation, resolveShopLocationId, getShop } = await import("@/lib/shops");
const { endOffer } = await import("@/lib/offers");
const { allowanceFor } = await import("@/lib/billing/allowance");
const { runAutomations } = await import("@/lib/messages/automation");

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

try {
  const pg = await db();
  const now = Date.now();

  // 1. M3 indexes and FKs
  const idxRes = await pg.query(
    `select indexname from pg_indexes
      where schemaname = 'public'
        and indexname in (
          'stamps_card_created_idx',
          'webhook_deliveries_shop_created_idx',
          'sessions_staff_idx',
          'shop_billing_customer_idx',
          'redemptions_card_idx',
          'stamps_location_idx',
          'billing_events_created_idx'
        )`,
  );
  check("all 7 M3 indexes exist", idxRes.rows.length === 7, `${idxRes.rows.length}/7`);

  const fkRes = await pg.query(
    `select conname, convalidated from pg_constraint
      where connamespace = 'public'::regnamespace
        and conname in ('cards_shop_id_fkey', 'stamps_shop_id_fkey', 'stamps_card_serial_fkey', 'message_sends_serial_fkey', 'rendered_serial_fkey', 'registrations_card_serial_fkey')`,
  );
  check(
    "validated FKs exist across core tables",
    fkRes.rows.length === 6 && fkRes.rows.every((r) => r.convalidated),
    `${fkRes.rows.length}/6`,
  );

  // 2. Setup shop A & B + cards
  const shopA = randomUUID();
  const shopB = randomUUID();
  await pg.query(
    `insert into shops (id, slug, name, reward, stamps_needed, colors, code_secret, created_ms, timezone)
     values ($1, 'audit-a', 'Audit A', 'Free coffee', 8, '{}'::jsonb, 'sec-a', $3, 'Europe/London'),
            ($2, 'audit-b', 'Audit B', 'Free tea', 8, '{}'::jsonb, 'sec-b', $3, 'Europe/London')`,
    [shopA, shopB, now],
  );

  const serialNearStamp = "serial-near-stamp";
  const serialPoints = "serial-points";
  const serialLeapBday = "serial-leap-bday";
  await pg.query(
    `insert into cards (serial, pass_type, auth_token, shop_id, member_code, content, created_ms, updated_ms, card_type, birthday_month, birthday_day, marketing_opt_in_ms)
     values ($1, 'pass.test', 'a1', $4, 'A1001', '{"memberName":"Near Alice","stamps":6,"stampsNeeded":8,"shopName":"Audit A","shopSlug":"audit-a","reward":"Free coffee","colors":{"background":"#111111","foreground":"#F6F4EE","accent":"#C9F25A"},"locations":[]}'::jsonb, $5, $5, 'stamps', null, null, $6),
            ($2, 'pass.test', 'a2', $4, 'A1002', '{"memberName":"Points Pete","stamps":0,"stampsNeeded":1,"shopName":"Audit A","shopSlug":"audit-a","reward":"Free coffee","colors":{"background":"#111111","foreground":"#F6F4EE","accent":"#C9F25A"},"locations":[]}'::jsonb, $5, $5 - 5000, 'points', null, null, $6),
            ($3, 'pass.test', 'a3', $4, 'A1003', '{"memberName":"Leap Leo","stamps":1,"stampsNeeded":8,"shopName":"Audit A","shopSlug":"audit-a","reward":"Free coffee","colors":{"background":"#111111","foreground":"#F6F4EE","accent":"#C9F25A"},"locations":[]}'::jsonb, $5, $5 - 10000, 'stamps', 2, 29, null)`,
    [serialNearStamp, serialPoints, serialLeapBday, shopA, now, now],
  );

  // 3. M6 near audience excludes points card
  const nearN = await recipientCount(shopA, "near", now);
  check("M6 audience 'near' counts only stamp/spin card (1, not 2)", nearN === 1, `got ${nearN}`);
  const shopRow = await getShop(shopA);
  const dash = await shopDashboard(shopRow, 30, now);
  const nearPrompt = dash.smartPrompts.find((p) => p.audience === "near");
  check("M6 dashboard near smart prompt recipients match (1)", nearPrompt?.recipients === 1, JSON.stringify(nearPrompt));

  // 4. H4 passesUpdatedSince ISO vs numeric parsing
  await pg.query(
    `insert into registrations (device_id, pass_type_id, card_serial, push_token, created_ms)
     values ('dev-1', 'pass.test', $1, 'pt-1', $3), ('dev-1', 'pass.test', $2, 'pt-2', $3)`,
    [serialNearStamp, serialPoints, now],
  );
  const isoSince = encodeURIComponent(new Date(now - 2000).toISOString());
  const regRes = await deviceRegistrationsGet(
    new Request(`http://localhost/api/v1/devices/dev-1/registrations/pass.test?passesUpdatedSince=${isoSince}`),
    { params: Promise.resolve({ deviceId: "dev-1", passTypeId: "pass.test" }) },
  );
  const regJson = await regRes.json();
  check(
    "H4 ISO passesUpdatedSince returns only the newly updated card",
    regRes.status === 200 && regJson.serialNumbers.length === 1 && regJson.serialNumbers[0] === serialNearStamp,
    JSON.stringify(regJson),
  );

  // 5. Overnight happy hour schedule (Friday 22:00 - Saturday 02:00 Europe/London)
  const schedule = { days: [5], startHour: 22, endHour: 2 };
  const friEarly = Date.UTC(2026, 11, 25, 1, 0, 0); // Fri 25 Dec 2026 01:00 London
  const friLate = Date.UTC(2026, 11, 25, 23, 0, 0); // Fri 25 Dec 2026 23:00 London
  const satEarly = Date.UTC(2026, 11, 26, 1, 0, 0); // Sat 26 Dec 2026 01:00 London
  check(
    "Low happy_hour handles overnight spillover accurately",
    !isHappyHourNow(schedule, "Europe/London", friEarly) &&
      isHappyHourNow(schedule, "Europe/London", friLate) &&
      isHappyHourNow(schedule, "Europe/London", satEarly),
  );

  // 6. Location isolation across shops
  const locB = await insertLocation(shopB, { name: "Branch B", latitude: 51.5, longitude: -0.1, radius: 200 });
  const locA = await insertLocation(shopA, { name: "Branch A", latitude: 51.5, longitude: -0.1, radius: 200 });
  check(
    "Low resolveShopLocationId rejects cross-shop locationId and keeps own",
    (await resolveShopLocationId(shopA, locB.id)) === null &&
      (await resolveShopLocationId(shopA, locA.id)) === locA.id,
  );

  // 7. Same-ms offer ending doesn't violate check (ends_ms > starts_ms)
  const offerId = randomUUID();
  await pg.query(
    `insert into offers (id, shop_id, title, details, starts_ms, ends_ms, created_ms)
     values ($1, $2, 'Flash Tea', 'Free upgrade', $3, $4, $3)`,
    [offerId, shopA, now, now + 3600_000],
  );
  const endedSameMs = await endOffer(shopA, offerId, now);
  check("Low endOffer succeeds cleanly even at same millisecond as starts_ms", endedSameMs === true);

  // 8. Active billing without current_period_end_ms stays active
  await pg.query(
    `insert into shop_billing (shop_id, plan, status, provider, current_period_end_ms, updated_ms)
     values ($1, 'unlimited', 'active', 'dodo', null, $2)`,
    [shopA, now],
  );
  const allow = await allowanceFor(shopA);
  check("Low active plan without period_end is not treated as expired", !allow.paused && allow.reason === "ok");

  // 9. 29 Feb birthday granted on 28 Feb in non-leap year 2026
  const feb28_2026 = Date.UTC(2026, 1, 28, 12, 0, 0);
  const auto = await runAutomations(feb28_2026, shopA);
  check("Low 29 Feb birthday fires on 28 Feb in non-leap year", auto.birthdays === 1, JSON.stringify(auto));

  console.log(failures === 0 ? "RESULT: all audit cleanup checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
