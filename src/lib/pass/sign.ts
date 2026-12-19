import { createHash } from "node:crypto";
import forge from "node-forge";

export type Certs = {
  signerCertPem: string;
  signerKeyPem: string;
  wwdrPem: string;
};

/**
 * Apple's manifest: a SHA-1 hash of every file except manifest.json itself and
 * the signature. SHA-1 is still what the format uses. Do not "upgrade" it.
 */
export function buildManifest(files: Record<string, Buffer>): string {
  const manifest: Record<string, string> = {};
  for (const name of Object.keys(files).sort()) {
    manifest[name] = createHash("sha1").update(files[name]).digest("hex");
  }
  return JSON.stringify(manifest);
}

/**
 * PKCS#7 detached signature over manifest.json, DER encoded.
 *
 * Apple wants SHA-1 here too, plus the WWDR intermediate in the bundle and an
 * S/MIME signing-time attribute.
 */
export function signManifest(manifest: string, certs: Certs): Buffer {
  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(manifest, "utf8");

  const signerCert = forge.pki.certificateFromPem(certs.signerCertPem);
  const signerKey = forge.pki.privateKeyFromPem(certs.signerKeyPem);
  const wwdrCert = forge.pki.certificateFromPem(certs.wwdrPem);

  p7.addCertificate(signerCert);
  p7.addCertificate(wwdrCert);

  p7.addSigner({
    key: signerKey,
    certificate: signerCert,
    digestAlgorithm: forge.pki.oids.sha1,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      { type: forge.pki.oids.signingTime, value: new Date() },
    ],
  } as Parameters<typeof p7.addSigner>[0]);

  p7.sign({ detached: true });

  const der = forge.asn1.toDer(p7.toAsn1()).getBytes();
  return Buffer.from(der, "binary");
}
