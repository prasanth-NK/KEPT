function initDemo(root) {
// Port of KEPT src/lib/motion/spring.ts (Apple two-parameter spring: response in seconds, damping ratio).
// Same maths and fixed sub-steps, so the motion matches the app's helper.
class Spring {
  constructor(value, options, onFrame) {
    this.value = value; this.velocity = 0; this.target = value; this.raf = 0; this.last = 0;
    this.response = options.response ?? 0.4; this.damping = options.damping ?? 1; this.onFrame = onFrame;
    this.onRest = null;
  }
  get current() { return this.value; }
  set(value) { this.stop(); this.value = value; this.target = value; this.velocity = 0; this.onFrame(value); }
  to(target, velocity = 0) {
    this.target = target; this.velocity = velocity;
    if (this.raf) return;
    this.last = 0; this.raf = requestAnimationFrame(this.tick);
  }
  stop() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }
  tick = (now) => {
    if (!this.last) this.last = now;
    const frame = Math.min((now - this.last) / 1000, 1 / 20);
    this.last = now;
    const omega = (2 * Math.PI) / this.response;
    const stiffness = omega * omega;
    const friction = 2 * omega * this.damping;
    const steps = Math.max(1, Math.ceil(frame / (1 / 240)));
    const dt = frame / steps;
    for (let i = 0; i < steps; i += 1) {
      const force = -stiffness * (this.value - this.target) - friction * this.velocity;
      this.velocity += force * dt;
      this.value += this.velocity * dt;
    }
    this.onFrame(this.value);
    if (Math.abs(this.value - this.target) < 0.0005 && Math.abs(this.velocity) < 0.005) {
      this.value = this.target; this.velocity = 0; this.onFrame(this.value); this.raf = 0;
      if (this.onRest) this.onRest();
      return;
    }
    this.raf = requestAnimationFrame(this.tick);
  };
}
function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// KEPT motion mockups: four moments. Plain JS + the ported spring helper (spring.js). No animation library.

// ---------- Brand (swappable in brand.mjs) ----------
const BRAND = { name: "Kept." };
root.querySelectorAll("[data-brand]").forEach((el) => {
  /* brand is in the markup */
});

// ---------- Reduced motion: OS setting OR the visible switch ----------
const sw = root.querySelector(".switch");
let forced = false;
function reduced() { return forced || sharedReduced || prefersReducedMotion(); }
function paintSwitch() {
  if (!sw) return;
  sw.setAttribute("aria-checked", reduced() ? "true" : "false");
  sw.querySelector(".sw-state").textContent = reduced() ? "On" : "Off";
}
if (sw) sw.addEventListener("click", () => { forced = !reduced(); paintSwitch(); reset(); });
let sharedReduced = false;
const onShared = (e) => { sharedReduced = !!e.detail; forced = sharedReduced; paintSwitch(); reset(); };
window.addEventListener("kept-reduced", onShared);
paintSwitch();

// ---------- Helpers ----------
const ease = {
  out: "cubic-bezier(0.22, 1, 0.36, 1)",
  inOut: "cubic-bezier(0.65, 0, 0.35, 1)",
  in: "cubic-bezier(0.55, 0, 1, 0.45)",
};
let running = [];
function anim(el, frames, opts) {
  const a = el.animate(frames, { fill: "both", ...opts });
  running.push(a);
  return a;
}
function cancelAll() { running.forEach((a) => a.cancel()); running = []; springs.forEach((s) => s.stop()); springs = []; timers.forEach(clearTimeout); timers = []; }
let springs = [], timers = [];
const wait = (ms) => new Promise((res) => { timers.push(setTimeout(res, ms)); });
const $ = (s, r = root) => r.querySelector(s);
const $$ = (s, r = root) => [...r.querySelectorAll(s)];

function qrSvg(size = 76, seed = 107) {
  const n = 21; let s = seed;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return (s >>> 24) & 1; };
  const rects = [];
  const inF = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  const finder = (ox, oy) => { rects.push('<rect x="'+ox+'" y="'+oy+'" width="7" height="7" fill="#111612"/>'); rects.push('<rect x="'+(ox+1)+'" y="'+(oy+1)+'" width="5" height="5" fill="#fff"/>'); rects.push('<rect x="'+(ox+2)+'" y="'+(oy+2)+'" width="3" height="3" fill="#111612"/>'); };
  finder(0,0); finder(n-7,0); finder(0,n-7);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (inF(r,c)) continue;
    if (r === 6 || c === 6) { if ((r+c)%2===0) rects.push('<rect x="'+c+'" y="'+r+'" width="1" height="1" fill="#111612"/>'); continue; }
    if (rand()) rects.push('<rect x="'+c+'" y="'+r+'" width="1" height="1" fill="#111612"/>');
  }
  return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 '+n+' '+n+'" shape-rendering="crispEdges" aria-hidden="true">'+rects.join("")+'</svg>';
}
/* QR is in the markup */

// ---------- Stamp helpers shared by moments 1 and 2 ----------
function setCount(from, to, animate) {
  const box = $(".countbox");
  const a = box.querySelector(".from"), b = box.querySelector(".to");
  a.textContent = from; b.textContent = to;
  if (!animate) { a.style.transform = "translateY(-100%)"; a.style.opacity = "0"; b.style.transform = "translateY(0)"; b.style.opacity = "1"; return; }
  a.style.transform = ""; a.style.opacity = ""; b.style.transform = "translateY(100%)"; b.style.opacity = "0";
}
function fillSlot(i, on) {
  const f = $$(".slot")[i].querySelector(".fill");
  f.style.opacity = on ? "1" : "0"; f.style.transform = "none";
}
function placeStamp(i) {
  const slot = $$(".slot")[i], card = $(".shopcard"), st = $(".stamp");
  const sr = slot.getBoundingClientRect(), cr = card.getBoundingClientRect();
  st.style.left = sr.left - cr.left + sr.width / 2 + "px";
  st.style.top = sr.top - cr.top + sr.height / 2 + "px";
  return st;
}

// The press: the stamp drops in from above, lands with weight (spring, damping 1 so no bounce),
// the slot fills underneath as it touches, then the stamp lifts away.
async function pressStamp(i, { lift = true } = {}) {
  const st = placeStamp(i);
  const slotFill = $$(".slot")[i].querySelector(".fill");
  st.style.opacity = "1";
  let touched = false;
  const apply = (v) => {
    // v: 1 = hovering above, 0 = pressed on the slot
    st.style.transform = "translateY(" + (-46 * v) + "px) scale(" + (1 + 0.55 * v) + ")";
    st.style.opacity = String(Math.min(1, (1 - v) * 3));
  };
  apply(1);
  await new Promise((res) => {
    let landed = false;
    const s = new Spring(1, { response: 0.2, damping: 1 }, (v) => {
      apply(v);
      if (!landed && v < 0.03) { landed = true; res(); }
      if (!touched && v < 0.12) {
        touched = true;
        slotFill.style.opacity = "1";
        anim(slotFill, [{ transform: "scale(0.82)" }, { transform: "scale(1)" }], { duration: 220, easing: ease.out });
      }
    });
    s.onRest = res; springs.push(s); s.to(0);
  });
  if (!lift) return;
  await wait(40);
  await anim(st, [
    { transform: "translateY(0) scale(1)", opacity: 1 },
    { transform: "translateY(-30px) scale(1.25)", opacity: 0 },
  ], { duration: 170, easing: ease.out }).finished;
}

function rollCount(from, to) {
  const box = $(".countbox");
  const a = box.querySelector(".from"), b = box.querySelector(".to");
  anim(a, [{ transform: "translateY(0)", opacity: 1 }, { opacity: 0, offset: 0.45 }, { transform: "translateY(-100%)", opacity: 0 }], { duration: 260, easing: ease.out });
  return anim(b, [{ transform: "translateY(100%)", opacity: 0 }, { opacity: 0, offset: 0.4 }, { transform: "translateY(0)", opacity: 1 }], { duration: 260, easing: ease.out }).finished;
}

// ---------- Moments ----------
const moment = root.getAttribute("data-moment");
const stateEl = $(".state");
const playBtn = $(".play");

const scenes = {
  stamp: {
    start() {
      for (let i = 0; i < 8; i++) fillSlot(i, i < 5);
      setCount(5, 6, false); $(".countbox .from").style.cssText = ""; $(".countbox .to").style.cssText = "transform:translateY(100%);opacity:0";
      $(".stamp").style.opacity = "0";
      $(".result .h").textContent = "5 of 8 stamps."; $(".result .s").textContent = "Ready for the next visit.";
      $(".count .togo").textContent = "3 to go";
    },
    end() {
      for (let i = 0; i < 8; i++) fillSlot(i, i < 6);
      setCount(5, 6, false);
      $(".stamp").style.opacity = "0";
      $(".result .h").textContent = "6 of 8 stamps."; $(".result .s").textContent = "Stamp added for Hannah.";
      $(".count .togo").textContent = "2 to go";
    },
    async play() {
      const t0 = performance.now();
      const p = pressStamp(5);
      await wait(230);
      const c = rollCount(5, 6);
      $(".count .togo").textContent = "2 to go";
      $(".result .h").textContent = "6 of 8 stamps."; $(".result .s").textContent = "Stamp added for Hannah.";
      await Promise.all([p, c]);
      window.__done = Math.round(performance.now() - t0);
    },
  },
  reward: {
    start() {
      for (let i = 0; i < 8; i++) fillSlot(i, i < 7);
      $(".countbox .from").textContent = "7"; $(".countbox .to").textContent = "8";
      $(".countbox .from").style.cssText = ""; $(".countbox .to").style.cssText = "transform:translateY(100%);opacity:0";
      $(".stamp").style.opacity = "0";
      $(".count .togo").textContent = "1 to go";
      const rb = $(".reward-banner"); rb.style.opacity = "0"; rb.style.transform = "translateY(8px)";
      $(".sheen").style.opacity = "0";
      $$(".slot .ring").forEach((r) => (r.style.opacity = "0"));
    },
    end() {
      for (let i = 0; i < 8; i++) fillSlot(i, true);
      setCount(7, 8, false);
      $(".stamp").style.opacity = "0";
      $(".count .togo").textContent = "Reward ready";
      const rb = $(".reward-banner"); rb.style.opacity = "1"; rb.style.transform = "none";
    },
    async play() {
      const t0 = performance.now();
      const p = pressStamp(7);
      await wait(230);
      rollCount(7, 8);
      $(".count .togo").textContent = "Reward ready";
      await p;
      // restrained celebration: one soft ring from the last slot, one sheen across the banner
      const ring = $$(".slot")[7].querySelector(".ring");
      anim(ring, [{ transform: "scale(0.8)", opacity: 0.7 }, { transform: "scale(1.9)", opacity: 0 }], { duration: 620, easing: ease.out });
      const rb = $(".reward-banner");
      const b = anim(rb, [{ transform: "translateY(8px)", opacity: 0 }, { transform: "translateY(0)", opacity: 1 }], { duration: 360, easing: ease.out, delay: 60 });
      const sh = $(".sheen");
      anim(sh, [{ transform: "translateX(-110%)", opacity: 0 }, { transform: "translateX(60%)", opacity: 1, offset: 0.4 }, { transform: "translateX(260%)", opacity: 0 }], { duration: 700, easing: ease.inOut, delay: 260 });
      await b.finished;
      await wait(420);
      window.__done = Math.round(performance.now() - t0);
    },
  },
  wheel: {
    start() {
      wheel.style.transform = "rotate(" + wheelAngle + "deg)";
      const pr = $(".prize-result"); pr.style.opacity = "0"; pr.style.transform = "translateY(6px)";
      $(".pointer").style.transform = "none";
    },
    end() {
      wheelAngle = targetAngle();
      wheel.style.transform = "rotate(" + wheelAngle + "deg)";
      const pr = $(".prize-result"); pr.style.opacity = "1"; pr.style.transform = "none";
    },
    async play() {
      const t0 = performance.now();
      // Always land on the server's prize: rotate forward to the next angle that puts its segment centre under the pointer, plus full turns.
      const end = targetAngle(wheelAngle);
      const a = anim(wheel, [{ transform: "rotate(" + wheelAngle + "deg)" }, { transform: "rotate(" + end + "deg)" }], { duration: 4200, easing: "cubic-bezier(0.16, 0.72, 0.12, 1)" });
      // pointer ticks as segment edges pass: small, physical, driven by angle
      tickPointer(a, wheelAngle, end);
      await a.finished;
      wheelAngle = end % 360;
      wheel.style.transform = "rotate(" + wheelAngle + "deg)";
      a.cancel();
      const pr = $(".prize-result");
      await anim(pr, [{ transform: "translateY(6px)", opacity: 0 }, { transform: "translateY(0)", opacity: 1 }], { duration: 320, easing: ease.out }).finished;
      window.__done = Math.round(performance.now() - t0);
      window.__wheelCheck = checkWheel();
    },
  },
  wallet: {
    start() { walletState(0); },
    end() { walletState(1); },
    async play() {
      const t0 = performance.now();
      const fly = $(".flying");
      const from = rectIn($(".join-card-src")), to = rectIn($(".wc-alder"));
      fly.style.left = from.left + "px"; fly.style.top = from.top + "px"; fly.style.width = from.width + "px";
      const dx = to.left - from.left, dy = to.top - from.top, sc = to.width / from.width;
      // join page gives way to the wallet
      anim($(".joinview"), [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(0.98)" }], { duration: 420, easing: ease.inOut, delay: 160 });
      anim($(".walletview"), [{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: ease.inOut, delay: 160 });
      // the stack opens to receive the card
      const tide = $(".wc-tide"), mar = $(".wc-marlow");
      anim(mar, [{ transform: "translateY(0)" }, { transform: "translateY(-14px)", offset: 0.55 }, { transform: "translateY(0)" }], { duration: 1100, easing: ease.inOut, delay: 200 });
      anim(tide, [{ transform: "translateY(0)" }, { transform: "translateY(-22px)", offset: 0.55 }, { transform: "translateY(0)" }], { duration: 1100, easing: ease.inOut, delay: 200 });
      fly.style.opacity = "1";
      const f = anim(fly, [
        { transform: "translate(0,0) scale(1)", offset: 0 },
        { transform: "translate(" + dx * 0.35 + "px," + (dy * 0.35 - 26) + "px) scale(" + (1 + (sc - 1) * 0.35) + ") rotate(-2deg)", offset: 0.45 },
        { transform: "translate(" + dx + "px," + dy + "px) scale(" + sc + ") rotate(0deg)", offset: 1 },
      ], { duration: 1050, easing: "cubic-bezier(0.32, 0.72, 0, 1)", delay: 120 });
      await f.finished;
      $(".wc-alder").style.opacity = "1";
      fly.style.opacity = "0"; f.cancel();
      const ad = $(".added");
      await anim(ad, [{ opacity: 0, transform: "translate(-50%, 8px)" }, { opacity: 1, transform: "translate(-50%, 0)" }], { duration: 300, easing: ease.out }).finished;
      window.__done = Math.round(performance.now() - t0);
    },
  },
};

function rectIn(el) {
  const stage = $(".stage").getBoundingClientRect(), r = el.getBoundingClientRect();
  return { left: r.left - stage.left, top: r.top - stage.top, width: r.width, height: r.height };
}
function walletState(done) {
  $(".joinview").style.opacity = done ? "0" : "1"; $(".joinview").style.transform = "none";
  $(".walletview").style.opacity = done ? "1" : "0";
  $(".wc-alder").style.opacity = done ? "1" : "0";
  $(".flying").style.opacity = "0";
  const ad = $(".added"); ad.style.opacity = done ? "1" : "0"; ad.style.transform = "translateX(-50%)";
  $(".wc-tide").style.transform = "none"; $(".wc-marlow").style.transform = "none";
}

// ---------- Wheel geometry ----------
// Segment i spans [i*seg, (i+1)*seg) degrees clockwise from the top. Pointer is at the top.
const PRIZES = ["Free cut and finish", "10% off", "Free beard trim", "10% off", "Free hot towel shave", "10% off"];
const SERVER_PRIZE = "Free beard trim"; // example: the prize the server already chose
let wheel = $(".wheel"), wheelAngle = 0;
const SEG = 360 / PRIZES.length;
function targetAngle(from = 0) {
  const i = PRIZES.indexOf(SERVER_PRIZE);
  const centre = i * SEG + SEG / 2;
  const want = (360 - centre) % 360; // rotation that brings the centre to the top
  const turns = 5;
  let end = Math.ceil(from / 360) * 360 + turns * 360 + want;
  while (end - from < turns * 360) end += 360;
  return end;
}
function checkWheel() {
  const i = PRIZES.indexOf(SERVER_PRIZE);
  const centre = i * SEG + SEG / 2;
  const at = ((centre + wheelAngle) % 360 + 360) % 360; // where the prize centre ends up
  return { prize: SERVER_PRIZE, angleAtPointer: Math.round(Math.min(at, 360 - at) * 10) / 10 };
}
function tickPointer(a, from, end) {
  const ptr = $(".pointer");
  let last = Math.floor((from + SEG / 2) / SEG);
  const start = performance.now();
  const step = () => {
    if (a.playState !== "running") { ptr.style.transform = "none"; return; }
    const t = a.effect.getComputedTiming().progress ?? 0;
    // read current angle from the transform matrix
    const m = new DOMMatrixReadOnly(getComputedStyle(wheel).transform);
    const ang = (Math.atan2(m.b, m.a) * 180) / Math.PI;
    const abs = from + (((ang - from) % 360) + 360) % 360;
    const k = Math.floor((abs + SEG / 2) / SEG);
    if (k !== last) { last = k; ptr.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(-9deg)", offset: 0.35 }, { transform: "rotate(0deg)" }], { duration: 160, easing: "ease-out" }); }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
if (moment === "wheel") {
  // draw the wheel
  const R = 150, C = 150;
  const pt = (deg, r) => { const a = ((deg - 90) * Math.PI) / 180; return [C + r * Math.cos(a), C + r * Math.sin(a)]; };
  let svg = '<svg viewBox="0 0 300 300" aria-hidden="true">';
  const list = (p) => p === "10% off" ? [p] : p.replace("Free ", "Free|").split("|").map(x => x.trim());
  PRIZES.forEach((p, i) => {
    const a0 = i * SEG, a1 = (i + 1) * SEG;
    const [x0, y0] = pt(a0, R - 6), [x1, y1] = pt(a1, R - 6);
    const fill = i % 2 ? "#2A2B31" : "#1E1F24";
    svg += '<path d="M' + C + ' ' + C + ' L' + x0 + ' ' + y0 + ' A' + (R - 6) + ' ' + (R - 6) + ' 0 0 1 ' + x1 + ' ' + y1 + ' Z" fill="' + fill + '"/>';
    const mid = a0 + SEG / 2;
    const left = mid > 180;
    const L = left ? list(p).reverse() : list(p);
    const anchor = left ? "start" : "end";
    const tx = left ? C - 128 : C + 128;
    svg += '<g transform="rotate(' + (left ? mid + 90 : mid - 90) + ' ' + C + ' ' + C + ')"><text x="' + tx + '" y="' + C + '" text-anchor="' + anchor + '" font-family="Figtree, sans-serif" font-weight="700" font-size="12.5" fill="' + (i % 2 ? "#F2F2F0" : "#D8A25E") + '">' +
      L.map((l, k) => '<tspan x="' + tx + '" dy="' + (k ? 14 : (L.length > 1 ? -3 : 4)) + '">' + l + "</tspan>").join("") + "</text></g>";
  });
  svg += '<circle cx="150" cy="150" r="146" fill="none" stroke="#D8A25E" stroke-width="6"/></svg>';
  /* wheel is in the markup */
  $(".prize-result .p").textContent = SERVER_PRIZE;
}

// ---------- Controls ----------
const scene = scenes[moment];
let played = false, busy = false, token = 0;
function setBtn() { playBtn.querySelector(".lbl").textContent = played ? "Replay" : "Play"; }
function reset() {
  token++; cancelAll(); busy = false; played = false;
  scene.start(); setBtn();
  stateEl.textContent = reduced() ? "Reduced motion is on: Play shows the end state with a plain fade." : "Ready.";
  window.__done = null;
}
async function play() {
  const my = ++token;
  cancelAll();
  scene.start();
  busy = true; played = true; setBtn();
  if (reduced()) {
    scene.end();
    stateEl.textContent = "Reduced motion: end state, plain fade.";
    await $(".stage").animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 200, easing: "ease-out" }).finished.catch(() => {});
    if (my === token) { busy = false; window.__done = 200; }
    return;
  }
  stateEl.textContent = "Playing…";
  try { await scene.play(); } catch (e) { /* cancelled by replay or reset */ }
  if (my === token) { busy = false; stateEl.textContent = "Finished. Press Replay to watch again."; }
}
playBtn.addEventListener("click", play);
reset();
window.__motion = { play, reset, reduced, checkWheel: moment === "wheel" ? checkWheel : null, prizes: moment === "wheel" ? PRIZES : null };

return () => { cancelAll(); window.removeEventListener('kept-reduced', onShared); };
}
