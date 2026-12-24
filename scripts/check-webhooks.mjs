/**
 * Checks webhook destination validation and delivery, using only local servers
 * and stubbed DNS. Nothing here touches the network beyond 127.0.0.0/8 and ::1.
 *
 * It imports the TypeScript sources directly, so run it with Node 22.18+:
 *   node scripts/check-webhooks.mjs
 */
import http from "node:http";
import https from "node:https";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { register } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHmac } from "node:crypto";
import { pathToFileURL } from "node:url";

// Allow Node's native TypeScript loader to follow extensionless relative imports in src/.
register(
  `data:text/javascript,${encodeURIComponent(`
    import { existsSync } from "node:fs";
    import { fileURLToPath } from "node:url";
    export async function resolve(specifier, context, nextResolve) {
      if ((specifier.startsWith("./") || specifier.startsWith("../")) && !/\\.[a-z]+$/i.test(specifier) && context.parentURL?.startsWith("file:")) {
        const candidate = new URL(specifier + ".ts", context.parentURL);
        if (existsSync(fileURLToPath(candidate))) return nextResolve(candidate.href, context);
      }
      return nextResolve(specifier, context);
    }
  `)}`,
  pathToFileURL(import.meta.filename),
);

process.env.NODE_ENV = "development";
// Start with standard production-like destination rules until the local dev checks.
process.env.KEPT_WEBHOOK_ALLOW_LOCAL = "0";

const { isPublicAddress } = await import("../src/lib/webhook-address.ts");
const { checkWebhookDestination, checkWebhookUrlSyntax } = await import("../src/lib/webhook-destination.ts");
const { deliverWebhookNow, validateWebhookUrlForSave } = await import("../src/lib/webhooks.ts");
const { db } = await import("../src/lib/db.ts");

if (process.env.KEPT_WEBHOOK_CHECK_TLS_CHILD === "1") {
  process.env.KEPT_WEBHOOK_ALLOW_LOCAL = "1";
  const certDir = process.env.KEPT_WEBHOOK_CERT_DIR;
  const { deliverWebhookNow } = await import("../src/lib/webhooks.ts");
  const { db } = await import("../src/lib/db.ts");
  const pg = await db();
  const shopId = "webhook-check-shop";
  await pg.query(
    "insert into shops (id, slug, name, reward, colors, code_secret, created_ms) values ($1, $2, $3, $4, $5::jsonb, $6, $7) on conflict (id) do nothing",
    [shopId, "webhook-check", "Webhook check", "Coffee", JSON.stringify({ bg: "#111111", fg: "#ffffff", accent: "#22c55e" }), "x", Date.now()],
  );
  const shop = (url, secret = "s3cret") => ({ id: shopId, slug: "test-shop", webhook_url: url, webhook_secret: secret });
  const stub = (table) => async (hostname) => {
    const list = table[hostname];
    if (!list) throw Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" });
    return list.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));
  };
  const tlsHits = [];
  const tlsServer = https.createServer(
    { key: readFileSync(path.join(certDir, "key.pem")), cert: readFileSync(path.join(certDir, "cert.pem")) },
    (req, res) => {
      req.resume();
      req.on("end", () => {
        tlsHits.push({ host: req.headers.host, local: req.socket.localAddress, sni: req.socket.servername });
        res.writeHead(200);
        res.end("ok");
      });
    },
  );
  const portTls = await new Promise((resolve, reject) => {
    tlsServer.once("error", reject);
    tlsServer.listen(0, "127.0.0.1", () => resolve(tlsServer.address().port));
  });
  let tlsFailures = 0;
  const tlsCheck = (name, ok, detail = "") => {
    console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
    if (!ok) tlsFailures += 1;
  };
  const resolver = stub({ "hooks.localtest": ["127.0.0.1"], "other.localtest": ["127.0.0.1"] });
  const r = await deliverWebhookNow(shop("https://hooks.localtest:" + portTls + "/tls"), "webhook.test", {}, { resolver });
  const hit = tlsHits[0];
  tlsCheck("TLS: delivery to a name with a matching certificate succeeds", r.ok, r.error ?? "");
  tlsCheck("TLS: Host header keeps the URL host name", hit?.host === "hooks.localtest:" + portTls, hit?.host);
  tlsCheck("TLS: SNI carries the URL host name", hit?.sni === "hooks.localtest", String(hit?.sni));
  tlsCheck("TLS: connected to the checked address", hit?.local === "127.0.0.1");
  const bad = await deliverWebhookNow(shop("https://other.localtest:" + portTls + "/tls"), "webhook.test", {}, { resolver });
  tlsCheck("TLS: a certificate for another name is refused", !bad.ok && tlsHits.length === 1, bad.error ?? "");
  tlsServer.close();
  process.exit(tlsFailures ? 1 : 0);
}

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

// ---------------------------------------------------------------- addresses
const blocked = [
  "0.0.0.0", "0.1.2.3", "10.0.0.1", "100.64.0.1", "100.127.255.254", "127.0.0.1", "127.255.255.255",
  "169.254.0.1", "169.254.169.254", "172.16.0.1", "172.31.255.255", "192.168.0.1", "192.0.0.1",
  "192.0.2.1", "192.88.99.1", "198.18.0.1", "198.51.100.1", "203.0.113.1", "224.0.0.1", "239.1.1.1",
  "240.0.0.1", "255.255.255.255",
  "::", "::1", "fe80::1", "febf::1", "fc00::1", "fd00:ec2::254", "ff02::1", "2001:db8::1", "3fff::1",
  "2001::1", "2001:2::1", "2002:0808:0808::1", "100::1", "64:ff9b::808:808", "64:ff9b:1::808:808",
  "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:169.254.169.254", "::ffff:10.0.0.1", "::ffff:8.8.8.8" === "" ? "" : "::ffff:0:a00:1",
  "::7f00:1", "::a9fe:a9fe", "fec0::1", "not-an-ip", "",
];
const allowed = ["8.8.8.8", "1.1.1.1", "93.184.216.34", "172.15.255.255", "172.32.0.1", "100.63.255.255", "100.128.0.1", "2606:4700::1111", "2001:4860:4860::8888", "::ffff:8.8.8.8"];
for (const a of blocked) check(`address ${a || "(empty)"} is not public`, !isPublicAddress(a));
for (const a of allowed) check(`address ${a} is public`, isPublicAddress(a));

// ------------------------------------------------------------ URL text rules
const syntaxBad = {
  "http://example.com/hook": "plain http",
  "ftp://example.com/hook": "other scheme",
  "https://user:pw@example.com/hook": "credentials",
  "https://user@example.com/hook": "username only",
  "https://localhost/hook": "localhost",
  "https://foo.localhost/hook": "localhost subdomain",
  "https://printer.local/hook": ".local name",
  "https://2130706433/": "decimal IPv4",
  "https://0x7f000001/": "hex IPv4",
  "https://0177.0.0.1/": "octal IPv4",
  "https://127.1/": "short IPv4",
  "https://2852039166/": "decimal link-local metadata address",
  "https://[::ffff:127.0.0.1]/": "IPv4-mapped loopback",
  "https://[::ffff:a9fe:a9fe]/": "IPv4-mapped metadata",
  "https://[64:ff9b::a9fe:a9fe]/": "NAT64 metadata",
  "https://[fd00:ec2::254]/": "IPv6 metadata",
  "https://[::1]/": "IPv6 loopback",
  "https://10.0.0.1/": "private literal",
  "not a url": "garbage",
  "": "empty",
};
for (const [url, label] of Object.entries(syntaxBad)) {
  check(`URL rejected: ${label}`, !checkWebhookUrlSyntax(url).ok, url);
}
check("URL accepted: public https name", checkWebhookUrlSyntax("https://hooks.example.com/a?b=c").ok);
check("URL accepted: public https literal", checkWebhookUrlSyntax("https://8.8.8.8/a").ok);
check("URL accepted: non-default port on public host", checkWebhookUrlSyntax("https://hooks.example.com:8443/a").ok);

// Local development exception.
process.env.KEPT_WEBHOOK_ALLOW_LOCAL = "1";
check("dev opt-in: http://localhost allowed", checkWebhookUrlSyntax("http://localhost:3140/h").ok);
process.env.KEPT_WEBHOOK_ALLOW_LOCAL = "0";
check("dev without opt-in: http://localhost rejected", !checkWebhookUrlSyntax("http://localhost:3140/h").ok);
process.env.KEPT_WEBHOOK_ALLOW_LOCAL = "1";
process.env.NODE_ENV = "production";
check("production ignores the opt-in: http://localhost rejected", !checkWebhookUrlSyntax("http://localhost:3140/h").ok);
check("production ignores the opt-in: https://127.0.0.1 rejected", !checkWebhookUrlSyntax("https://127.0.0.1/h").ok);
process.env.NODE_ENV = "development";
process.env.KEPT_WEBHOOK_ALLOW_LOCAL = "0";

// -------------------------------------------------------------- DNS rules
const stub = (table) => {
  const calls = [];
  const resolver = async (hostname) => {
    calls.push(hostname);
    const entry = table[hostname];
    if (!entry) throw Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" });
    const list = typeof entry === "function" ? entry(calls.filter((c) => c === hostname).length) : entry;
    return list.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));
  };
  resolver.calls = calls;
  return resolver;
};

const dnsCases = [
  ["private.example", ["10.0.0.5"]],
  ["loopback.example", ["127.0.0.1"]],
  ["metadata.example", ["169.254.169.254"]],
  ["cgnat.example", ["100.64.1.1"]],
  ["v6meta.example", ["fd00:ec2::254"]],
  ["v6mapped.example", ["::ffff:127.0.0.1"]],
  ["mixed.example", ["8.8.8.8", "192.168.1.1"]],
];
for (const [host, addrs] of dnsCases) {
  const r = await checkWebhookDestination(`https://${host}/hook`, { resolver: stub({ [host]: addrs }) });
  check(`DNS name resolving to ${addrs.join(", ")} is rejected`, !r.ok && r.reason.includes("public"), r.ok ? "accepted" : r.reason);
}
{
  const r = await checkWebhookDestination("https://missing.example/hook", { resolver: stub({}) });
  check("DNS name that does not resolve is rejected", !r.ok, r.ok ? "" : r.reason);
}
{
  const r = await checkWebhookDestination("https://slow.example/hook", {
    resolver: () => new Promise(() => {}),
    timeoutMs: 300,
  });
  check("DNS lookup is bounded by the time limit", !r.ok && r.reason.includes("in time"), r.ok ? "" : r.reason);
}
{
  // Local opt-in: a public name is still judged by its resolved addresses.
  process.env.KEPT_WEBHOOK_ALLOW_LOCAL = "1";
  const r = await checkWebhookDestination("https://public.example/hook", { resolver: stub({ "public.example": ["8.8.8.8"] }) });
  check("DNS name resolving to a public address passes", r.ok && r.address.address === "8.8.8.8");
  const s = await validateWebhookUrlForSave("https://private.example/hook", { resolver: stub({ "private.example": ["10.0.0.5"] }) });
  check("save-time validation resolves DNS", !s.ok);
  const t = await validateWebhookUrlForSave("https://public.example/hook", { resolver: stub({ "public.example": ["8.8.8.8"] }) });
  check("save-time validation accepts a public destination", t.ok);
}


// ----------------------------------------------------------- local servers
const hits = { a: [], b: [] };
function handler(bucket, req, res) {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const url = new URL(req.url, "http://x");
    bucket.push({
      host: req.headers.host,
      headers: req.headers,
      body,
      path: req.url,
      local: req.socket.localAddress,
      sni: req.socket.servername,
    });
    const mode = url.searchParams.get("mode");
    if (mode === "redirect") {
      res.writeHead(302, { location: "http://127.0.0.1:1/never" });
      return res.end();
    }
    if (mode === "big") {
      res.writeHead(200);
      return res.end("x".repeat(200 * 1024));
    }
    if (mode === "slow") return; // never answers
    if (mode === "error") {
      res.writeHead(500);
      return res.end("no");
    }
    res.writeHead(200);
    res.end("ok");
  });
}

const listen = (server, port, host) =>
  new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => resolve(server.address().port));
  });
const serverA = http.createServer((req, res) => handler(hits.a, req, res));
const serverB = http.createServer((req, res) => handler(hits.b, req, res));
const portA = await listen(serverA, 0, "127.0.0.1");
let secondLoopback = "127.0.0.2";
try {
  await listen(serverB, portA, "127.0.0.2");
} catch {
  secondLoopback = "::1";
  await listen(serverB, portA, "::1");
}

const certDir = mkdtempSync(path.join(tmpdir(), "kept-webhook-"));
process.env.DATABASE_DIR = path.join(certDir, "db");
execFileSync(
  "openssl",
  [
    "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2",
    "-subj", "/CN=hooks.localtest", "-addext", "subjectAltName=DNS:hooks.localtest",
    "-keyout", path.join(certDir, "key.pem"), "-out", path.join(certDir, "cert.pem"),
  ],
  { stdio: "ignore" },
);

const pg = await db();
await pg.query(
  "insert into shops (id, slug, name, reward, colors, code_secret, created_ms) values ($1, $2, $3, $4, $5::jsonb, $6, $7) on conflict (id) do nothing",
  ["webhook-check-shop", "webhook-check", "Webhook check", "Coffee", JSON.stringify({ bg: "#111111", fg: "#ffffff", accent: "#22c55e" }), "x", Date.now()],
);
const shopId = "webhook-check-shop";
const shop = (url, secret = "s3cret") => ({ id: shopId, slug: "test-shop", webhook_url: url, webhook_secret: secret });
async function lastLog() {
  const r = await pg.query(
    "select event, target_url, status_code, ok, error from webhook_deliveries where shop_id = $1 order by created_ms desc, ctid desc limit 1",
    [shopId],
  );
  return r.rows[0];
}
const local = (p, q = "") => "http://localhost:" + p + "/hook" + q;

// Delivery to a local http target under the dev opt-in.
{
  hits.a.length = 0;
  hits.b.length = 0;
  const r = await deliverWebhookNow(shop(local(portA, "?x=1")), "visit.stamped", { n: 1 });
  const hit = hits.a[0] ?? hits.b[0];
  check("dev opt-in: delivery to localhost succeeds", r.ok && r.statusCode === 200, r.error ?? "");
  check("Host header keeps the URL host and port", hit?.host === "localhost:" + portA, hit?.host);
  const payload = JSON.parse(hit?.body ?? "{}");
  check(
    "payload shape is unchanged",
    payload.event === "visit.stamped" && payload.shopSlug === "test-shop" && payload.data?.n === 1 &&
      typeof payload.id === "string" && typeof payload.occurredAtMs === "number",
  );
  const expected = "sha256=" + createHmac("sha256", "s3cret").update(hit?.body ?? "").digest("hex");
  check("signature is unchanged", hit?.headers["x-kept-signature"] === expected);
  check("event header is unchanged", hit?.headers["x-kept-event"] === "visit.stamped");
  const log = await lastLog();
  check(
    "delivery log records success",
    log?.ok === true && log.status_code === 200 && log.target_url === local(portA, "?x=1") && log.event === "visit.stamped",
  );
}

// Pinning: the stub answers 127.0.0.1 on the first lookup and another loopback on any later lookup.
{
  hits.a.length = 0;
  hits.b.length = 0;
  const resolver = stub({ localhost: (n) => (n === 1 ? ["127.0.0.1"] : [secondLoopback]) });
  const r = await deliverWebhookNow(shop(local(portA, "?pin=1")), "member.joined", {}, { resolver });
  check("pinned: delivery succeeds through the checked address", r.ok, r.error ?? "");
  check("pinned: the checked address 127.0.0.1 received the request", hits.a.length === 1 && hits.a[0].local === "127.0.0.1");
  check(`pinned: the later DNS answer ${secondLoopback} received nothing`, hits.b.length === 0);
  check("pinned: DNS was asked once", resolver.calls.length === 1, "calls " + resolver.calls.length);
}

// A webhook saved earlier that fails the rules now: logged failure, no throw, nothing sent.
{
  hits.a.length = 0;
  hits.b.length = 0;
  process.env.KEPT_WEBHOOK_ALLOW_LOCAL = "0";
  const r = await deliverWebhookNow(shop(local(portA, "?old=1")), "visit.stamped", {});
  process.env.KEPT_WEBHOOK_ALLOW_LOCAL = "1";
  check("old saved local webhook fails delivery with a clear reason", !r.ok && Boolean(r.error), r.error ?? "");
  check("old saved local webhook sends nothing", hits.a.length === 0 && hits.b.length === 0);
  const log = await lastLog();
  check("failed delivery is logged with the reason", log?.ok === false && log.error === r.error, log?.error);
}
{
  process.env.KEPT_WEBHOOK_ALLOW_LOCAL = "0";
  const r = await deliverWebhookNow(shop("https://changed.example/hook"), "visit.stamped", {}, { resolver: stub({ "changed.example": ["127.0.0.1"] }) });
  check("delivery re-checks DNS and rejects a name that resolves to loopback", !r.ok && r.error.includes("public"), r.error ?? "");
  const r2 = await deliverWebhookNow(shop("https://mixed.example/hook"), "visit.stamped", {}, { resolver: stub({ "mixed.example": ["8.8.8.8", "10.0.0.1"] }) });
  check("delivery rejects when any resolved address is not public", !r2.ok, r2.error ?? "");
  const r3 = await deliverWebhookNow(shop("https://user:pw@example.com/hook"), "visit.stamped", {});
  check("delivery rejects credentials in a saved URL", !r3.ok && r3.error.includes("username"), r3.error ?? "");
  const r4 = await deliverWebhookNow(shop("https://gone.example/hook"), "visit.stamped", {}, { resolver: stub({}) });
  check("delivery to a host that does not resolve fails with a general reason", !r4.ok && !/gone|ENOTFOUND/.test(r4.error ?? ""), r4.error ?? "");
  process.env.KEPT_WEBHOOK_ALLOW_LOCAL = "1";
}

// Redirects, size, time, status codes.
for (const [mode, label, want] of [
  ["redirect", "redirect is recorded as a failed delivery", "Redirects are not followed"],
  ["big", "oversized response fails delivery", "too large"],
  ["slow", "slow response fails within the time limit", "in time"],
  ["error", "HTTP error status is reported", "HTTP 500"],
]) {
  const started = Date.now();
  const r = await deliverWebhookNow(shop(local(portA, "?mode=" + mode)), "webhook.test", {});
  const took = Date.now() - started;
  check(label, !r.ok && (r.error ?? "").includes(want), (r.error ?? "") + " (" + took + " ms)");
  if (mode === "slow") check("slow response is bounded (under 7 s)", took < 7000, took + " ms");
  if (mode === "redirect") check("redirect keeps its status code in the result", r.statusCode === 302);
  const log = await lastLog();
  check(mode + ": failure is logged", log?.ok === false && log.error === r.error);
}
{
  // A receiver that never answers the connection itself: closed port.
  const closed = http.createServer();
  const p = await listen(closed, 0, "127.0.0.1");
  await new Promise((r) => closed.close(r));
  const r = await deliverWebhookNow(shop(local(p)), "webhook.test", {});
  check("refused connection gives a general reason without network details", !r.ok && r.error === "Webhook endpoint could not be reached.", r.error ?? "");
}

// TLS: certificate checked against the host name; Host header and SNI preserved.
{
  const { spawnSync } = await import("node:child_process");
  const child = spawnSync(process.execPath, [new URL(import.meta.url).pathname], {
    env: {
      ...process.env,
      KEPT_WEBHOOK_CHECK_TLS_CHILD: "1",
      KEPT_WEBHOOK_CERT_DIR: certDir,
      NODE_EXTRA_CA_CERTS: path.join(certDir, "cert.pem"),
      DATABASE_DIR: path.join(certDir, "tls-db"),
    },
    encoding: "utf8",
  });
  const lines = (child.stdout || "").split("\n").filter((l) => l.includes("TLS:"));
  for (const l of lines) {
    console.log(l);
    if (l.startsWith("FAIL")) failures += 1;
  }
  check("TLS child ran its checks", lines.length === 5, (child.stderr || "").slice(0, 300));
}

for (const s of [serverA, serverB]) s.close();
rmSync(certDir, { recursive: true, force: true });
console.log(failures ? "RESULT: " + failures + " failed" : "RESULT: all checks passed");
process.exit(failures ? 1 : 0);
