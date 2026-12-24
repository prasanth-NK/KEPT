import { launch, evaluate, shot } from "./cdp.mjs";
import fs from "node:fs";
const files = [["01-stamp-landing", 2600], ["02-reward-ready", 3200], ["03-prize-wheel", 6200], ["04-card-into-wallet", 3400]];
const b = await launch(9350);
await b.S("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
fs.rmSync("/tmp/rec", { recursive: true, force: true }); fs.mkdirSync("/tmp/rec");
let n = 0; const log = [];
for (const [f, dur] of files) {
  await b.S("Page.navigate", { url: "file:///workspace/kept-design/motion/" + f + ".html" });
  await new Promise(r => setTimeout(r, 1200));
  const frames = [];
  const handler = async () => {};
  await b.S("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await b.S("Page.startScreencast", { format: "png", everyNthFrame: 1, maxWidth: 390, maxHeight: 844 });
  const t0 = Date.now();
  // collect frames via polling events array
  let seen = b.events.length;
  const collect = () => { for (; seen < b.events.length; seen++) { const e = b.events[seen]; if (e.method === "Page.screencastFrame") { frames.push({ t: Date.now(), d: e.params.data }); b.S("Page.screencastFrameAck", { sessionId: e.params.sessionId }); } } };
  const iv = setInterval(collect, 10);
  await new Promise(r => setTimeout(r, 700));
  await evaluate(b.S, "document.querySelector('.play').click()");
  await new Promise(r => setTimeout(r, dur));
  collect(); clearInterval(iv);
  await b.S("Page.stopScreencast");
  // write with timing: hold each frame until next
  for (let i = 0; i < frames.length; i++) {
    const end = i + 1 < frames.length ? frames[i + 1].t : frames[i].t + 100;
    const reps = Math.max(1, Math.round((end - frames[i].t) / (1000 / 30)));
    for (let k = 0; k < reps; k++) fs.writeFileSync("/tmp/rec/f" + String(n++).padStart(5, "0") + ".png", Buffer.from(frames[i].d, "base64"));
  }
  log.push(f + " frames " + frames.length);
}
console.log(log.join("\n"), "total", n);
b.close();
