import { launch, evaluate, shot } from "./cdp.mjs";
const b = await launch(9335);
await b.S("Emulation.setDeviceMetricsOverride", { width: 390, height: 1000, deviceScaleFactor: 2, mobile: true });
await b.S("Page.navigate", { url: "file:///workspace/kept-design/motion/01-stamp-landing.html" });
await new Promise(r => setTimeout(r, 1200));
await evaluate(b.S, "document.querySelector('.play').click()");
let last = 0;
for (const m of [60, 120, 200, 300, 450, 650, 900]) {
  await new Promise(r => setTimeout(r, m - last)); last = m;
  await shot(b.S, "/tmp/rv/ss-" + m + ".png", { x: 20, y: 230, width: 350, height: 200 });
  console.log(m, await evaluate(b.S, "document.querySelector('.togo').textContent + ' | ' + document.querySelector('.stamp').getAttribute('style') + ' | anims ' + document.querySelector('.stamp').getAnimations().length"));
}
b.close();
