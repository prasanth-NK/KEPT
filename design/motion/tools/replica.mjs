import { launch, evaluate, shot } from "./cdp.mjs";
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
for (const [mode, w, mobile] of [["phone", 390, true], ["desktop", 1280, false]]) {
  const b = await launch(9370);
  await b.S("Emulation.setDeviceMetricsOverride", { width: w, height: 1400, deviceScaleFactor: mode === "phone" ? 2 : 1, mobile: false });
  await b.S("Page.navigate", { url: "file:///workspace/kept-design/motion/tools/page-replica.html" });
  await sleep(1500);
  const info = await evaluate(b.S, "JSON.stringify([...document.querySelectorAll('.km-root[data-moment]')].map(r => r.getAttribute('data-moment') + ':' + r.querySelector('.state').textContent + ':' + Math.round(r.getBoundingClientRect().width)))");
  console.log(mode, info);
  await shot(b.S, "/tmp/rv/rep-" + mode + ".png");
  const res = await evaluate(b.S, "(async () => { const out = []; const roots = [...document.querySelectorAll('.km-root[data-moment]')]; for (const r of roots) { r.querySelector('.play').click(); await new Promise(s => setTimeout(s, 6500)); out.push(r.getAttribute('data-moment') + ' -> ' + r.querySelector('.state').textContent + ' btn=' + r.querySelector('.play .lbl').textContent); } window.dispatchEvent(new CustomEvent('kept-reduced', { detail: true })); for (const r of roots) { r.querySelector('.play').click(); await new Promise(s => setTimeout(s, 500)); out.push(r.getAttribute('data-moment') + ' reduced -> ' + r.querySelector('.state').textContent + ' sw=' + r.querySelector('.switch').getAttribute('aria-checked')); } return out.join(' | '); })()");
  console.log(mode, res);
  await shot(b.S, "/tmp/rv/rep-" + mode + "-reduced.png");
  const errs = b.events.filter(e => e.method === "Runtime.exceptionThrown" || e.method === "Runtime.consoleAPICalled" || e.method === "Log.entryAdded").map(e => JSON.stringify(e.params).slice(0, 300));
  console.log(mode, "console issues", errs.length, errs.join(" | "));
  b.close();
}
