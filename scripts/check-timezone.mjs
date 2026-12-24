/**
 * Checks that new shops start on UK time:
 *
 *   1. the migration files, run in order on a fresh database, leave the
 *      shops.timezone default at Europe/London
 *   2. a shop made before the change keeps Asia/Kolkata after the new
 *      migration and after the app schema (SCHEMA) runs again on that database
 *   3. a shop made through the real signup path gets Europe/London
 *   4. the owner can still pick another listed timezone in shop settings
 *   5. the seeded demo shops keep Asia/Kolkata
 *
 * The script builds an old-style database with PGlite, starts its own dev
 * server on a free port with a clean database folder, and removes that folder
 * when all checks pass.
 *
 * Usage: npm run check:timezone
 */
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdir, readFile, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stamp = Date.now().toString(36);
const password = "stamps1234";
const ownerEmail = `timezone+${stamp}@check.test`;
const dbDir = path.join(root, ".data", `timezone-check-${stamp}`);
const oldSlug = `old-kolkata-${stamp}`;

let failures = 0;
let app;
let appLog = "";
let base = "";

function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

function cookieFrom(response) {
  const setCookie = response.headers.getSetCookie?.()[0] ?? response.headers.get("set-cookie") ?? "";
  return setCookie.split(";")[0];
}

function decodeHtml(value) {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function attr(tag, name) {
  const match = tag.match(new RegExp(`\\s${name}="([^"]*)"`, "i"));
  return match ? match[1] : "";
}

/** Copy every field of a rendered form, as a browser would send it. */
function formFields(form) {
  const body = new FormData();
  for (const match of form.matchAll(/<input\b[^>]*>/gi)) {
    const tag = match[0];
    const name = attr(tag, "name");
    if (!name) continue;
    const type = attr(tag, "type").toLowerCase();
    if ((type === "checkbox" || type === "radio") && !/\schecked(=|\s|>)/i.test(tag)) continue;
    if (type === "file" || type === "submit" || type === "button") continue;
    body.append(name, decodeHtml(attr(tag, "value")) || (type === "checkbox" ? "on" : ""));
  }
  for (const match of form.matchAll(/<textarea\b([^>]*)>([\s\S]*?)<\/textarea>/gi)) {
    const name = attr(match[1], "name");
    if (name) body.append(name, decodeHtml(match[2]));
  }
  for (const match of form.matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/gi)) {
    const name = attr(match[1], "name");
    if (!name) continue;
    const options = [...match[2].matchAll(/<option\b([^>]*)>/gi)];
    const chosen = options.find((o) => /\sselected(=|\s|>|$)/i.test(o[1])) ?? options[0];
    if (chosen) body.append(name, decodeHtml(attr(chosen[1], "value")));
  }
  return body;
}

async function columnDefault(pg) {
  const res = await pg.query(
    `select column_default from information_schema.columns
      where table_schema = 'public' and table_name = 'shops' and column_name = 'timezone'`,
  );
  return res.rows[0]?.column_default ?? null;
}

async function shopTimezone(pg, slug) {
  const res = await pg.query("select timezone from shops where slug = $1", [slug]);
  return res.rows[0]?.timezone ?? null;
}

async function withDb(fn) {
  const pg = new PGlite(dbDir);
  await pg.waitReady;
  try {
    return await fn(pg);
  } finally {
    await pg.close();
  }
}

async function stopApp() {
  if (!app || app.exitCode !== null) return;
  app.kill("SIGTERM");
  for (let i = 0; i < 50 && app.exitCode === null; i += 1) await sleep(100);
  if (app.exitCode === null) app.kill("SIGKILL");
  await sleep(500);
}

async function startApp(port) {
  base = `http://127.0.0.1:${port}`;
  const env = { ...process.env };
  delete env.NODE_ENV;
  delete env.DATABASE_URL;
  Object.assign(env, {
    DATABASE_DIR: dbDir,
    PUBLIC_BASE_URL: base,
    NEXT_TELEMETRY_DISABLED: "1",
  });
  app = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", String(port)],
    { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] },
  );
  app.stdout.on("data", (chunk) => {
    appLog += chunk.toString();
  });
  app.stderr.on("data", (chunk) => {
    appLog += chunk.toString();
  });
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (app.exitCode !== null) break;
    try {
      const response = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(2_000) });
      if (response.ok) return true;
    } catch {
      // The dev server is still compiling.
    }
    await sleep(1_000);
  }
  return false;
}

try {
  // 1. Build a database the old way: only the migrations before this change.
  const files = (await readdir(path.join(root, "migrations"))).filter((f) => f.endsWith(".sql")).sort();
  const initFile = "20261220001259_init_kept_schema.sql";
  const newFiles = files.filter((f) => f > initFile);
  check("a new migration sorts after the original one", newFiles.length >= 1, files.join(", "));

  await mkdir(path.dirname(dbDir), { recursive: true });
  await withDb(async (pg) => {
    for (const file of files.filter((f) => f <= initFile)) {
      await pg.exec(await readFile(path.join(root, "migrations", file), "utf8"));
    }
    const oldDefault = await columnDefault(pg);
    check("before the change the default is Asia/Kolkata", String(oldDefault).includes("Asia/Kolkata"), String(oldDefault));

    await pg.query(
      `insert into shops (id, slug, name, reward, colors, code_secret, created_ms)
       values ($1, $2, 'Old Kolkata Shop', 'A free coffee', '{}'::jsonb, 'secret', $3)`,
      [`old-${stamp}`, oldSlug, Date.now()],
    );
    check("an old shop gets Asia/Kolkata from the old default", (await shopTimezone(pg, oldSlug)) === "Asia/Kolkata");

    for (const file of newFiles) {
      await pg.exec(await readFile(path.join(root, "migrations", file), "utf8"));
    }
    const migratedDefault = await columnDefault(pg);
    check(
      "after the new migration the column default is Europe/London",
      String(migratedDefault).includes("Europe/London"),
      String(migratedDefault),
    );
    check("after the new migration the old shop keeps Asia/Kolkata", (await shopTimezone(pg, oldSlug)) === "Asia/Kolkata");
  });

  // 2. Start the app on that existing database, so SCHEMA runs again on it.
  const port = await freePort();
  if (!(await startApp(port))) throw new Error(`The local dev server did not become ready.\n${appLog}`);

  const home = await fetch(`${base}/`);
  check("the home page answers and seeds the demo shops", home.ok, `status ${home.status}`);

  // 3. A new shop through the real signup path.
  const signup = await fetch(`${base}/api/demo/signup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      shopName: `Timezone Check Shop ${stamp}`,
      ownerName: "Timezone Owner",
      email: ownerEmail,
      password,
      kind: "stamps",
      reward: "A free test coffee",
    }),
  });
  const created = await readJson(signup);
  const newSlug = created.slug;
  check("a new shop is made through signup", signup.status === 201 && Boolean(newSlug), `status ${signup.status}`);

  // 4. The owner opens shop settings and picks another listed timezone.
  let savedOther = false;
  const login = await fetch(`${base}/api/staff/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: ownerEmail, password }),
  });
  const cookie = cookieFrom(login);
  check("the new owner can sign in", login.ok && cookie.startsWith("kept_session="), `status ${login.status}`);

  if (newSlug && cookie) {
    const settings = await fetch(`${base}/counter/shop`, { headers: { cookie }, redirect: "manual" });
    const html = await settings.text();
    const form = [...html.matchAll(/<form\b[\s\S]*?<\/form>/gi)].map((m) => m[0]).find((f) => f.includes('name="timezone"')) ?? "";
    check("shop settings show the timezone list", settings.status === 200 && Boolean(form), `status ${settings.status}`);
    const select = form.match(/<select\b[^>]*name="timezone"[\s\S]*?<\/select>/i)?.[0] ?? "";
    const options = [...select.matchAll(/<option\b([^>]*)>/gi)].map((o) => decodeHtml(attr(o[1], "value")));
    check(
      "the timezone list still offers every zone, including Asia/Kolkata",
      options.includes("Asia/Kolkata") && options.includes("Europe/London") && options.length >= 10,
      options.join(", "),
    );
    const chosen = [...select.matchAll(/<option\b([^>]*)>/gi)].find((o) => /\sselected(=|\s|>|$)/i.test(o[1]));
    check("shop settings show Europe/London for the new shop", chosen && decodeHtml(attr(chosen[1], "value")) === "Europe/London", chosen ? attr(chosen[1], "value") : "none selected");

    if (form) {
      const body = formFields(form);
      body.set("timezone", "Asia/Dubai");
      const response = await fetch(`${base}/counter/shop`, {
        method: "POST",
        body,
        headers: { cookie },
        redirect: "manual",
      });
      savedOther = response.status < 400;
      check("the owner can submit another timezone", savedOther, `status ${response.status}`);
    }
  }

  await stopApp();

  await withDb(async (pg) => {
    const bootDefault = await columnDefault(pg);
    check(
      "after SCHEMA runs again the column default is Europe/London",
      String(bootDefault).includes("Europe/London"),
      String(bootDefault),
    );
    const oldAfter = await shopTimezone(pg, oldSlug);
    check("after SCHEMA runs again the old shop keeps Asia/Kolkata", oldAfter === "Asia/Kolkata", String(oldAfter));

    if (savedOther) {
      const afterSave = newSlug ? await shopTimezone(pg, newSlug) : null;
      check("the shop keeps the timezone the owner picked", afterSave === "Asia/Dubai", String(afterSave));
    }

    const demos = await pg.query("select slug, timezone from shops where slug like 'marlow-%' order by slug");
    check(
      "seeded demo shops keep Asia/Kolkata",
      demos.rows.length > 0 && demos.rows.every((row) => row.timezone === "Asia/Kolkata"),
      demos.rows.map((row) => `${row.slug}=${row.timezone}`).join(", "),
    );
  });

  // The signup value itself is checked on a second fresh shop, because the
  // first one was changed by its owner above.
  if (!(await startApp(port))) throw new Error(`The local dev server did not become ready again.\n${appLog}`);
  const signup2 = await fetch(`${base}/api/demo/signup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      shopName: `Timezone Check Two ${stamp}`,
      ownerName: "Timezone Owner",
      email: `timezone+two+${stamp}@check.test`,
      password,
      kind: "points",
      reward: "A free test bun",
    }),
  });
  const created2 = await readJson(signup2);
  await stopApp();
  await withDb(async (pg) => {
    const zone = created2.slug ? await shopTimezone(pg, created2.slug) : null;
    check("a new signup gets Europe/London", signup2.status === 201 && zone === "Europe/London", String(zone));
    const oldFinal = await shopTimezone(pg, oldSlug);
    check("the old shop still keeps Asia/Kolkata after a restart", oldFinal === "Asia/Kolkata", String(oldFinal));
  });
} catch (error) {
  failures += 1;
  console.error(error instanceof Error ? error.message : error);
  if (appLog) console.error(appLog.slice(-4000));
} finally {
  await stopApp();
}

if (failures === 0) {
  await rm(dbDir, { recursive: true, force: true });
  console.log("\nAll timezone checks passed.");
} else {
  console.log(`\n${failures} timezone check(s) failed. Database kept at ${dbDir}`);
}
process.exit(failures === 0 ? 0 : 1);
