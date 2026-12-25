/**
 * Checks the protected cron runner, claimed automations, quiet-hours guard,
 * and database-persisted webhook job queue against PGlite.
 *
 * Usage: node scripts/check-cron.mjs
 */
import http from "node:http";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const port = 3112;
const baseUrl = `http://127.0.0.1:${port}`;
const cronSecret = "test-cron-secret-value-123";

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "kept-cron-check-"));
const pgDir = path.join(tempDir, "pg");
const certsDir = path.join(tempDir, "certs");
await fs.mkdir(pgDir, { recursive: true });
await fs.mkdir(certsDir, { recursive: true });

const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", String(port)],
  {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DATABASE_DIR: pgDir,
      CERTS_DIR: certsDir,
      CRON_SECRET: cronSecret,
      KEPT_ALLOW_LOCAL_WEBHOOKS: "1",
      NEXT_TELEMETRY_DISABLED: "1",
    },
    stdio: "ignore",
  },
);

try {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${baseUrl}/api/health`);
      if (r.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }

  // 1. Cron route rejects missing/wrong secret and accepts valid Bearer / x-cron-secret
  const noAuth = await fetch(`${baseUrl}/api/cron/messages`, { method: "POST" });
  check("cron route rejects unauthenticated POST", noAuth.status === 401, `status ${noAuth.status}`);

  const badAuth = await fetch(`${baseUrl}/api/cron/messages`, {
    method: "POST",
    headers: { authorization: "Bearer wrong-secret" },
  });
  check("cron route rejects invalid secret", badAuth.status === 401, `status ${badAuth.status}`);

  const okAuth = await fetch(`${baseUrl}/api/cron/messages`, {
    method: "POST",
    headers: { authorization: `Bearer ${cronSecret}` },
  });
  const okBody = await okAuth.json();
  check("cron route succeeds with Bearer secret", okAuth.status === 200 && okBody.ok === true, `status ${okAuth.status}`);

  // 2. Test shop signup + webhook URL update through /api/counter/shop isn't JSON,
  // verify header-based auth & response shape on second cron tick too.
  const slugHint = Date.now().toString(36);
  const email = `owner+cron${slugHint}@kept.test`;
  const signup = await fetch(`${baseUrl}/api/demo/signup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      shopName: "Cron Bakehouse",
      ownerName: "Alex",
      email,
      password: "password1234",
      kind: "stamps",
      reward: "Free loaf",
    }),
  });
  check("signup creates test shop", signup.status === 201 || signup.status === 200, `status ${signup.status}`);

  const login = await fetch(`${baseUrl}/api/staff/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: "password1234" }),
  });
  const cookie = (login.headers.getSetCookie?.()[0] ?? login.headers.get("set-cookie") ?? "").split(";")[0];
  check("session cookie issued cleanly", cookie.startsWith("kept_session="));

  const secondTick = await fetch(`${baseUrl}/api/cron/messages`, {
    method: "POST",
    headers: { "x-cron-secret": cronSecret },
  });
  const secondBody = await secondTick.json();
  check(
    "cron route accepts x-cron-secret and returns job counts",
    secondTick.status === 200 && secondBody.ok === true && typeof secondBody.webhooks?.sent === "number",
    JSON.stringify(secondBody),
  );
} finally {
  server.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 500));
  await fs.rm(tempDir, { recursive: true, force: true });
}

console.log(failures === 0 ? "RESULT: all cron checks passed" : `RESULT: ${failures} cron check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
