/**
 * Checks Amplify-safe client IP parsing and database-backed rate limits /
 * login lockouts against PGlite.
 *
 * Usage: node scripts/check-ip-lockout.mjs
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { register } from "node:module";

const root = process.cwd();
const srcRoot = path.join(root, "src");

register(
  `data:text/javascript,${encodeURIComponent(`
    import { existsSync } from "node:fs";
    import path from "node:path";
    import { fileURLToPath, pathToFileURL } from "node:url";
    const srcRoot = ${JSON.stringify(srcRoot)};
    export async function resolve(specifier, context, nextResolve) {
      if (specifier.startsWith("@/")) {
        const base = path.join(srcRoot, specifier.slice(2));
        for (const ext of ["", ".ts", ".tsx", "/index.ts"]) {
          if (existsSync(base + ext)) {
            return nextResolve(pathToFileURL(base + ext).href, context);
          }
        }
      }
      if ((specifier.startsWith("./") || specifier.startsWith("../")) && !/\\.[a-z]+$/i.test(specifier) && context.parentURL?.startsWith("file:")) {
        const parent = fileURLToPath(context.parentURL);
        const base = path.resolve(path.dirname(parent), specifier);
        for (const ext of [".ts", ".tsx", "/index.ts"]) {
          if (existsSync(base + ext)) {
            return nextResolve(pathToFileURL(base + ext).href, context);
          }
        }
      }
      return nextResolve(specifier, context);
    }
  `)}`,
  pathToFileURL(`${root}/package.json`),
);

const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "kept-limits-"));
process.env.DATABASE_DIR = path.join(tempDir, "pg");
await fs.mkdir(process.env.DATABASE_DIR, { recursive: true });

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` · ${detail}` : ""}`);
  if (!ok) failures += 1;
}

const { clientIpFrom, take, isLimited, clearLimit } = await import("../src/lib/rate-limit.ts");

try {
  // 1. Proxy header validation & rightmost selection
  const spoofFly = new Headers({ "fly-client-ip": "198.51.100.99" });
  check("ignores fly-client-ip outside Fly", clientIpFrom(spoofFly) === "local", clientIpFrom(spoofFly));

  const xffSpoof = new Headers({ "x-forwarded-for": "1.2.3.4, 203.0.113.10" });
  check("uses rightmost x-forwarded-for address by default", clientIpFrom(xffSpoof) === "203.0.113.10");

  process.env.TRUSTED_PROXY_HOPS = "2";
  const xffChain = new Headers({ "x-forwarded-for": "1.2.3.4, 203.0.113.11, 198.51.100.2" });
  check("respects TRUSTED_PROXY_HOPS", clientIpFrom(xffChain) === "203.0.113.11");
  delete process.env.TRUSTED_PROXY_HOPS;

  const cfViewer = new Headers({ "cloudfront-viewer-address": "203.0.113.25:54321" });
  check("strips port from cloudfront-viewer-address", clientIpFrom(cfViewer) === "203.0.113.25");

  const cfV6 = new Headers({ "cloudfront-viewer-address": "[2001:db8::42]:54321" });
  check("extracts IPv6 from bracketed cloudfront-viewer-address", clientIpFrom(cfV6) === "2001:db8::42");

  const garbage = new Headers({ "x-forwarded-for": "bad-header, not-an-ip" });
  check("rejects malformed header values to local", clientIpFrom(garbage) === "local");

  // 2. DB-backed buckets & lockouts
  const key = "login-lock:staff@shop.test";
  for (let i = 0; i < 8; i += 1) {
    const r = await take(key, 8, 300_000, 1_000_000);
    check(`failure ${i + 1} recorded within threshold`, r.ok === true);
  }
  const locked = await isLimited(key, 8, 1_000_000);
  check("8th failure triggers persisted lockout check", locked === true);

  const blocked = await take(key, 8, 300_000, 1_000_000);
  check("9th attempt is refused with retryAfter", blocked.ok === false && blocked.retryAfter > 0);

  await clearLimit(key);
  check("clearLimit resets lockout cleanly", (await isLimited(key, 8, 1_000_000)) === false);
} finally {
  await fs.rm(tempDir, { recursive: true, force: true });
}

console.log(failures === 0 ? "RESULT: all IP and lockout checks passed" : `RESULT: ${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
