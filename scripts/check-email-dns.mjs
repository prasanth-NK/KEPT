/**
 * Checks the DNS records that let Resend send as your own domain.
 *
 * It looks for the records Resend shows on its Domains page:
 *   - DKIM TXT at resend._domainkey.<domain>
 *   - SPF MX and TXT at send.<domain>
 *   - a DMARC TXT at _dmarc.<domain>
 *
 * DNS changes can take up to 72 hours. A failure here is not an app failure.
 *
 * Usage: node scripts/check-email-dns.mjs <domain>
 *        EMAIL_DOMAIN=keptcards.com npm run check:email-dns
 */
const domain = (process.argv[2] || process.env.EMAIL_DOMAIN || "")
  .trim()
  .toLowerCase()
  .replace(/^https?:\/\//, "")
  .replace(/\/.*$/, "");

if (!domain || !domain.includes(".")) {
  console.error("Give the sending domain: node scripts/check-email-dns.mjs keptcards.com");
  process.exit(2);
}

let failures = 0;

function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

async function lookup(name, type) {
  const url = new URL("https://cloudflare-dns.com/dns-query");
  url.searchParams.set("name", name);
  url.searchParams.set("type", type);
  const response = await fetch(url, {
    headers: { accept: "application/dns-json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`DNS lookup failed with ${response.status}`);
  const body = await response.json();
  return (body.Answer ?? []).map((row) => String(row.data ?? ""));
}

try {
  const dkim = await lookup(`resend._domainkey.${domain}`, "TXT");
  check(
    "DKIM public key exists",
    dkim.some((value) => value.replaceAll('"', "").startsWith("p=")),
    dkim[0]?.slice(0, 40) || "not found",
  );

  const spf = await lookup(`send.${domain}`, "TXT");
  check(
    "SPF exists on the send subdomain",
    spf.some((value) => /v=spf1/i.test(value) && /include:/i.test(value)),
    spf[0] || "not found",
  );

  const mx = await lookup(`send.${domain}`, "MX");
  check(
    "bounce MX exists on the send subdomain",
    mx.length > 0,
    mx[0] || "not found",
  );

  const dmarc = await lookup(`_dmarc.${domain}`, "TXT");
  check(
    "DMARC exists",
    dmarc.some((value) => /v=DMARC1/i.test(value)),
    dmarc[0] || "not found",
  );

  console.log(
    failures === 0
      ? `RESULT: ${domain} publishes DKIM, SPF and DMARC`
      : `RESULT: ${failures} record(s) missing or wrong for ${domain}`,
  );
  process.exit(failures === 0 ? 0 : 1);
} catch (error) {
  console.error(`The DNS check could not run: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
