import fs from "node:fs";
import { BRAND } from "./brand.mjs";
import { doc, card, qrSvg, jobs, save } from "./s2-lib.mjs";

const css = `
body { margin:0; background: var(--kept-surface); color: var(--kept-ink); font-family: var(--kept-font-sans); }
.panel { background:#fff; border:1px solid var(--kept-border); border-radius:24px; }
.tag { display:inline-flex; align-items:center; border-radius:99px; background:var(--kept-surface); border:1px solid var(--kept-border); padding:4px 10px; font-size:13px; font-weight:700; color:var(--kept-ink-muted); white-space:nowrap; }
.wl { font-weight:300; } .wh { font-weight:800; }
.h2 { margin:0; font-size:22px; letter-spacing:-0.02em; font-weight:800; }
.sub { margin:4px 0 0; font-size:15px; line-height:21px; color:var(--kept-ink-muted); }
`;

function nav(phone) {
  if (phone) return '<header style="height:60px;padding:0 16px;background:#fff;border-bottom:1px solid var(--kept-border);display:flex;align-items:center;justify-content:space-between;"><div style="display:flex;align-items:center;gap:10px;font-weight:800;font-size:17px;">'+BRAND.mark(true)+'Alder &amp; Oat</div><div style="display:flex;gap:8px;align-items:center;"><span style="min-height:44px;display:inline-flex;align-items:center;padding:0 14px;border-radius:99px;background:var(--kept-green);font-weight:700;font-size:15px;">Counter</span><span style="min-height:44px;display:inline-flex;align-items:center;padding:0 14px;border-radius:99px;background:var(--kept-surface);border:1px solid var(--kept-border);font-weight:700;font-size:15px;">Menu</span></div></header>';
  const item = (t, on) => '<span style="min-height:44px;display:inline-flex;align-items:center;padding:0 18px;border-radius:99px;font-size:15px;font-weight:700;'+(on ? 'background:var(--kept-green);color:var(--kept-ink);' : 'color:var(--kept-ink-muted);')+'">'+t+'</span>';
  return '<header style="height:68px;padding:0 40px;background:#fff;border-bottom:1px solid var(--kept-border);display:flex;align-items:center;justify-content:space-between;"><div style="display:flex;align-items:center;gap:12px;font-weight:800;font-size:17px;">'+BRAND.mark(true)+'Alder &amp; Oat <span class="tag">Dashboard · example shop</span></div><nav style="display:flex;gap:4px;">'+item("Counter")+item("Dashboard", true)+item("Customers")+'<span style="min-height:44px;display:inline-flex;align-items:center;padding:0 16px;border-radius:99px;font-size:15px;font-weight:700;color:var(--kept-ink-muted);">More ▾</span></nav><span style="font-size:15px;color:var(--kept-ink-muted);font-weight:600;">Maya · Soho</span></header>';
}

function ranges(phone) {
  return '<div style="display:inline-flex;gap:4px;padding:4px;border-radius:99px;background:#fff;border:1px solid var(--kept-border);">' + ["7 days", "30 days", "90 days"].map(t => '<span style="min-height:44px;display:inline-flex;align-items:center;padding:0 '+(phone ? 0 : 18)+'px;'+(phone ? 'flex:1;justify-content:center;' : '')+'border-radius:99px;font-size:15px;font-weight:700;'+(t === "30 days" ? 'background:var(--kept-ink);color:#fff;' : 'color:var(--kept-ink-muted);')+'">'+t+'</span>').join("") + '</div>';
}

function header(phone) {
  const greet = '<h1 style="margin:0;font-size:'+(phone ? 32 : 44)+'px;line-height:1.05;letter-spacing:-0.035em;"><span class="wl">Good afternoon,</span> <span class="wh">Maya</span></h1>' +
    '<p style="margin:8px 0 0;font-size:'+(phone ? 14 : 15)+'px;line-height:20px;color:var(--kept-ink-muted);">Last 30 days, since 24 Nov · Example data</p>';
  if (phone) return '<section>'+greet+'<div style="margin-top:14px;display:flex;">'+ranges(true).replace('display:inline-flex','display:flex;width:100%')+'</div></section>';
  return '<section style="display:flex;justify-content:space-between;align-items:flex-end;gap:20px;">'+greet+ranges(false)+'</section>';
}

const TILES = [
  ["Visits", "412", '<strong style="color:var(--kept-ink);">23 today</strong> · 13.7 a day'],
  ["New cards", "38", "164 cards in total"],
  ["Rewards", "27", "Handed over at the counter"],
  ["Returning regulars", "41", "43% of active cards, 4+ visits"],
];
function tile([label, value, hint], phone) {
  return '<div class="panel" style="padding:'+(phone ? '14px 16px' : '20px 22px')+';">' +
    '<div style="font-size:14px;font-weight:700;">'+label+'</div>' +
    '<div style="margin-top:'+(phone ? 6 : 10)+'px;font-size:'+(phone ? 40 : 52)+'px;line-height:1;font-weight:800;letter-spacing:-0.04em;font-variant-numeric:tabular-nums;">'+value+'</div>' +
    '<div style="margin-top:'+(phone ? 6 : 10)+'px;font-size:14px;line-height:19px;color:var(--kept-ink-muted);">'+hint+'</div></div>';
}
function tiles(phone) {
  return '<div style="display:grid;grid-template-columns:repeat('+(phone ? 2 : 4)+',minmax(0,1fr));gap:'+(phone ? 12 : 16)+'px;">'+TILES.map(t => tile(t, phone)).join("")+'</div>';
}

function nextStep(phone) {
  return '<section style="background:var(--kept-green-soft);border:1px solid #cfe9bf;border-radius:20px;padding:'+(phone ? '16px' : '16px 22px')+';display:flex;'+(phone ? 'flex-direction:column;gap:12px;' : 'align-items:center;gap:18px;')+'">' +
    '<div style="display:flex;gap:14px;align-items:flex-start;flex:1;">' +
    '<span aria-hidden="true" style="width:40px;height:40px;border-radius:99px;background:var(--kept-green);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#111612" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><path d="M12 15V3m-4 4 4-4 4 4"/></svg></span>' +
    '<div><div style="font-size:14px;font-weight:700;color:var(--kept-ink-muted);">Suggested next step</div><div style="margin-top:2px;font-size:'+(phone ? 16 : 18)+'px;line-height:'+(phone ? 23 : 26)+'px;font-weight:700;">19 of your 38 new cards came from the poster QR. Share or print the poster to bring in more.</div></div></div>' +
    '<span style="min-height:'+(phone ? 48 : 48)+'px;display:inline-flex;align-items:center;justify-content:center;padding:0 22px;border-radius:99px;background:var(--kept-ink);color:#fff;font-size:16px;font-weight:700;white-space:nowrap;'+(phone ? 'align-self:flex-start;' : '')+'">Open poster</span></section>';
}

const DAYS = [11,14,9,16,18,12,8,13,15,17,10,14,19,21,13,11,16,18,15,12,17,20,14,16,9,13,18,15,12,23];
function chart(phone) {
  const max = Math.max(...DAYS);
  const bars = DAYS.map((v, i) => '<div style="flex:1;display:flex;align-items:flex-end;height:100%;"><div style="width:100%;border-radius:99px;height:'+Math.round(v/max*100)+'%;background:'+(i === DAYS.length-1 ? 'var(--kept-green)' : 'var(--kept-ink)')+';'+(i === DAYS.length-1 ? 'box-shadow:inset 0 0 0 1.5px var(--kept-ink);' : '')+'"></div></div>').join("");
  return '<section class="panel" style="padding:'+(phone ? 16 : 24)+'px;display:flex;flex-direction:column;">' +
    '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;"><div><h2 class="h2">Visits a day</h2><p class="sub">412 visits in 30 days · 13.7 a day on average</p></div><span class="tag">Busiest: 23 today</span></div>' +
    '<div style="margin-top:20px;flex:1;min-height:'+(phone ? 130 : 200)+'px;display:flex;align-items:flex-end;gap:'+(phone ? 3 : 5)+'px;" aria-hidden="true">'+bars+'</div>' +
    '<div style="margin-top:8px;display:flex;justify-content:space-between;font-size:14px;color:var(--kept-ink-muted);"><span>24 Nov</span><span>9 Dec</span><span style="font-weight:700;color:var(--kept-ink);">Today</span></div>' +
    '</section>';
}

const ACTIVITY = [
  ["Priya S.", "M7Q2LD", "New card", "Poster QR", "23 Dec"],
  ["Hannah P.", "K4M8TA", "Reward", "Free flat white", "23 Dec"],
  ["Owen T.", "T4B9XR", "New card", "Table tent", "23 Dec"],
  ["Isla R.", "P5W7JN", "Reward", "Free flat white", "22 Dec"],
  ["Freya M.", "H2K6PW", "New card", "Instagram story", "22 Dec"],
];
function activity(phone) {
  const pill = (k) => '<span style="display:inline-flex;align-items:center;border-radius:99px;padding:3px 10px;font-size:13px;font-weight:700;white-space:nowrap;'+(k === "Reward" ? 'background:var(--kept-green-soft);color:#1F5A12;border:1px solid #cfe9bf;' : 'background:var(--kept-surface);color:var(--kept-ink);border:1px solid var(--kept-border-strong);')+'">'+k+'</span>';
  return '<section class="panel" style="padding:'+(phone ? 16 : 24)+'px;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;"><h2 class="h2">Recent activity</h2><span style="min-height:44px;display:inline-flex;align-items:center;font-size:15px;font-weight:700;text-decoration:underline;">All customers →</span></div>' +
    '<ul style="list-style:none;margin:4px 0 0;padding:0;">' + ACTIVITY.map(([n, c, k, d, date], i) => '<li style="padding:'+(phone ? 11 : 12)+'px 0;'+(i ? 'border-top:1px solid var(--kept-border);' : '')+'">' +
      (phone
        ? '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;"><span style="font-size:16px;font-weight:700;">'+n+'</span>'+pill(k)+'</div><div style="margin-top:3px;display:flex;justify-content:space-between;font-size:14px;color:var(--kept-ink-muted);"><span>'+d+'</span><span>'+date+'</span></div>'
        : '<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;"><span style="display:flex;align-items:center;gap:10px;min-width:0;"><span style="font-size:16px;font-weight:700;">'+n+'</span><span style="font-family:var(--kept-font-mono);font-size:13px;border:1px solid var(--kept-border-strong);border-radius:99px;padding:2px 8px;">'+c+'</span></span>'+pill(k)+'</div><div style="margin-top:3px;display:flex;justify-content:space-between;font-size:14px;color:var(--kept-ink-muted);"><span>'+d+'</span><span>'+date+'</span></div>') +
      '</li>').join("") + '</ul></section>';
}

function details(phone) {
  const chev = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  const row = (t, s) => '<div style="min-height:56px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px '+(phone ? 16 : 20)+'px;flex:1;"><div><div style="font-size:16px;font-weight:700;">'+t+'</div><div style="font-size:14px;color:var(--kept-ink-muted);margin-top:1px;">'+s+'</div></div><span style="color:var(--kept-ink-muted);display:inline-flex;">'+chev+'</span></div>';
  return '<section class="panel" style="border-radius:18px;display:flex;'+(phone ? 'flex-direction:column;' : '')+'">' + row("See where customers join", "Join sources for 38 new cards") +
    '<div style="'+(phone ? 'height:1px;margin:0 16px;' : 'width:1px;margin:12px 0;')+'background:var(--kept-border);"></div>' + row("See joining to regulars", "164 joined · 97 came back · 41 regulars · 33 rewarded") + '</section>';
}

function desktop() {
  const body = nav(false) + '<main style="padding:28px 40px 36px;display:grid;gap:16px;">' +
    header(false) + tiles(false) + nextStep(false) +
    '<div style="display:grid;grid-template-columns:minmax(0,1.55fr) minmax(0,1fr);gap:16px;align-items:stretch;">'+chart(false)+activity(false)+'</div>' +
    details(false) + '</main>';
  return doc("Dashboard desktop", css + "\nbody { width: 1440px; }", body);
}
function phone() {
  const body = nav(true) + '<main style="padding:18px 16px 24px;display:grid;gap:14px;">' +
    header(true) + tiles(true) + nextStep(true) + chart(true) + activity(true) + details(true) + '</main>';
  return doc("Dashboard phone", css + "\nbody { width: 390px; }", body);
}

save("50-dashboard-desktop", desktop(), 1440, 2000, 1);
save("51-dashboard-phone", phone(), 390, 5000, 2);
fs.writeFileSync("/workspace/kept-design/mockups/jobs-dashboard.json", JSON.stringify(jobs, null, 2));
console.log("ok");
