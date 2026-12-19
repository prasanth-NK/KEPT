import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import forge from "node-forge";
import type { Certs } from "./sign";

export type Signer = {
  mode: "apple" | "dev";
  passTypeId: string;
  teamId: string;
  certs: Certs;
};

/** A deploy puts this on a persistent disk, so passes keep the same signer. */
const CERT_DIR = path.resolve(process.env.CERTS_DIR || path.join(process.cwd(), ".certs"));
const DEV_CA = path.join(CERT_DIR, "dev-ca.pem");
const DEV_CERT = path.join(CERT_DIR, "dev-signer.pem");
const DEV_KEY = path.join(CERT_DIR, "dev-signer-key.pem");

let cached: Signer | null = null;

/** Read a PEM from an inline env var or from a file path env var. */
function readPem(name: string): string | null {
  const inline = process.env[name];
  if (inline && inline.includes("BEGIN")) return inline.replace(/\\n/g, "\n");
  const file = process.env[`${name}_PATH`];
  if (file && fs.existsSync(file)) return fs.readFileSync(file, "utf8");
  return null;
}

function makeCa() {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = randomBytes(8).toString("hex");
  cert.validity.notBefore = new Date(Date.now() - 60_000);
  cert.validity.notAfter = new Date(Date.now() + 5 * 365 * 24 * 60 * 60 * 1000);
  const subject = [
    { name: "commonName", value: "Kept local dev pass CA" },
    { name: "organizationName", value: "Kept (local dev only)" },
  ];
  cert.setSubject(subject);
  cert.setIssuer(subject);
  cert.setExtensions([
    { name: "basicConstraints", cA: true },
    { name: "keyUsage", keyCertSign: true, digitalSignature: true, cRLSign: true },
  ]);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  return { cert, keys };
}

function makeLeaf(ca: forge.pki.Certificate, caKey: forge.pki.rsa.PrivateKey, commonName: string) {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = randomBytes(8).toString("hex");
  cert.validity.notBefore = new Date(Date.now() - 60_000);
  cert.validity.notAfter = new Date(Date.now() + 2 * 365 * 24 * 60 * 60 * 1000);
  cert.setSubject([{ name: "commonName", value: commonName }]);
  cert.setIssuer(ca.subject.attributes);
  cert.setExtensions([
    { name: "basicConstraints", cA: false },
    { name: "keyUsage", digitalSignature: true, keyEncipherment: true },
  ]);
  cert.sign(caKey, forge.md.sha256.create());
  return { cert, keys };
}

/**
 * Local certificates so the signing path runs end to end on a laptop.
 *
 * These are NOT Apple certificates. iPhone will refuse to install a pass that
 * they sign. Add your Pass Type ID certificate to get a real card.
 */
export function ensureDevCerts(): Certs {
  if (fs.existsSync(DEV_CA) && fs.existsSync(DEV_CERT) && fs.existsSync(DEV_KEY)) {
    return {
      signerCertPem: fs.readFileSync(DEV_CERT, "utf8"),
      signerKeyPem: fs.readFileSync(DEV_KEY, "utf8"),
      wwdrPem: fs.readFileSync(DEV_CA, "utf8"),
    };
  }

  fs.mkdirSync(CERT_DIR, { recursive: true });
  const ca = makeCa();
  const leaf = makeLeaf(ca.cert, ca.keys.privateKey, "pass.com.kept.dev");

  const caPem = forge.pki.certificateToPem(ca.cert);
  const certPem = forge.pki.certificateToPem(leaf.cert);
  const keyPem = forge.pki.privateKeyToPem(leaf.keys.privateKey);

  fs.writeFileSync(DEV_CA, caPem, { mode: 0o600 });
  fs.writeFileSync(DEV_CERT, certPem, { mode: 0o600 });
  fs.writeFileSync(DEV_KEY, keyPem, { mode: 0o600 });

  return { signerCertPem: certPem, signerKeyPem: keyPem, wwdrPem: caPem };
}

export function loadSigner(): Signer {
  if (cached) return cached;

  const passTypeId = (process.env.APPLE_PASS_TYPE_ID || "pass.com.kept.dev").trim();
  const teamId = (process.env.APPLE_TEAM_ID || "DEVTEAM000").trim();

  const certPem = readPem("APPLE_PASS_CERT");
  const keyPem = readPem("APPLE_PASS_KEY");
  const wwdrPem = readPem("APPLE_WWDR_CERT");

  if (certPem && keyPem && wwdrPem) {
    cached = { mode: "apple", passTypeId, teamId, certs: { signerCertPem: certPem, signerKeyPem: keyPem, wwdrPem } };
    return cached;
  }

  cached = {
    mode: "dev",
    passTypeId,
    teamId,
    certs: ensureDevCerts(),
  };
  return cached;
}

export function resetSignerCache() {
  cached = null;
}
