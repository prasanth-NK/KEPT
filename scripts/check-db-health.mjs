/**
 * Verifies:
 *  1. Production mode refuses to fall back to a temporary PGlite database.
 *  2. /api/health returns 503 with ok=false when the database is unavailable
 *     and hides internal details in production.
 *
 * Usage: node scripts/check-db-health.mjs
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { register } from "node:module";
import { spawn } from "node:child_process";

const root = process.cwd();
const srcRoot = path.join(root, "src");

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

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "kept-health-"));
try {
  // 1. Refuse temporary database fallback in production when no Postgres is configured
  process.env.NODE_ENV = "production";
  delete process.env.DATABASE_URL;
  delete process.env.AMPLIFY_BACKEND_BRANCH_ARN;
  delete process.env.AMPLIFY_DATABASE_HOST;
  delete process.env.AMPLIFY_BACKEND_URL;
  process.env.DATABASE_DIR = path.join(tempDir, "should-not-exist");

  const { db } = await import("../src/lib/db.ts");
  let refused = false;
  try {
    await db();
  } catch (error) {
    refused = error instanceof Error && /PostgreSQL is not configured/i.test(error.message);
  }
  check("production refuses temp database fallback", refused);

  // 2. Real production server (/api/health) returns 503 when DB is unavailable
  const port = 3115;
  const prodServer = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    {
      cwd: root,
      env: {
        ...process.env,
        NODE_ENV: "production",
        DATABASE_URL: "",
        DATABASE_DIR: path.join(tempDir, "never-created"),
        CERTS_DIR: path.join(tempDir, "certs"),
        NEXT_TELEMETRY_DISABLED: "1",
      },
      stdio: "ignore",
    },
  );
  try {
    let healthRes = null;
    for (let i = 0; i < 30; i++) {
      try {
        healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
        break;
      } catch {}
      await new Promise((r) => setTimeout(r, 250));
    }
    const body = healthRes ? await healthRes.json() : {};
    check(
      "/api/health returns 503 when production DB is missing",
      healthRes?.status === 503 && body.ok === false && body.database === false,
      `status ${healthRes?.status}, ok=${body.ok}, db=${body.database}`,
    );
    check(
      "/api/health hides raw DB errors in production",
      body.databaseError === "database_unavailable",
      body.databaseError,
    );
  } finally {
    prodServer.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 300));
  }
} finally {
  await fs.rm(tempDir, { recursive: true, force: true });
}

console.log(failures === 0 ? "RESULT: all DB health checks passed" : `RESULT: ${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
