/**
 * Checks that the schema the app creates on boot (SCHEMA in src/lib/db.ts)
 * matches the schema built by the SQL files in migrations/.
 *
 * Both are applied, in order, to separate throwaway in-memory databases. The
 * resulting tables, columns (type, nullability and default), constraints and
 * indexes are read back from the catalogs and compared, so later migrations
 * that alter earlier tables are included.
 *
 * Row level security and policies are not compared: only migrations/ sets them.
 *
 * Usage: npm run check:schema
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Reads the SCHEMA template literal from src/lib/db.ts as the app would see it. */
function readBootSchema() {
  const source = fs.readFileSync(path.join(root, "src", "lib", "db.ts"), "utf8");
  const marker = "const SCHEMA = `";
  const start = source.indexOf(marker);
  if (start < 0) throw new Error("Could not find SCHEMA in src/lib/db.ts.");
  const from = start + marker.length - 1;
  let end = from + 1;
  while (end < source.length && !(source[end] === "`" && source[end - 1] !== "\\")) end += 1;
  const literal = source.slice(from, end + 1);
  if (literal.includes("${")) {
    throw new Error("SCHEMA in src/lib/db.ts uses a template value; update check-schema.mjs to handle it.");
  }
  return new Function(`return ${literal};`)();
}

function migrationFiles() {
  const dir = path.join(root, "migrations");
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => ({ name, sql: fs.readFileSync(path.join(dir, name), "utf8") }));
}

async function describe(statements) {
  const db = new PGlite();
  await db.waitReady;
  for (const sql of statements) await db.exec(sql);
  const rows = async (sql) => (await db.query(sql)).rows;

  const items = new Map();
  const tables = await rows(
    `select table_name from information_schema.tables
      where table_schema = 'public' and table_type = 'BASE TABLE'`,
  );
  for (const t of tables) items.set(`table ${t.table_name}`, "present");

  const columns = await rows(
    `select c.table_name, c.column_name, format_type(a.atttypid, a.atttypmod) as type,
            a.attnotnull as not_null,
            pg_get_expr(d.adbin, d.adrelid) as default_value
       from information_schema.columns c
       join pg_class cl on cl.relname = c.table_name and cl.relnamespace = 'public'::regnamespace
       join pg_attribute a on a.attrelid = cl.oid and a.attname = c.column_name
       left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
      where c.table_schema = 'public'`,
  );
  for (const c of columns) {
    items.set(
      `column ${c.table_name}.${c.column_name}`,
      `${c.type}${c.not_null ? " not null" : ""}${c.default_value === null ? "" : ` default ${c.default_value}`}`,
    );
  }

  const constraints = await rows(
    `select conrelid::regclass::text as table_name, pg_get_constraintdef(oid) as definition
       from pg_constraint where connamespace = 'public'::regnamespace and contype <> 'n'`,
  );
  for (const c of constraints) {
    const table = c.table_name.replace(/^public\./, "").replaceAll('"', "");
    // Primary keys and unique constraints also appear as indexes below.
    items.set(`constraint ${table}: ${c.definition}`, "present");
  }

  const indexes = await rows(`select indexname, indexdef from pg_indexes where schemaname = 'public'`);
  for (const i of indexes) {
    items.set(`index ${i.indexname}`, i.indexdef.replace(/\bpublic\./g, ""));
  }

  await db.close();
  return items;
}

let failures = 0;
function fail(line) {
  failures += 1;
  console.log(`FAIL  ${line}`);
}

try {
  const files = migrationFiles();
  if (files.length === 0) throw new Error("No .sql files found in migrations/.");

  const boot = await describe([readBootSchema()]);
  const migrated = await describe(files.map((f) => f.sql));

  for (const [key, value] of boot) {
    if (!migrated.has(key)) fail(`${key} is in SCHEMA but not in migrations/`);
    else if (migrated.get(key) !== value) {
      fail(`${key} differs: SCHEMA has "${value}", migrations/ has "${migrated.get(key)}"`);
    }
  }
  for (const key of migrated.keys()) {
    if (!boot.has(key)) fail(`${key} is in migrations/ but not in SCHEMA`);
  }

  const tables = [...boot.keys()].filter((k) => k.startsWith("table ")).length;
  console.log(
    `Compared ${tables} tables from SCHEMA with ${files.length} migration file(s): ${files.map((f) => f.name).join(", ")}`,
  );
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

console.log(failures === 0 ? "RESULT: schema matches" : `RESULT: ${failures} schema difference(s)`);
process.exit(failures === 0 ? 0 : 1);
