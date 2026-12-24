import { launch, evaluate, shot } from "./cdp.mjs";
const b = await launch(9336);
await b.S("Emulation.setDeviceMetricsOverride", { width: 390, height: 1100, deviceScaleFactor: 2, mobile: true });
for (const f of ["03-prize-wheel", "04-card-into-wallet"]) {
await b.S("Page.navigate", { url: "file:///workspace/kept-design/motion/" + f + ".html" });
await new Promise(r => setTimeout(r, 1200));
await shot(b.S, "/tmp/rv/" + f + "-start.png");
if (f.startsWith("04")) {
  await evaluate(b.S, "document.querySelector('.play').click()");
  let last = 0;
  for (const m of [150, 350, 600, 850, 1100]) { await new Promise(r => setTimeout(r, m-last)); last = m; await shot(b.S, "/tmp/rv/cc-" + m + ".png", {x: 16, y: 200, width: 358, height: 610}); }
}
}
b.close();
