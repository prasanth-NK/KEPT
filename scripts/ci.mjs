/**
 * Runs every local check in the same order as CI:
 *
 *   1. typecheck and production build
 *   2. schema parity between src/lib/db.ts and migrations/
 *   3. a dev server on a free port, with a throwaway database and certificates,
 *      and every check that talks to a running dev server
 *   4. the email and time zone checks, one at a time, after that dev server has
 *      stopped, because each starts its own
 *
 * The checks use the dev-only /api/demo routes, so the server is next dev,
 * not next start. check:uptime and check:email-dns are not run: they need a
 * deployed site and live DNS.
 *
 * Usage: npm run check:all
 *        CHECK_PORT=3200 npm run check:all
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

// Checks that run against the dev server, in this order.
const serverChecks = [
  "verify:pass",
  "simulate",
  "check:counter",
  "check:coupon",
  "check:cards",
  "check:points",
  "check:signup",
  "check:billing",
  "check:design",
  "check:limits",
  "check:design-request",
  "check:card-kinds",
  "check:growth",
  "check:dashboard",
  "check:tenancy",
  "check:allowance",
  "check:flow",
  "check:marketing",
  "check:settings-save",
  "check:counter-rules",
];

const results = [];
let server = null;
let serverLog = "";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function run(label, command, args, env = {}) {
  console.log(`\n===== ${label} =====`);
  const started = Date.now();
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd: root,
      env: { ...process.env, ...env },
      stdio: "inherit",
    });
    child.on("error", (error) => {
      console.error(`${label} could not start: ${error.message}`);
      results.push({ label, ok: false, seconds: "0.0" });
      resolve(false);
    });
    child.on("exit", (code) => {
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      results.push({ label, ok: code === 0, seconds });
      resolve(code === 0);
    });
  });
}

function npmRun(script, args = [], env = {}) {
  return run(`npm run ${script}`, npm, ["run", script, ...(args.length ? ["--", ...args] : [])], env);
}

function portFree(port) {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once("error", () => resolve(false));
    probe.listen(port, "127.0.0.1", () => probe.close(() => resolve(true)));
  });
}

async function pickPort() {
  const wanted = Number(process.env.CHECK_PORT);
  if (Number.isInteger(wanted) && wanted > 0) {
    if (!(await portFree(wanted))) throw new Error(`CHECK_PORT ${wanted} is already in use.`);
    return wanted;
  }
  for (let port = 3100; port < 3200; port += 1) {
    if (await portFree(port)) return port;
  }
  throw new Error("No free port between 3100 and 3199.");
}

async function startServer(port, tempDir) {
  const base = `http://127.0.0.1:${port}`;
  const env = { ...process.env };
  // Keep hosted database settings out, so the checks always use local PGlite.
  for (const key of ["NODE_ENV", "DATABASE_URL", "AMPLIFY_BACKEND_BRANCH_ARN", "AMPLIFY_DATABASE_HOST", "AMPLIFY_BACKEND_URL"]) {
    delete env[key];
  }
  Object.assign(env, {
    DATABASE_DIR: path.join(tempDir, "pg"),
    CERTS_DIR: path.join(tempDir, "certs"),
    NEXT_TELEMETRY_DISABLED: "1",
  });

  console.log(`\n===== starting next dev on ${base} =====`);
  server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", String(port)],
    { cwd: root, env, stdio: ["ignore", "pipe", "pipe"], detached: process.platform !== "win32" },
  );
  server.stdout.on("data", (chunk) => {
    serverLog += chunk.toString();
  });
  server.stderr.on("data", (chunk) => {
    serverLog += chunk.toString();
  });

  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) break;
    try {
      const response = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(5_000) });
      if (response.ok) return base;
    } catch {
      // The dev server is still starting.
    }
    await sleep(1_000);
  }
  console.error(serverLog.slice(-4000));
  throw new Error(`The dev server did not become ready at ${base}.`);
}

async function stopServer() {
  if (!server || server.exitCode !== null) return;
  const exited = new Promise((resolve) => server.once("exit", resolve));
  try {
    if (process.platform !== "win32") process.kill(-server.pid, "SIGTERM");
    else server.kill("SIGTERM");
  } catch {
    // Already gone.
  }
  const timeout = sleep(10_000).then(() => "timeout");
  if ((await Promise.race([exited, timeout])) === "timeout") {
    try {
      if (process.platform !== "win32") process.kill(-server.pid, "SIGKILL");
      else server.kill("SIGKILL");
    } catch {
      // Already gone.
    }
    await exited;
  }
  console.log("\n===== stopped next dev =====");
}

async function main() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "kept-checks-"));
  // verify:pass reads the dev CA from CERTS_DIR, so it must see the same folder as the server.
  const certsDir = path.join(tempDir, "certs");
  try {
    await run("typecheck", npm, ["run", "typecheck"]);
    await run("build", npm, ["run", "build"]);
    await npmRun("check:schema");

    try {
      const base = await startServer(await pickPort(), tempDir);
      for (const script of serverChecks) {
        await npmRun(script, [base], { CERTS_DIR: certsDir });
      }
    } catch (error) {
      results.push({ label: "dev server", ok: false, seconds: "0.0" });
      console.error(error instanceof Error ? error.message : String(error));
    } finally {
      await stopServer();
    }

    // These start their own dev servers and share .next, so they run one at a time.
    await npmRun("check:emails");
    await npmRun("check:timezone");
  } finally {
    await stopServer();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  console.log("\n===== summary =====");
  for (const r of results) console.log(`${r.ok ? "ok  " : "FAIL"}  ${r.label} (${r.seconds}s)`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed === 0 ? "RESULT: all checks passed" : `RESULT: ${failed} step(s) failed`);
  process.exit(failed === 0 ? 0 : 1);
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    await stopServer();
    process.exit(130);
  });
}

await main();
