import { launch, evaluate } from "./cdp.mjs";
const b = await launch(9335);
await b.S("Emulation.setDeviceMetricsOverride", { width: 390, height: 1000, deviceScaleFactor: 2, mobile: true });
await b.S("Page.navigate", { url: "file:///workspace/kept-design/motion/01-stamp-landing.html" });
await new Promise(r => setTimeout(r, 1200));
await evaluate(b.S, "document.querySelector('.play').click()");
for (const m of [400, 500, 600, 700, 800, 1000, 1500]) {
  await new Promise(r => setTimeout(r, 100));
  console.log(await evaluate(b.S, "JSON.stringify(document.querySelector('.stamp').getAnimations().map(a=>({t:a.currentTime,s:a.playState,p:a.playbackRate}))) + ' op=' + getComputedStyle(document.querySelector('.stamp')).opacity"));
}
b.close();
