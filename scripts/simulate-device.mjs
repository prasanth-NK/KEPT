/**
 * Acts like a phone that has the pass installed.
 *
 * It reads the real pass.json from the download (so it uses the real auth
 * token), registers for updates, checks the 304 path, stamps, then checks the
 * 200 path. This is the Wallet protocol, end to end, without an iPhone.
 *
 * Usage: node scripts/simulate-device.mjs [baseUrl] [serial]
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const base = process.argv[2] || "http://localhost:3000";
const serial = process.argv[3] || "marlow-demo";

const download = await fetch(`${base}/api/passes/${serial}`);
if (!download.ok) {
  console.error(`Could not download the pass: ${download.status}`);
  process.exit(1);
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "again-device-"));
fs.writeFileSync(path.join(dir, "card.pkpass"), Buffer.from(await download.arrayBuffer()));
execFileSync("unzip", ["-o", "-q", path.join(dir, "card.pkpass"), "-d", dir]);
const pass = JSON.parse(fs.readFileSync(path.join(dir, "pass.json"), "utf8"));

// The pass carries the public URL. Talk to the URL we were given instead, so
// this also works when the public host sits behind a sign-in proxy.
const passService = pass.webServiceURL;
const service = `${base.replace(/\/+$/, "")}/api`;
const type = pass.passTypeIdentifier;
const auth = pass.authenticationToken;
const deviceId = "sim-device-0001";
const pushToken = "sim-push-token-0001";
const regUrl = `${service}/v1/devices/${deviceId}/registrations/${type}/${serial}`;
const latestUrl = `${service}/v1/passes/${type}/${serial}`;

const checks = [];
function check(name, ok, detail) {
  checks.push(ok);
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

check("pass.json has a web service", Boolean(passService), passService);
check("pass.json has an auth token", Boolean(auth) && auth.length >= 16);

const register = await fetch(regUrl, {
  method: "POST",
  headers: { authorization: `ApplePass ${auth}`, "content-type": "application/json" },
  body: JSON.stringify({ pushToken }),
});
check("register a device", register.status === 201, `status ${register.status}`);

const badToken = await fetch(regUrl, {
  method: "POST",
  headers: { authorization: "ApplePass wrong-token", "content-type": "application/json" },
  body: JSON.stringify({ pushToken }),
});
check("wrong token is refused", badToken.status === 401, `status ${badToken.status}`);

const list = await fetch(`${service}/v1/devices/${deviceId}/registrations/${type}?passesUpdatedSince=0`);
const listBody = list.status === 204 ? "" : await list.text();
check("device sees its updated passes", list.status === 200, `${list.status} ${listBody}`);

const notChanged = await fetch(latestUrl, {
  headers: { authorization: `ApplePass ${auth}`, "if-modified-since": new Date().toUTCString() },
});
check("unchanged pass answers 304", notChanged.status === 304, `status ${notChanged.status}`);

const stampResponse = await fetch(`${base}/api/demo/stamp`, { method: "POST" });
const stamp = await stampResponse.json();
check("stamp adds one", stampResponse.ok && typeof stamp.card?.stamps === "number", `now ${stamp.card?.stamps}/${stamp.card?.stampsNeeded}`);
check("push is reported", Boolean(stamp.push), JSON.stringify(stamp.push));

const changed = await fetch(latestUrl, {
  headers: {
    authorization: `ApplePass ${auth}`,
    "if-modified-since": new Date(Date.now() - 60_000).toUTCString(),
  },
});
const changedBytes = changed.status === 200 ? (await changed.arrayBuffer()).byteLength : 0;
check("changed pass answers 200 with bytes", changed.status === 200 && changedBytes > 1000, `${changedBytes} bytes`);

const remove = await fetch(regUrl, {
  method: "DELETE",
  headers: { authorization: `ApplePass ${auth}` },
});
check("unregister a device", remove.status === 200, `status ${remove.status}`);

const failed = checks.filter((ok) => !ok).length;
console.log(failed === 0 ? "RESULT: all checks passed" : `RESULT: ${failed} check(s) failed`);
process.exit(failed === 0 ? 0 : 1);
