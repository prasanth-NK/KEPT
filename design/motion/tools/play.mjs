import { launch, evaluate, shot } from "./cdp.mjs";
const [,, file, tag, mids] = process.argv;
const b = await launch(9334);
await b.S("Emulation.setDeviceMetricsOverride", { width: 390, height: 1000, deviceScaleFactor: 2, mobile: true });
await b.S("Page.navigate", { url: "file:///workspace/kept-design/motion/" + file });
await new Promise(r => setTimeout(r, 1200));
await evaluate(b.S, "document.querySelector('.play').click()");
let last = 0;
for (const m of mids.split(",").map(Number)) {
  await new Promise(r => setTimeout(r, m - last)); last = m;
  await shot(b.S, "/tmp/rv/" + tag + "-" + m + ".png");
}
await new Promise(r => setTimeout(r, 6000 - last));
await shot(b.S, "/tmp/rv/" + tag + "-end.png");
console.log(await evaluate(b.S, "JSON.stringify({done: window.__done, state: document.querySelector('.state').textContent, btn: document.querySelector('.play .lbl').textContent, wheel: window.__wheelCheck})"));
const errs = b.events.filter(e => e.method === "Runtime.exceptionThrown" || e.method === "Runtime.consoleAPICalled" || e.method === "Log.entryAdded").map(e => JSON.stringify(e.params).slice(0, 300));
console.log(errs.join("\n"));
b.close();
