import { launch, evaluate, shot } from "./cdp.mjs";
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
for (const mobile of [true, false]) {
const b = await launch(9372);
await b.S("Emulation.setDeviceMetricsOverride", { width: 390, height: 1400, deviceScaleFactor: 2, mobile });
await b.S("Page.navigate", { url: "file:///workspace/kept-design/motion/01-stamp-landing.html" });
await sleep(1200);
console.log(mobile, await evaluate(b.S, "JSON.stringify({iw: innerWidth, mq: matchMedia('(min-width: 860px)').matches})"));
await b.S("Page.navigate", { url: "file:///workspace/kept-design/motion/tools/page-replica.html" });
await sleep(1200);
console.log(mobile, "replica", await evaluate(b.S, "JSON.stringify({iw: innerWidth, mq: matchMedia('(min-width: 860px)').matches, vp: !!document.querySelector('meta[name=viewport]')})"));
await shot(b.S, "/tmp/rv/rep390-" + mobile + ".png");
b.close();
}
