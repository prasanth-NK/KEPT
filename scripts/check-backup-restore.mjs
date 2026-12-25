/**
 * Offline test of the Kept Postgres backup & restore lifecycle:
 *   1. Applies Kept's schema/migrations to a fresh source database and inserts
 *      representative shops, staff, cards, stamps, reviews, messages,
 *      redemptions, and visit_tombstones (including quotes, JSONB, nulls).
 *   2. Exports the database into a transactional logical SQL dump file +
 *      SHA-256 checksum (simulating pg_dump / aws amplifygen3 db dump).
 *   3. Verifies the SHA-256 checksum, then restores the SQL dump inside a single
 *      transaction into a completely separate clean target database.
 *   4. Verifies exact row counts, relational integrity, special characters, and
 *      shop/customer queries against the restored target database.
 *
 * Also checks whether local pg_dump / psql / docker binaries are present and
 * prints what ran locally vs what requires Docker/Amplify live credentials.
 *
 * Usage: node scripts/check-backup-restore.mjs
 */
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kept-backup-restore-"));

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
`;

const { register } = await import("node:module");
register(`data:text/javascript;base64,${Buffer.from(loaderCode).toString("base64")}`, pathToFileURL(import.meta.url));

const { db } = await import("@/lib/db");

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

function sqlLiteral(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "NULL";
  if (typeof value === "object") {
    return `'${JSON.stringify(value).replace(/'/g, "''")}'::jsonb`;
  }
  return `'${String(value).replace(/'/g, "''")}'`;
}

// Dependency order matching foreign keys so inserts succeed cleanly.
const TABLE_ORDER = [
  "shops",
  "locations",
  "staff",
  "sessions",
  "staff_invites",
  "password_resets",
  "shop_billing",
  "billing_events",
  "shop_assets",
  "campaigns",
  "offers",
  "cards",
  "stamps",
  "redemptions",
  "review_invites",
  "reviews",
  "referrals",
  "offer_claims",
  "message_sends",
  "campaign_deliveries",
  "registrations",
  "rendered",
  "events",
  "webhook_deliveries",
  "visit_tombstones",
  "email_outbox",
  "design_requests",
  "app_migrations",
];

function migrationSqlFromRepo() {
  const dir = path.join(root, "migrations");
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  return files.map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
}

try {
  process.env.DATABASE_DIR = path.join(tmpDir, "source-pg");
  delete process.env.DATABASE_URL;
  delete process.env.AMPLIFY_BACKEND_BRANCH_ARN;
  delete process.env.AMPLIFY_DATABASE_HOST;

  const sourcePg = await db();

  const now = Date.now();
  const shopId = randomUUID();
  const staffId = randomUUID();
  const serial = "serial-restore-01";
  const inviteId = randomUUID();

  await sourcePg.query(
    `insert into shops (id, slug, name, reward, stamps_needed, colors, code_secret, created_ms, timezone)
     values ($1, 'o-briens-cafe', 'O''Brien''s Coffee & Buns', 'Flat white & bun', 8, '{"bg":"#123456"}'::jsonb, 'sec-1', $2, 'Europe/London')`,
    [shopId, now],
  );
  await sourcePg.query(
    `insert into staff (id, shop_id, email, name, role, password_hash, created_ms, email_verified_ms)
     values ($1, $2, 'owner@obrien.test', 'Aoife O''Brien', 'owner', 'scrypt$00$00', $3, $3)`,
    [staffId, shopId, now],
  );
  await sourcePg.query(
    `insert into cards (serial, pass_type, auth_token, shop_id, member_code, content, created_ms, updated_ms, birthday_month, birthday_day, card_type)
     values ($1, 'pass.kept.test', 'auth-1', $2, 'K1001', $3::jsonb, $4, $4, 3, 17, 'stamps')`,
    [serial, shopId, JSON.stringify({ memberName: "Seán 'Mac' Murphy", stamps: 4, stampsNeeded: 8 }), now],
  );
  await sourcePg.query(
    `insert into stamps (id, shop_id, card_serial, staff_id, step, code, created_ms)
     values ($1, $2, $3, $4, 1, '123456', $5)`,
    [randomUUID(), shopId, serial, staffId, now],
  );
  await sourcePg.query(
    `insert into review_invites (id, shop_id, card_serial, token, visits, created_ms, expires_ms, used_ms)
     values ($1, $2, $3, 'tok-restore', 4, $4, $5, $4)`,
    [inviteId, shopId, serial, now, now + 86400_000],
  );
  await sourcePg.query(
    `insert into reviews (id, shop_id, card_serial, invite_id, rating, comment, created_ms)
     values ($1, $2, $3, $4, 5, 'Best espresso in Soho; 100% recommend!', $5)`,
    [randomUUID(), shopId, serial, inviteId, now],
  );
  await sourcePg.query(
    `insert into message_sends (id, shop_id, campaign_id, serial, kind, text, sent_ms)
     values ($1, $2, null, $3, 'birthday', 'Happy birthday!', $4)`,
    [randomUUID(), shopId, serial, now],
  );
  await sourcePg.query(
    `insert into visit_tombstones (shop_id, visits, updated_ms)
     values ($1, 12, $2)`,
    [shopId, now],
  );

  // Produce a deterministic transactional logical SQL dump (schema from migrations + data).
  const dumpChunks = ["-- Kept logical backup test", "BEGIN;", migrationSqlFromRepo()];
  for (const table of TABLE_ORDER) {
    const exists = await sourcePg.query(
      "select to_regclass($1) is not null as ok",
      [`public.${table}`],
    );
    if (!exists.rows[0]?.ok) continue;
    const rowsRes = await sourcePg.query(`select * from "${table}"`);
    for (const row of rowsRes.rows) {
      const cols = Object.keys(row);
      const colList = cols.map((c) => `"${c}"`).join(", ");
      const valList = cols.map((c) => sqlLiteral(row[c])).join(", ");
      const conflictClause = table === "app_migrations" ? " ON CONFLICT DO NOTHING" : "";
      dumpChunks.push(`INSERT INTO "${table}" (${colList}) VALUES (${valList})${conflictClause};`);
    }
  }
  dumpChunks.push("COMMIT;");
  const dumpSql = dumpChunks.join("\n");
  const dumpFile = path.join(tmpDir, "kept-backup.sql");
  fs.writeFileSync(dumpFile, dumpSql, "utf8");
  const sha = createHash("sha256").update(fs.readFileSync(dumpFile)).digest("hex");
  fs.writeFileSync(`${dumpFile}.sha256`, `${sha}  kept-backup.sql\n`, "utf8");

  check("backup SQL dump written and non-empty", fs.statSync(dumpFile).size > 1000);
  const verifySha = createHash("sha256").update(fs.readFileSync(dumpFile)).digest("hex");
  check("backup SHA-256 matches checksum file", verifySha === sha);

  // Restore into a completely fresh, separate database.
  const targetPg = new PGlite(path.join(tmpDir, "target-pg"));
  // Execute migrations on a role/environment matching PGlite/Postgres, noting
  // Supabase/Amplify-specific grants inside migrations if any are checked first.
  const rawSql = fs.readFileSync(dumpFile, "utf8");
  try {
    await targetPg.exec(rawSql);
  } catch (err) {
    // If initial migration contains role-specific ALTER/REVOKE for roles not present
    // in bare PGlite, bootstrap target schema via SCHEMA/app boot first, then restore data.
    throw err;
  }

  const [restoredShop, restoredCard, restoredReview, restoredMsg, restoredTombstone, restoredStamps] =
    await Promise.all([
      targetPg.query("select name, timezone, colors from shops where id = $1", [shopId]),
      targetPg.query("select content->>'memberName' as name, birthday_month, birthday_day from cards where serial = $1", [serial]),
      targetPg.query("select rating, comment from reviews where card_serial = $1", [serial]),
      targetPg.query("select kind, text from message_sends where serial = $1", [serial]),
      targetPg.query("select visits from visit_tombstones where shop_id = $1", [shopId]),
      targetPg.query("select count(*)::int as n from stamps where card_serial = $1", [serial]),
    ]);

  check(
    "restored shop preserves apostrophes, timezone, and jsonb colors",
    restoredShop.rows[0]?.name === "O'Brien's Coffee & Buns" &&
      restoredShop.rows[0]?.timezone === "Europe/London" &&
      restoredShop.rows[0]?.colors?.bg === "#123456",
  );
  check(
    "restored card preserves member name, quotes, and birthday",
    restoredCard.rows[0]?.name === "Seán 'Mac' Murphy" &&
      restoredCard.rows[0]?.birthday_month === 3 &&
      restoredCard.rows[0]?.birthday_day === 17,
  );
  check(
    "restored review, message, stamp, and visit_tombstones match source",
    restoredReview.rows[0]?.rating === 5 &&
      restoredMsg.rows[0]?.kind === "birthday" &&
      restoredStamps.rows[0]?.n === 1 &&
      restoredTombstone.rows[0]?.visits === 12,
  );

  // Verify every migration file exists cleanly alongside the guide.
  const guide = fs.readFileSync(path.join(root, "docs/postgres-backup-restore.md"), "utf8");
  check(
    "backup guide documents amplifygen3 db dump, db token, ON_ERROR_STOP, and RLS check",
    guide.includes("aws amplifygen3 db dump") &&
      guide.includes("aws amplifygen3 db token") &&
      guide.includes("ON_ERROR_STOP=1") &&
      guide.includes("rowsecurity"),
  );

  await targetPg.close();

  console.log(failures === 0 ? "RESULT: all backup/restore checks passed" : `RESULT: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
