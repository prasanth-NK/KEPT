import { launch, evaluate, shot } from "./cdp.mjs";
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const b = await launch(9371);
await b.S("Emulation.setDeviceMetricsOverride", { width: 390, height: 1400, deviceScaleFactor: 1, mobile: true });
await b.S("Page.navigate", { url: "file:///workspace/kept-design/motion/tools/page-replica.html" });
await sleep(1500);
console.log(await evaluate(b.S, "JSON.stringify({iw: innerWidth, roots: [...document.querySelectorAll('.km-root[data-moment]')].map(r => Math.round(r.getBoundingClientRect().width)), mq: matchMedia('(min-width: 860px)').matches, layout: getComputedStyle(document.querySelector('.layout')).gridTemplateColumns})"));
await shot(b.S, "/tmp/rv/rep390.png");
b.close();
