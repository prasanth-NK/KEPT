/**
 * A tiny fake Resend API for local checks.
 *
 * Start it on its own:
 *   node scripts/fake-email-provider.mjs
 *   open http://127.0.0.1:4010
 *
 * Or import it from a test:
 *   const provider = createFakeEmailProvider();
 *   await provider.start();
 *   const messages = provider.messages;
 */
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function linkify(value) {
  return escapeHtml(value).replace(
    /(https?:\/\/[^\s<]+)/g,
    '<a href="$1" style="color:#1b1a16">$1</a>',
  );
}

function page(messages) {
  const rows = messages
    .slice()
    .reverse()
    .map(
      (message) => `
        <article style="border:1px solid #ddd;border-radius:14px;padding:16px;margin:12px 0">
          <p style="margin:0;color:#666;font-size:12px">${escapeHtml(message.receivedAt)} · ${escapeHtml(message.kind)} · ${escapeHtml(message.authorization ? "authorized" : "no auth")}</p>
          <h2 style="margin:6px 0;font-size:17px">${escapeHtml(message.subject)}</h2>
          <p style="margin:0 0 8px;font-size:13px">From ${escapeHtml(message.from)}<br />To ${escapeHtml(message.to)}</p>
          <pre style="white-space:pre-wrap;background:#f6f2e7;padding:12px;border-radius:10px;font-size:13px">${linkify(message.text)}</pre>
        </article>`,
    )
    .join("");

  return `<!doctype html>
<html><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width" />
<title>Fake email provider</title></head>
<body style="max-width:760px;margin:40px auto;padding:0 18px;font:15px/1.5 system-ui,sans-serif;color:#1b1a16">
  <h1 style="font-size:24px;margin-bottom:4px">Fake email provider</h1>
  <p style="margin-top:0;color:#666">${messages.length} message(s). This inbox is local and temporary.</p>
  <p><a href="/messages">JSON</a> · <a href="/">Refresh</a></p>
  ${rows || "<p>No messages yet.</p>"}
</body></html>`;
}

export function createFakeEmailProvider() {
  const messages = [];
  let failNext = false;

  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");

    if (request.method === "GET" && url.pathname === "/health") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ ok: true, messages: messages.length }));
      return;
    }

    if (request.method === "GET" && url.pathname === "/messages") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ messages }));
      return;
    }

    if (request.method === "DELETE" && url.pathname === "/messages") {
      messages.length = 0;
      response.writeHead(204);
      response.end();
      return;
    }

    if (request.method === "GET" && url.pathname === "/") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(page(messages));
      return;
    }

    if (request.method === "POST" && url.pathname === "/emails") {
      if (failNext) {
        failNext = false;
        response.writeHead(500, { "content-type": "application/json" });
        response.end(JSON.stringify({ error: "fake_provider_failure" }));
        return;
      }

      let raw = "";
      request.setEncoding("utf8");
      request.on("data", (chunk) => {
        raw += chunk;
        if (raw.length > 1_000_000) request.destroy();
      });
      request.on("end", () => {
        let body;
        try {
          body = JSON.parse(raw);
        } catch {
          response.writeHead(400, { "content-type": "application/json" });
          response.end(JSON.stringify({ error: "bad_json" }));
          return;
        }

        if (!body || typeof body.to !== "string" || typeof body.subject !== "string") {
          response.writeHead(422, { "content-type": "application/json" });
          response.end(JSON.stringify({ error: "missing_fields" }));
          return;
        }

        const message = {
          id: `fake-${messages.length + 1}`,
          kind: "resend",
          receivedAt: new Date().toISOString(),
          authorization: request.headers.authorization ?? "",
          from: String(body.from ?? ""),
          to: body.to,
          subject: body.subject,
          text: String(body.text ?? ""),
          html: body.html ?? null,
        };
        messages.push(message);

        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify({ id: message.id }));
      });
      return;
    }

    response.writeHead(404, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: "not_found" }));
  });

  return {
    messages,
    failNextRequest() {
      failNext = true;
    },
    start(port = 0) {
      return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, "127.0.0.1", () => {
          server.off("error", reject);
          resolve(server.address().port);
        });
      });
    },
    stop() {
      return new Promise((resolve) => {
        if (!server.listening) return resolve();
        server.close(() => resolve());
        server.closeIdleConnections?.();
        // fetch keeps a socket open; do not let a test hang on shutdown.
        setTimeout(() => server.closeAllConnections?.(), 1_000).unref?.();
      });
    },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const provider = createFakeEmailProvider();
  const port = Number(process.env.FAKE_EMAIL_PORT ?? 4010);
  await provider.start(port);
  console.info(`Fake email provider: http://127.0.0.1:${port}`);
  console.info(`POST endpoint:       http://127.0.0.1:${port}/emails`);
}
