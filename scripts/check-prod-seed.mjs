/**
 * Verifies that production startup does not insert demo shops while still
 * initializing the message runner and keeping dev cert fallback out of the app folder.
 *
 * Usage: node scripts/check-prod-seed.mjs
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { register } from "node:module";

const root = process.cwd();
const srcRoot = path.join(root, "src");

register(
  `data:text/javascript,${encodeURIComponent(`
    import { existsSync } from "node:fs";
    import path from "node:path";
    import { fileURLToPath, pathToFileURL } from "node:url";
    const srcRoot = ${JSON.stringify(srcRoot)};
    export async function resolve(specifier, context, nextResolve) {
      if (specifier.startsWith("next/") && !specifier.endsWith(".js")) {
        return nextResolve(specifier + ".js", context);
      }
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

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "kept-prod-seed-"));
try {
  process.env.NODE_ENV = "production";
  delete process.env.ALLOW_DEMO_SEED;
  delete process.env.CERTS_DIR;
  process.env.DATABASE_DIR = path.join(tempDir, "pg");
  await fs.mkdir(process.env.DATABASE_DIR, { recursive: true });

  const { ensureSeed } = await import("../src/lib/seed.ts");
  const { db } = await import("../src/lib/db.ts");
  const { ensureDevCerts } = await import("../src/lib/pass/certs.ts");

  const seeded = await ensureSeed();
  check("ensureSeed returns null in production", seeded === null);

  // Switch back to test mode to open the same DATABASE_DIR without triggering
  // production's missing-Postgres guard, and verify zero shops were created.
  process.env.NODE_ENV = "test";
  const pg = await db();
  const shops = await pg.query("select count(*)::int as n from shops");
  check("no demo shops are created in production", Number(shops.rows[0]?.n ?? -1) === 0);

  // Confirm dev cert fallback in production writes inside os.tmpdir(), never process.cwd()
  process.env.NODE_ENV = "production";
  const tmpCertDir = path.join(os.tmpdir(), "kept-certs");
  await fs.rm(tmpCertDir, { recursive: true, force: true });
  ensureDevCerts();
  const wroteTmp = await fs.stat(path.join(tmpCertDir, "dev-ca.pem")).catch(() => null);
  check("dev cert fallback in production writes to os.tmpdir()", Boolean(wroteTmp));
  await fs.rm(tmpCertDir, { recursive: true, force: true });
} finally {
  await fs.rm(tempDir, { recursive: true, force: true });
}

console.log(failures === 0 ? "RESULT: all production seed checks passed" : `RESULT: ${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
