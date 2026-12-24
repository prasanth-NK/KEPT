import { launch, evaluate } from "./cdp.mjs";
const b = await launch(9335);
await b.S("Emulation.setDeviceMetricsOverride", { width: 390, height: 1000, deviceScaleFactor: 2, mobile: true });
await b.S("Page.navigate", { url: "file:///workspace/kept-design/motion/01-stamp-landing.html" });
await new Promise(r => setTimeout(r, 1200));
console.log(await evaluate(b.S, "(async () => { const {Spring} = await import('./spring.js'); const log=[]; const t0=performance.now(); let frames=0; await new Promise(res => { const s = new Spring(1,{response:0.26,damping:1}, v => { frames++; if (frames%5===0) log.push([Math.round(performance.now()-t0), +v.toFixed(4)]); }); s.onRest = () => { log.push(['rest', Math.round(performance.now()-t0)]); res(); }; s.to(0); setTimeout(()=>{log.push(['timeout', frames]); res();}, 3000); }); return JSON.stringify(log); })()"));
b.close();
