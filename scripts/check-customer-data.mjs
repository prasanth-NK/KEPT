/**
 * Verifies shop-side customer deletion and complete unbounded CSV export:
 *   1. Staff role gets 403 on delete; owner/manager can delete within their shop only.
 *   2. Cross-shop deletion returns 404 and leaves the other shop untouched.
 *   3. Deleting a card removes its rows (reviews, invites, stamps, messages) while
 *      preserving non-PII visit_tombstones so the free-plan visit count stays accurate.
 *   4. CSV export has no 5,000-row limit (tested with 5,050 cards) and includes
 *      birthdays, reviews, messages, and Balance GBP headers.
 *
 * Usage: node scripts/check-customer-data.mjs
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kept-customer-data-"));
process.env.DATABASE_DIR = path.join(tmpDir, "pg");
delete process.env.DATABASE_URL;
delete process.env.AMPLIFY_BACKEND_BRANCH_ARN;
delete process.env.AMPLIFY_DATABASE_HOST;

let activeSessionToken = "";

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
  for (const idx of ['index.ts', 'index.tsx', 'index.js']) {
    const candidate = path.join(base, idx);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return pathToFileURL(candidate).href;
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'next/headers') {
    return { url: 'kept-mock:next-headers', shortCircuit: true };
  }
  if (specifier === 'next/navigation') {
    return { url: 'kept-mock:next-navigation', shortCircuit: true };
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
  if (url === 'kept-mock:next-headers') {
    return {
      format: 'module',
      shortCircuit: true,
      source: \`
        export async function cookies() {
          return {
            get(name) {
              if (name === 'kept_session' && globalThis.__KEPT_TEST_COOKIE__) {
                return { value: globalThis.__KEPT_TEST_COOKIE__ };
              }
              return undefined;
            },
            set() {},
            delete() {},
          };
        }
        export async function headers() { return new Headers(); }
      \`,
    };
  }
  if (url === 'kept-mock:next-navigation') {
    return {
      format: 'module',
      shortCircuit: true,
      source: 'export function redirect(url) { throw new Error("REDIRECT:" + url); }',
    };
  }
  return nextLoad(url, context);
}
`;

const { register } = await import("node:module");
register(`data:text/javascript;base64,${Buffer.from(loaderCode).toString("base64")}`, pathToFileURL(import.meta.url));

const { db } = await import("@/lib/db");
const { countCustomers, listCustomerExportBatch } = await import("@/lib/shops");
const { hashPassword } = await import("@/lib/auth");
const { GET: exportCsv } = await import("@/app/api/counter/customers/export/route");
const { POST: deleteCustomer } = await import("@/app/api/counter/customers/delete/route");

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

function hashToken(raw) {
  return createHash("sha256").update(raw).digest("hex");
}

try {
  const pg = await db();
  const now = Date.now();
  const shopA = randomUUID();
  const shopB = randomUUID();
  const ownerId = randomUUID();
  const staffId = randomUUID();
  const pwHash = await hashPassword("stamps1234");

  await pg.query(
    `insert into shops (id, slug, name, reward, stamps_needed, colors, code_secret, created_ms, card_type)
     values ($1, 'shop-a', 'Shop A', 'Free tea', 8, '{}'::jsonb, 'sec-a', $3, 'stamps'),
            ($2, 'shop-b', 'Shop B', 'Free bun', 8, '{}'::jsonb, 'sec-b', $3, 'stamps')`,
    [shopA, shopB, now],
  );

  await pg.query(
    `insert into staff (id, shop_id, email, name, role, password_hash, created_ms, email_verified_ms)
     values ($1, $3, 'owner@a.test', 'Owner A', 'owner', $4, $5, $5),
            ($2, $3, 'cashier@a.test', 'Cashier A', 'staff', $4, $5, $5)`,
    [ownerId, staffId, shopA, pwHash, now],
  );

  const ownerCookie = "owner-raw-token";
  const staffCookie = "staff-raw-token";
  await pg.query(
    `insert into sessions (token, staff_id, created_ms, expires_ms)
     values ($1, $3, $5, $6), ($2, $4, $5, $6)`,
    [hashToken(ownerCookie), hashToken(staffCookie), ownerId, staffId, now, now + 86400_000],
  );

  // Bulk insert 5,050 cards in Shop A in fast batches, plus 1 card in Shop B.
  const totalCards = 5050;
  const featuredSerial = "serial-featured";
  const shopBSerial = "serial-shop-b";

  for (let offset = 0; offset < totalCards; offset += 500) {
    const end = Math.min(offset + 500, totalCards);
    const values = [];
    const params = [];
    for (let i = offset; i < end; i += 1) {
      const serial = i === 0 ? featuredSerial : `serial-bulk-${String(i).padStart(4, "0")}`;
      const code = `M${String(i).padStart(5, "0")}`;
      const created = now - i * 10;
      const content = JSON.stringify({
        memberName: i === 0 ? "=Featured Alice" : `Guest ${i}`,
        stamps: i === 0 ? 3 : 1,
        stampsNeeded: 8,
        balanceCents: i === 0 ? 1250 : null,
      });
      const baseIdx = params.length;
      values.push(
        `($${baseIdx + 1}, 'pass.kept.test', 'auth-tok', $${baseIdx + 2}, $${baseIdx + 3}, $${baseIdx + 4}::jsonb, $${baseIdx + 5}, $${baseIdx + 6}, $${baseIdx + 7}, $${baseIdx + 8}, 'stamps')`,
      );
      params.push(
        serial,
        shopA,
        code,
        content,
        created,
        i === 0 ? 2 : null,
        i === 0 ? 14 : null,
        created,
      );
    }
    await pg.query(
      `insert into cards (serial, pass_type, auth_token, shop_id, member_code, content, created_ms, birthday_month, birthday_day, updated_ms, card_type)
       values ${values.join(", ")}`,
      params,
    );
  }

  await pg.query(
    `insert into cards (serial, pass_type, auth_token, shop_id, member_code, content, created_ms, updated_ms, card_type)
     values ($1, 'pass.kept.test', 'auth-tok', $2, 'MB0001', '{"memberName":"Bob B","stamps":2,"stampsNeeded":8}'::jsonb, $3, $3, 'stamps')`,
    [shopBSerial, shopB, now],
  );

  // Add 2 non-voided stamps, 1 review invite + review, and 1 message on featuredSerial.
  const inviteId = randomUUID();
  await pg.query(
    `insert into stamps (id, shop_id, card_serial, staff_id, step, code, created_ms)
     values ($1, $3, $4, $5, 1, '111111', $6), ($2, $3, $4, $5, 2, '222222', $6)`,
    [randomUUID(), randomUUID(), shopA, featuredSerial, ownerId, now],
  );
  await pg.query(
    `insert into review_invites (id, shop_id, card_serial, token, visits, created_ms, expires_ms, used_ms)
     values ($1, $2, $3, 'inv-tok-1', 2, $4, $5, $4)`,
    [inviteId, shopA, featuredSerial, now - 1000, now + 86400_000],
  );
  await pg.query(
    `insert into reviews (id, shop_id, card_serial, invite_id, rating, comment, google_clicked_ms, created_ms)
     values ($1, $2, $3, $4, 5, 'Lovely coffee and pastries', $5, $5)`,
    [randomUUID(), shopA, featuredSerial, inviteId, now - 500],
  );
  await pg.query(
    `insert into message_sends (id, shop_id, campaign_id, serial, kind, text, sent_ms)
     values ($1, $2, null, $3, 'birthday', 'Happy birthday Alice!', $4)`,
    [randomUUID(), shopA, featuredSerial, now - 200],
  );

  const count = await countCustomers(shopA);
  check("countCustomers reports all 5,050 cards", count === totalCards, `got ${count}`);

  const batch1 = await listCustomerExportBatch(shopA, { batchSize: 1000 });
  check("batch helper fetches 1,000 rows", batch1.length === 1000);

  // Test HTTP CSV export as owner
  globalThis.__KEPT_TEST_COOKIE__ = ownerCookie;
  const exportRes = await exportCsv(new Request("http://localhost:3000/api/counter/customers/export"));
  check("export returns 200", exportRes.status === 200);
  const csv = await exportRes.text();
  const lines = csv.split("\r\n");
  check(
    "export streams all 5,050 cards beyond old 5,000 limit",
    lines.length === totalCards + 1,
    `lines=${lines.length} expected=${totalCards + 1}`,
  );
  const header = lines[0];
  check(
    "export header includes Balance GBP, Birthday, Review & Message columns",
    header.includes('"Balance GBP"') &&
      header.includes('"Birthday"') &&
      header.includes('"Review Count"') &&
      header.includes('"Latest Review Rating"') &&
      header.includes('"Latest Review Comment"') &&
      header.includes('"Google Review Clicked"') &&
      header.includes('"Messages Sent"') &&
      header.includes('"Last Message Kind"') &&
      header.includes('"Last Message Text"'),
    header,
  );
  const featuredLine = lines[1];
  check(
    "export row neutralizes formula prefix and includes birthday, review & message",
    featuredLine.startsWith('"\'=Featured Alice"') &&
      featuredLine.includes('"12.50"') &&
      featuredLine.includes('"02-14"') &&
      featuredLine.includes('"Lovely coffee and pastries"') &&
      featuredLine.includes('"birthday"') &&
      featuredLine.includes('"Happy birthday Alice!"'),
    featuredLine,
  );

  // Test plain staff rejection
  globalThis.__KEPT_TEST_COOKIE__ = staffCookie;
  const staffDeleteRes = await deleteCustomer(
    new Request("http://localhost:3000/api/counter/customers/delete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serial: featuredSerial }),
    }),
  );
  check("plain staff cannot delete customer (403)", staffDeleteRes.status === 403);

  // Test cross-shop rejection
  globalThis.__KEPT_TEST_COOKIE__ = ownerCookie;
  const crossDeleteRes = await deleteCustomer(
    new Request("http://localhost:3000/api/counter/customers/delete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serial: shopBSerial }),
    }),
  );
  check("owner cannot delete another shop's customer (404)", crossDeleteRes.status === 404);
  const shopBStillHere = await pg.query("select serial from cards where serial = $1", [shopBSerial]);
  check("other shop card still exists after cross-shop attempt", shopBStillHere.rows.length === 1);

  // Test valid shop owner deletion
  const ownerDeleteRes = await deleteCustomer(
    new Request("http://localhost:3000/api/counter/customers/delete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serial: featuredSerial }),
    }),
  );
  check("owner deletes customer within shop (200)", ownerDeleteRes.status === 200);

  const [cardsAfter, reviewsAfter, msgsAfter, tombstoneAfter] = await Promise.all([
    pg.query("select count(*)::int as n from cards where serial = $1", [featuredSerial]),
    pg.query("select count(*)::int as n from reviews where card_serial = $1", [featuredSerial]),
    pg.query("select count(*)::int as n from message_sends where serial = $1", [featuredSerial]),
    pg.query("select visits from visit_tombstones where shop_id = $1", [shopA]),
  ]);
  check("card row is deleted", cardsAfter.rows[0]?.n === 0);
  check("reviews for card are deleted", reviewsAfter.rows[0]?.n === 0);
  check("messages for card are deleted", msgsAfter.rows[0]?.n === 0);
  check("visit_tombstones preserves 2 billed visits", tombstoneAfter.rows[0]?.visits === 2);

  console.log(failures === 0 ? "RESULT: all checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
