/**
 * Creates the local signing certificates used by the dev signer.
 *
 * These are NOT Apple certificates. A pass they sign will not install on an
 * iPhone. They let the whole build and sign path run, and let us verify the
 * signature with openssl.
 */
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import forge from "node-forge";

const dir = path.join(process.cwd(), ".certs");
const caPath = path.join(dir, "dev-ca.pem");
const certPath = path.join(dir, "dev-signer.pem");
const keyPath = path.join(dir, "dev-signer-key.pem");

if (fs.existsSync(caPath) && fs.existsSync(certPath) && fs.existsSync(keyPath)) {
  console.log("Dev certificates already exist in .certs/");
  process.exit(0);
}

fs.mkdirSync(dir, { recursive: true });

const caKeys = forge.pki.rsa.generateKeyPair(2048);
const ca = forge.pki.createCertificate();
ca.publicKey = caKeys.publicKey;
ca.serialNumber = randomBytes(8).toString("hex");
ca.validity.notBefore = new Date(Date.now() - 60_000);
ca.validity.notAfter = new Date(Date.now() + 5 * 365 * 24 * 60 * 60 * 1000);
const caSubject = [
  { name: "commonName", value: "Again local dev pass CA" },
  { name: "organizationName", value: "Again (local dev only)" },
];
ca.setSubject(caSubject);
ca.setIssuer(caSubject);
ca.setExtensions([
  { name: "basicConstraints", cA: true },
  { name: "keyUsage", keyCertSign: true, digitalSignature: true, cRLSign: true },
]);
ca.sign(caKeys.privateKey, forge.md.sha256.create());

const leafKeys = forge.pki.rsa.generateKeyPair(2048);
const leaf = forge.pki.createCertificate();
leaf.publicKey = leafKeys.publicKey;
leaf.serialNumber = randomBytes(8).toString("hex");
leaf.validity.notBefore = new Date(Date.now() - 60_000);
leaf.validity.notAfter = new Date(Date.now() + 2 * 365 * 24 * 60 * 60 * 1000);
leaf.setSubject([{ name: "commonName", value: "pass.com.kept.dev" }]);
leaf.setIssuer(ca.subject.attributes);
leaf.setExtensions([
  { name: "basicConstraints", cA: false },
  { name: "keyUsage", digitalSignature: true, keyEncipherment: true },
]);
leaf.sign(caKeys.privateKey, forge.md.sha256.create());

fs.writeFileSync(caPath, forge.pki.certificateToPem(ca), { mode: 0o600 });
fs.writeFileSync(certPath, forge.pki.certificateToPem(leaf), { mode: 0o600 });
fs.writeFileSync(keyPath, forge.pki.privateKeyToPem(leafKeys.privateKey), { mode: 0o600 });

console.log("Wrote .certs/dev-ca.pem, .certs/dev-signer.pem and .certs/dev-signer-key.pem");
