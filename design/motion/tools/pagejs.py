import re
spring = open('spring.js').read().replace('export ', '')
js = open('motion.js').read()
js = re.sub(r'^import .*?;\n', '', js, flags=re.M)
# brand
a = js.index('// ---------- Brand'); b = js.index('// ---------- Reduced motion')
js = js[:a] + '''// ---------- Brand (swappable in brand.mjs) ----------
const BRAND = { name: "Kept." };
root.querySelectorAll("[data-brand]").forEach((el) => {
  el.innerHTML = '<span class="kept-mark kept-mark-sm" aria-hidden="true"></span><span>' + BRAND.name + "</span>";
});

''' + js[b:]
js = js.replace('const sw = document.querySelector(".switch");', 'const sw = root.querySelector(".switch");')
js = js.replace('let forced = new URLSearchParams(location.search).get("reduced") === "1";', 'let forced = false;')
js = js.replace('const $ = (s, r = document) => r.querySelector(s);', 'const $ = (s, r = root) => r.querySelector(s);')
js = js.replace('const $$ = (s, r = document) => [...r.querySelectorAll(s)];', 'const $$ = (s, r = root) => [...r.querySelectorAll(s)];')
js = js.replace('const moment = document.body.dataset.moment;', 'const moment = root.dataset.moment;')
js = js.replace('if (sw) sw.addEventListener("click", () => { forced = !reduced() ? true : false; if (!forced && prefersReducedMotion()) forced = false; paintSwitch(); reset(); });',
 'if (sw) sw.addEventListener("click", () => { forced = !reduced(); paintSwitch(); reset(); });\nlet sharedReduced = false;\nconst onShared = (e) => { sharedReduced = !!e.detail; forced = sharedReduced; paintSwitch(); reset(); };\nwindow.addEventListener("kept-reduced", onShared);')
js = js.replace('function reduced() { return forced || prefersReducedMotion(); }', 'function reduced() { return forced || sharedReduced || prefersReducedMotion(); }')
out = "function initDemo(root) {\n" + spring + "\n" + js + "\nreturn () => { cancelAll(); window.removeEventListener('kept-reduced', onShared); };\n}\n"
open('tools/page-demo.js','w').write(out)
print(len(out))
