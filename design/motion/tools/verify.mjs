import { launch, evaluate, shot } from "./cdp.mjs";
const files = ["01-stamp-landing", "02-reward-ready", "03-prize-wheel", "04-card-into-wallet"];
const out = [];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
for (const [mode, w, h, mobile] of [["phone", 390, 1100, true], ["desktop", 1280, 1000, false]]) {
  const b = await launch(9340);
  await b.S("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: mode === "phone" ? 2 : 1, mobile });
  for (const f of files) {
    await b.S("Page.navigate", { url: "file:///workspace/kept-design/motion/" + f + ".html" });
    await sleep(1200);
    const st = () => evaluate(b.S, "JSON.stringify({state: document.querySelector('.state').textContent, btn: document.querySelector('.play .lbl').textContent, sw: document.querySelector('.switch').getAttribute('aria-checked'), done: window.__done, wheel: window.__wheelCheck})");
    await shot(b.S, "/tmp/rv/v-" + mode + "-" + f + "-start.png");
    out.push(mode + " " + f + " start " + await st());
    await evaluate(b.S, "document.querySelector('.play').click()");
    await sleep(f.startsWith("03") ? 2300 : f.startsWith("04") ? 700 : f.startsWith("02") ? 300 : 150);
    await shot(b.S, "/tmp/rv/v-" + mode + "-" + f + "-mid.png");
    await sleep(5000);
    await shot(b.S, "/tmp/rv/v-" + mode + "-" + f + "-end.png");
    out.push(mode + " " + f + " end " + await st());
    // replay
    await evaluate(b.S, "document.querySelector('.play').click()");
    await sleep(120);
    out.push(mode + " " + f + " replay+120ms " + await st());
    await sleep(6000);
    out.push(mode + " " + f + " replay end " + await st());
    // reduced motion switch
    await evaluate(b.S, "document.querySelector('.switch').click()");
    await sleep(100);
    out.push(mode + " " + f + " switch " + await st());
    await evaluate(b.S, "document.querySelector('.play').click()");
    await sleep(100);
    await shot(b.S, "/tmp/rv/v-" + mode + "-" + f + "-reduced.png");
    await sleep(500);
    out.push(mode + " " + f + " reduced end " + await st());
  }
  // OS prefers-reduced-motion
  await b.S("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await b.S("Page.navigate", { url: "file:///workspace/kept-design/motion/02-reward-ready.html" });
  await sleep(1000);
  out.push(mode + " OS reduced: switch=" + await evaluate(b.S, "document.querySelector('.switch').getAttribute('aria-checked')"));
  await evaluate(b.S, "document.querySelector('.play').click()"); await sleep(600);
  out.push(mode + " OS reduced after play: " + await evaluate(b.S, "document.querySelector('.state').textContent + ' banner opacity ' + getComputedStyle(document.querySelector('.reward-banner')).opacity"));
  const errs = b.events.filter(e => e.method === "Runtime.exceptionThrown" || e.method === "Runtime.consoleAPICalled" || (e.method === "Log.entryAdded" && e.params.entry.level !== "verbose")).map(e => JSON.stringify(e.params).slice(0, 300));
  out.push(mode + " console issues: " + errs.length + " " + errs.join(" | "));
  b.close();
}
console.log(out.join("\n"));
