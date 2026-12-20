import type { NextConfig } from "next";

/**
 * A proxy can send a different x-forwarded-host than the browser's Origin.
 * Next.js then rejects Server Action posts (the login, the counter) unless the
 * public host is allowlisted. Read it from PUBLIC_BASE_URL, so a new preview
 * host only needs an env change.
 */
function publicHosts() {
  const configured = process.env.PUBLIC_BASE_URL?.trim();
  if (!configured) return { host: "", hostname: "" };
  try {
    const url = new URL(configured);
    return { host: url.host, hostname: url.hostname };
  } catch {
    return { host: "", hostname: "" };
  }
}

const { host, hostname } = publicHosts();
const origins = ["localhost:3000", "127.0.0.1:3000", ...(host ? [host] : [])];
const devOrigins = ["localhost", "127.0.0.1", ...(hostname ? [hostname] : [])];

const nextConfig: NextConfig = {
  // PGlite is a WASM Postgres. Keep it outside the bundler so it loads its
  // own files at runtime. This is the fix for the "cannot find wasm" class of
  // errors on Next server runtimes.
  serverExternalPackages: ["@electric-sql/pglite", "pg", "@aws-amplifygen3/db-js"],
  experimental: {
    serverActions: {
      allowedOrigins: origins,
    },
  },
  allowedDevOrigins: devOrigins,
  poweredByHeader: false,
  reactStrictMode: true,
  devIndicators: false,
  async headers() {
    const baseHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
    ];
    return [
      {
        source: "/(.*)",
        headers: [...baseHeaders, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }],
      },
      {
        source: "/card/:path*",
        headers: [...baseHeaders, { key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: "/rate/:path*",
        headers: [...baseHeaders, { key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: "/staff/:path*",
        headers: [...baseHeaders, { key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: "/design/inbox",
        headers: [...baseHeaders, { key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: "/join/:slug/joined/:path*",
        headers: [...baseHeaders, { key: "Referrer-Policy", value: "no-referrer" }],
      },
    ];
  },
};

export default nextConfig;
