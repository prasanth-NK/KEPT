// Minimal CDP driver: node cdp driver not needed; used by capture scripts.
import { spawn } from "node:child_process";
export async function launch(port = 9333) {
  const p = spawn("google-chrome", ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", "--allow-file-access-from-files", "--remote-debugging-port=" + port, "--user-data-dir=/tmp/chrome-motion-" + port, "about:blank"], { stdio: "ignore" });
  let url;
  for (let i = 0; i < 50 && !url; i++) {
    try { const r = await fetch("http://127.0.0.1:" + port + "/json/version"); url = (await r.json()).webSocketDebuggerUrl; } catch { await new Promise(r => setTimeout(r, 200)); }
  }
  const ws = new WebSocket(url);
  await new Promise((res) => ws.addEventListener("open", res));
  let id = 0; const pending = new Map(); const events = [];
  ws.addEventListener("message", (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } else events.push(d); });
  const send = (method, params = {}, sessionId) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
  const { result: t } = await send("Target.createTarget", { url: "about:blank" });
  const { result: s } = await send("Target.attachToTarget", { targetId: t.targetId, flatten: true });
  const sid = s.sessionId;
  const S = (m, p) => send(m, p, sid);
  await S("Page.enable"); await S("Runtime.enable"); await S("Log.enable");
  return { p, S, events, sid, close: () => { ws.close(); p.kill(); } };
}
export async function evaluate(S, expr) {
  const r = await S("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
  return r.result?.result?.value;
}
export async function shot(S, path, clip) {
  const fs = await import("node:fs");
  const r = await S("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
  fs.writeFileSync(path, Buffer.from(r.result.data, "base64"));
}
