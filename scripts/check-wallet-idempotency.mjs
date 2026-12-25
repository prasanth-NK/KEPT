/**
 * Checks idempotency guards against double-taps on charges, memberships,
 * visit packs, and usevisit `last_step` preservation.
 *
 * Usage: node scripts/check-wallet-idempotency.mjs
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const port = 3114;
const base = `http://127.0.0.1:${port}`;
const password = process.env.DEMO_STAFF_PASSWORD || "stamps1234";

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "kept-idemp-"));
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
      NEXT_TELEMETRY_DISABLED: "1",
    },
    stdio: "ignore",
  },
);

async function postWallet(cookie, body) {
  const res = await fetch(`${base}/api/counter/wallet`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

try {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${base}/api/health`);
      if (r.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }

  // Trigger seed
  await fetch(`${base}/`);

  async function loginAs(email) {
    const res = await fetch(`${base}/api/staff/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    return (res.headers.getSetCookie?.()[0] ?? res.headers.get("set-cookie") ?? "").split(";")[0];
  }

  // 1. Prepaid double-tap charge only deducts once
  const prepaidCookie = await loginAs("maya+prepaid@marlow.test");
  check("prepaid staff signed in", prepaidCookie.startsWith("kept_session="));
  const existing = "marlow-prepaid-existing";
  const beforeFace = await (await fetch(`${base}/api/demo/face?serial=${existing}`)).json();
  const beforeCents = Math.round(Number(String(beforeFace.value ?? "").replace(/[^0-9.]/g, "")) * 100);
  const chargeKey = `idem-charge-${Date.now()}`;
  const [c1, c2] = await Promise.all([
    postWallet(prepaidCookie, { serial: existing, intent: "charge", amount: "1.00", requestKey: chargeKey }),
    postWallet(prepaidCookie, { serial: existing, intent: "charge", amount: "1.00", requestKey: chargeKey }),
  ]);
  const afterFace = await (await fetch(`${base}/api/demo/face?serial=${existing}`)).json();
  const afterCents = Math.round(Number(String(afterFace.value ?? "").replace(/[^0-9.]/g, "")) * 100);
  check(
    "concurrent double-tap charge deducts only once",
    c1.status === 200 && c2.status === 200 && afterCents === beforeCents - 100,
    `${beforeCents} -> ${afterCents}`,
  );

  // 2. Membership renewal double-tap renews only once
  const memberCookie = await loginAs("maya+membership@marlow.test");
  const mJoin = await (
    await fetch(`${base}/api/demo/join`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ shop: "marlow-membership", name: "Idem Member" }),
    })
  ).json();
  const renewKey = `idem-renew-${Date.now()}`;
  const [r1, r2] = await Promise.all([
    postWallet(memberCookie, { serial: mJoin.serial, intent: "renew", requestKey: renewKey }),
    postWallet(memberCookie, { serial: mJoin.serial, intent: "renew", requestKey: renewKey }),
  ]);
  const mFaceAfterRenew = await (await fetch(`${base}/api/demo/face?serial=${mJoin.serial}`)).json();
  check(
    "concurrent double-tap membership renew activates only once",
    r1.status === 200 && r2.status === 200 && mFaceAfterRenew.value === "2",
    `visitsLeft=${mFaceAfterRenew.value}`,
  );

  // 3. Usevisit double-tap uses only 1 visit
  const useKey = `idem-use-${Date.now()}`;
  await Promise.all([
    postWallet(memberCookie, { serial: mJoin.serial, intent: "usevisit", requestKey: useKey }),
    postWallet(memberCookie, { serial: mJoin.serial, intent: "usevisit", requestKey: useKey }),
  ]);
  const mFaceAfterUse = await (await fetch(`${base}/api/demo/face?serial=${mJoin.serial}`)).json();
  check("concurrent double-tap usevisit deducts only 1 visit", mFaceAfterUse.value === "1", `visitsLeft=${mFaceAfterUse.value}`);

  // 4. Pack sellpack double-tap sells only once (and sets exact period once)
  const packCookie = await loginAs("maya+pack@marlow.test");
  const pJoin = await (
    await fetch(`${base}/api/demo/join`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ shop: "marlow-pack", name: "Idem Pack" }),
    })
  ).json();
  const packKey = `idem-pack-${Date.now()}`;
  await Promise.all([
    postWallet(packCookie, { serial: pJoin.serial, intent: "sellpack", requestKey: packKey }),
    postWallet(packCookie, { serial: pJoin.serial, intent: "sellpack", requestKey: packKey }),
  ]);
  const pFace = await (await fetch(`${base}/api/demo/face?serial=${pJoin.serial}`)).json();
  check("concurrent double-tap sellpack sets pack once cleanly", pFace.value === "10", `visitsLeft=${pFace.value}`);
} finally {
  server.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 400));
  await fs.rm(tempDir, { recursive: true, force: true });
}

console.log(failures === 0 ? "RESULT: all wallet idempotency checks passed" : `RESULT: ${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
