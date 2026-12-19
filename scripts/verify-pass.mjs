/**
 * Downloads a pass from a running server and checks it the way Wallet does:
 * every file hash in manifest.json, then the PKCS#7 signature.
 *
 * Usage: node scripts/verify-pass.mjs [baseUrl] [serial]
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const base = process.argv[2] || "http://localhost:3000";
const serial = process.argv[3] || "marlow-demo";

const response = await fetch(`${base}/api/passes/${serial}`);
if (!response.ok) {
  console.error(`Pass request failed: ${response.status} ${await response.text()}`);
  process.exit(1);
}

const bytes = Buffer.from(await response.arrayBuffer());
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pkpass-"));
const file = path.join(dir, "card.pkpass");
fs.writeFileSync(file, bytes);
execFileSync("unzip", ["-o", "-q", file, "-d", dir]);

const passJson = JSON.parse(fs.readFileSync(path.join(dir, "pass.json"), "utf8"));
const manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
const files = fs.readdirSync(dir).filter((name) => !name.endsWith(".pkpass"));

let bad = 0;
for (const [name, expected] of Object.entries(manifest)) {
  if (!fs.existsSync(path.join(dir, name))) {
    console.error(`Missing file listed in manifest: ${name}`);
    bad += 1;
    continue;
  }
  const actual = createHash("sha1").update(fs.readFileSync(path.join(dir, name))).digest("hex");
  if (actual !== expected) {
    console.error(`Hash mismatch: ${name}`);
    bad += 1;
  }
}

const listed = Object.keys(manifest).sort();
const present = files.filter((name) => name !== "manifest.json" && name !== "signature").sort();
const unlisted = present.filter((name) => !listed.includes(name));

const certsDir = path.resolve(process.env.CERTS_DIR || path.join(process.cwd(), ".certs"));
let signature = "not checked";
try {
  execFileSync(
    "openssl",
    [
      "smime",
      "-verify",
      "-binary",
      "-inform",
      "DER",
      "-in",
      path.join(dir, "signature"),
      "-content",
      path.join(dir, "manifest.json"),
      "-CAfile",
      path.join(certsDir, "dev-ca.pem"),
      "-purpose",
      "any",
      "-out",
      "/dev/null",
    ],
    { stdio: "pipe" },
  );
  signature = "valid";
} catch (error) {
  signature = `FAILED (${String(error.stderr ?? error.message).trim().split("\n").pop()})`;
}

const kb = Math.round(bytes.length / 1024);
console.log(`Card:        ${passJson.organizationName ?? passJson.logoText} · ${passJson.serialNumber}`);
console.log(`Pass type:   ${passJson.passTypeIdentifier}`);
console.log(`Size:        ${kb} KB`);
console.log(`Files:       ${present.length} (${unlisted.length} not in manifest)`);
console.log(`Hashes:      ${bad === 0 ? "all match" : `${bad} bad`}`);
console.log(`Signature:   ${signature}`);
console.log(`Web service: ${passJson.webServiceURL}`);
console.log(`Locations:   ${(passJson.locations ?? []).length}`);

const ok = bad === 0 && unlisted.length === 0 && signature === "valid";
console.log(ok ? "RESULT: pass is valid" : "RESULT: pass has problems");
process.exit(ok ? 0 : 1);
