import { BRAND } from "./brand.mjs";
import { doc, card, phone, save, jobs, SHOPS, qrSvg } from "./s2-lib.mjs";
import fs from "node:fs";

const tick = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#111612" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7"/></svg>';
const arrow = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';

function walletScreen(shopKey, opts) {
  return '<div style="position:absolute;inset:0;background:linear-gradient(#dfe3ea,#eef0f4);">' +
    '<div style="display:flex;justify-content:space-between;padding:16px 26px 0;font-size:14px;font-weight:700;color:#111;">9:41<span style="display:inline-flex;gap:5px;align-items:center;"><svg width="17" height="11" viewBox="0 0 17 11" aria-hidden="true"><rect x="0" y="7" width="3" height="4" rx="1" fill="#111"/><rect x="4.5" y="5" width="3" height="6" rx="1" fill="#111"/><rect x="9" y="2.5" width="3" height="8.5" rx="1" fill="#111"/><rect x="13.5" y="0" width="3" height="11" rx="1" fill="#111"/></svg><svg width="24" height="11" viewBox="0 0 24 11" aria-hidden="true"><rect x="0.5" y="0.5" width="20" height="10" rx="3" fill="none" stroke="#111" stroke-opacity="0.4"/><rect x="2" y="2" width="15" height="7" rx="1.5" fill="#111"/><rect x="21.5" y="3.5" width="1.5" height="4" rx="0.75" fill="#111" fill-opacity="0.4"/></svg></span></div>' +
    '<div style="display:flex;justify-content:space-between;align-items:center;padding:34px 22px 14px;"><span style="font-size:30px;font-weight:800;letter-spacing:-0.02em;">Wallet</span><span style="width:30px;height:30px;border-radius:99px;background:#d3d7de;display:inline-flex;align-items:center;justify-content:center;font-size:20px;">+</span></div>' +
    '<div style="padding:0 16px;display:grid;gap:0;">' +
    '<div style="height:44px;border-radius:14px 14px 0 0;background:'+SHOPS.kestrel.bg+';color:'+SHOPS.kestrel.fg+';display:flex;align-items:center;justify-content:space-between;padding:0 14px;font-size:14px;font-weight:700;"><span>Kestrel Barbers</span><span style="color:'+SHOPS.kestrel.ac+';">6/8</span></div>' +
    '<div style="height:44px;border-radius:14px 14px 0 0;background:'+SHOPS.tidepool.bg+';color:'+SHOPS.tidepool.fg+';display:flex;align-items:center;justify-content:space-between;padding:0 14px;font-size:14px;font-weight:700;margin-top:-30px;"><span>Tidepool Coffee</span><span style="color:'+SHOPS.tidepool.ac+';">3/10</span></div>' +
    '<div style="margin-top:-30px;display:flex;justify-content:center;">'+card(shopKey, opts)+'</div>' +
    '</div></div>';
}

function header(phoneMode) {
  if (phoneMode) return '<header style="height:64px;padding:0 18px;display:flex;align-items:center;justify-content:space-between;">'+BRAND.wordmark()+'<span class="btn btn-dark" style="min-height:44px;">Start free</span></header>';
  const l = (t) => '<span style="font-size:15px;font-weight:600;color:var(--kept-ink-muted);">'+t+'</span>';
  return '<header style="height:80px;padding:0 64px;display:flex;align-items:center;justify-content:space-between;">'+BRAND.wordmark()+'<nav style="display:flex;gap:34px;">'+l("How it works")+l("Card types")+l("Pricing")+'</nav><div style="display:flex;gap:18px;align-items:center;"><span style="font-size:15px;font-weight:700;">Sign in</span><span class="btn btn-dark">Start free</span></div></header>';
}

const points = ["No card needed to start", "Works in Apple Wallet and Google Wallet", "Printable A4 poster"];
function ticks(phoneMode) {
  return '<div style="display:flex;flex-wrap:wrap;gap:'+(phoneMode ? '8px 16px' : '10px 24px')+';margin-top:26px;">'+points.map(p => '<span style="display:inline-flex;align-items:center;gap:8px;font-size:'+(phoneMode ? 15 : 16)+'px;font-weight:600;"><span style="width:24px;height:24px;border-radius:99px;background:var(--kept-green);display:inline-flex;align-items:center;justify-content:center;">'+tick+'</span>'+p+'</span>').join("")+'</div>';
}

const TYPES = [
  ["stamps", "Stamps", "Collect stamps on each visit. A full card earns the reward.", "alder", { type: "stamps", stamps: 5, total: 8, reward: "Free flat white" }],
  ["spin", "Spin to win", "A full stamp card spins a prize wheel on the customer's card.", "kestrel", { type: "spin", stamps: 6, total: 8, reward: "Top prize: free cut and finish", label: "Stamps" }],
  ["points", "Points", "Customers earn points on each visit and spend them on a reward.", "heather", { type: "points", stamps: 40, total: 60, reward: "Free scented candle", label: "Points" }],
  ["levels", "Levels", "Regulars move up through levels as their visits add up.", "tidepool", { type: "levels", reward: "Top perk: free pastry", label: "Levels" }],
  ["membership", "Membership", "A set number of visits each month, paid at the counter.", "marlow", { type: "membership", reward: "Pilates club", label: "Visits left", value: "2 of 2", sub: "This month" }],
  ["pack", "Visit pack", "A bundle of visits, used one at a time.", "linden", { type: "pack", reward: "10 manicure pack", label: "Visits left", value: "7", sub: "Valid for 180 days" }],
  ["coupon", "Coupon", "A one-use offer for new customers.", "bramble", { type: "coupon", reward: "20% off your first order", label: "Coupon", value: "Ready to use", sub: "Once only" }],
];

function typeTile([k, title, desc, shop, o], phoneMode) {
  return '<div style="background:#fff;border:1px solid var(--kept-border);border-radius:24px;padding:'+(phoneMode ? 14 : 22)+'px;display:flex;flex-direction:column;gap:'+(phoneMode ? 12 : 16)+'px;'+(phoneMode ? 'width:272px;flex-shrink:0;scroll-snap-align:start;' : 'min-width:0;')+'">' +
    '<div style="display:flex;justify-content:center;padding:'+(phoneMode ? 6 : 10)+'px 0;background:var(--kept-surface);border-radius:18px;overflow:hidden;">'+card(shop, { ...o, w: phoneMode ? 234 : 290, scale: phoneMode ? 0.78 : 0.86, seed: 50 + title.length })+'</div>' +
    '<div><div style="font-size:21px;font-weight:800;letter-spacing:-0.01em;">'+title+'</div><p style="margin:4px 0 0;font-size:15px;line-height:22px;color:var(--kept-ink-muted);">'+desc+'</p></div></div>';
}

const STEPS = [
  ["Put up your poster", "Customers scan the A4 poster at your till to join."],
  ["They join", "They type their first name. No app and no account to make."],
  ["Save the card", "The card goes into Apple Wallet on iPhone or Google Wallet on Android."],
  ["Stamp each visit", "At the counter, key in the member code and 6-digit code, or scan the QR. A full card earns the reward."],
];
function step(i, [t, d], phoneMode) {
  return '<div style="background:#fff;border-radius:22px;padding:'+(phoneMode ? 18 : 24)+'px;display:'+(phoneMode ? 'flex;gap:16px;' : 'block;')+'">' +
    '<div style="width:44px;height:44px;border-radius:99px;background:var(--kept-green);display:flex;align-items:center;justify-content:center;font-size:19px;font-weight:800;flex-shrink:0;'+(phoneMode ? '' : 'margin-bottom:18px;')+'">'+(i+1)+'</div>' +
    '<div><div style="font-size:'+(phoneMode ? 19 : 21)+'px;font-weight:800;">'+t+'</div><p style="margin:6px 0 0;font-size:15px;line-height:22px;color:var(--kept-ink-muted);">'+d+'</p></div></div>';
}

function priceCard(kind, phoneMode) {
  if (kind === "free") return '<div style="background:var(--kept-green);border-radius:26px;padding:'+(phoneMode ? 22 : 30)+'px;"><div style="font-size:16px;font-weight:800;">Free</div><div style="margin:8px 0 6px;"><span style="font-size:'+(phoneMode ? 48 : 60)+'px;font-weight:800;letter-spacing:-0.03em;">£0</span> <span style="font-size:16px;font-weight:600;">for your first 100 visits</span></div><div style="font-size:16px;">No card needed. No time limit.</div><ul style="list-style:none;padding:0;margin:18px 0 22px;display:grid;grid-template-columns:'+(phoneMode ? '1fr' : '1fr 1fr')+';gap:10px;font-size:15px;font-weight:600;">'+["100 counter visits","All 7 card types","Unlimited customers","Apple &amp; Google Wallet","Printable A4 poster","Messages, offers &amp; reviews"].map(x => '<li style="display:flex;gap:8px;align-items:center;"><span style="width:22px;height:22px;border-radius:99px;background:#111612;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:12px;">✓</span>'+x+'</li>').join("")+'</ul><span class="btn btn-dark btn-lg" style="width:100%;">Start free '+arrow+'</span></div>';
  return '<div style="background:#111612;color:#fff;border-radius:26px;padding:'+(phoneMode ? 22 : 30)+'px;"><div style="font-size:16px;font-weight:800;">Unlimited</div><div style="margin:8px 0 6px;"><span style="font-size:'+(phoneMode ? 48 : 60)+'px;font-weight:800;letter-spacing:-0.03em;">£19</span> <span style="font-size:16px;color:#b2b8b3;">+ VAT a month</span></div><div style="font-size:16px;color:#b2b8b3;">Or £190 + VAT a year.</div><ul style="list-style:none;padding:0;margin:18px 0 22px;display:grid;gap:10px;font-size:15px;font-weight:600;">'+["Everything in Free, with no visit limit","Your counter never pauses","Keep every customer card you collect","Cancel any time from Plan &amp; billing"].map(x => '<li style="display:flex;gap:8px;align-items:center;"><span style="width:22px;height:22px;border-radius:99px;background:var(--kept-green);color:#111612;display:inline-flex;align-items:center;justify-content:center;font-size:12px;">✓</span>'+x+'</li>').join("")+'</ul><span class="btn btn-primary btn-lg" style="width:100%;">Start free, upgrade later '+arrow+'</span></div>';
}

function poster(w) {
  return '<div style="width:'+w+'px;background:'+SHOPS.bramble.bg+';color:'+SHOPS.bramble.fg+';border-radius:6px;padding:22px 18px;text-align:center;box-shadow:0 24px 48px -24px rgba(17,22,18,0.45);">' +
    '<div style="width:40px;height:40px;border-radius:11px;background:'+SHOPS.bramble.ac+';color:'+SHOPS.bramble.bg+';font-weight:800;display:inline-flex;align-items:center;justify-content:center;margin-bottom:8px;">BB</div>' +
    '<div style="font-size:22px;font-weight:800;">Bramble Bakery</div><div style="font-size:14px;color:'+SHOPS.bramble.mut+';margin-bottom:14px;">Collect 8 stamps for a free sourdough loaf</div>' +
    '<div class="qr-box" style="padding:10px;">'+qrSvg(110, 77)+'<div class="qr-code-text">SCAN TO JOIN</div></div><div style="font-size:13px;color:'+SHOPS.bramble.mut+';margin-top:12px;">A4 poster</div></div>';
}

function footer(phoneMode) {
  const links = ["How it works", "Card types", "Pricing", "Sign in", "Support", "Terms", "Privacy", "Refunds"];
  const link = t => '<span style="min-height:44px;display:inline-flex;align-items:center;font-size:14px;font-weight:600;color:var(--kept-ink-muted);">'+t+'</span>';
  const company = '<p style="margin:'+(phoneMode ? '10px' : '8px')+' 0 0;font-size:13px;line-height:19px;color:var(--kept-ink-muted);">[Company name] · Company number [number] · Registered address: [address]</p>';
  if (phoneMode) return '<footer style="padding:24px 18px 28px;border-top:1px solid var(--kept-border);">'+BRAND.wordmark(true)+
    '<nav style="margin-top:8px;display:flex;flex-wrap:wrap;column-gap:20px;">'+links.map(link).join("")+'</nav>'+
    '<p style="margin:8px 0 0;font-size:14px;color:var(--kept-ink-muted);">Loyalty cards for UK shops</p>'+company+'</footer>';
  return '<footer style="padding:24px 64px 28px;border-top:1px solid var(--kept-border);">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:24px;flex-wrap:wrap;">'+BRAND.wordmark(true)+
    '<nav style="display:flex;align-items:center;gap:24px;">'+links.map(link).join("")+'</nav></div>' +
    '<div style="margin-top:4px;display:flex;justify-content:space-between;gap:24px;font-size:13px;color:var(--kept-ink-muted);"><span>Loyalty cards for UK shops</span></div>' + company + '</footer>';
}

function homeDesktop() {
  const hero = '<section style="padding:40px 64px 72px;display:grid;grid-template-columns:0.92fr 1.08fr;gap:30px;align-items:center;">' +
    '<div><div style="font-size:14px;font-weight:700;letter-spacing:0.01em;color:var(--kept-ink-muted);margin-bottom:18px;">Loyalty cards for UK shops</div>' +
    '<h1 style="margin:0;font-size:92px;line-height:92px;letter-spacing:-0.045em;"><span class="w-light">Your regulars,</span><br><span class="w-heavy">right in their</span><br><span class="w-heavy">phone’s wallet.</span></h1>' +
    '<p style="margin:26px 0 30px;font-size:20px;line-height:30px;color:var(--kept-ink-muted);max-width:560px;">Give customers a stamp card that lives in Apple Wallet or Google Wallet. They join from your poster, and your staff stamp it at the counter.</p>' +
    '<div style="display:flex;gap:12px;"><span class="btn btn-primary btn-lg">Start free '+arrow+'</span><span class="btn btn-secondary btn-lg">See how it works</span></div>' + ticks(false) + '</div>' +
    '<div style="position:relative;height:720px;display:flex;justify-content:center;align-items:center;">' +
      '<div style="position:absolute;width:600px;height:600px;border-radius:50%;background:var(--kept-green-soft);"></div>' +
      '<div style="position:absolute;left:-6px;bottom:-44px;z-index:3;transform:rotate(-7deg);">'+poster(156)+'</div>' +
      '<div style="position:relative;z-index:2;margin-left:-110px;">'+phone(walletScreen("alder", { stamps: 5, total: 8, w: 296 }), { w: 340, h: 690, rot: 2 })+'</div>' +
      '<div style="position:absolute;right:-4px;top:30px;z-index:3;transform:rotate(6deg);">'+card("tidepool", { type: "points", stamps: 40, total: 60, reward: "Free cold brew", label: "Points", w: 220, scale: 0.76, member: "Owen T.", code: "T7P2QD", seed: 12 })+'</div>' +
      '<div style="position:absolute;right:-10px;bottom:10px;z-index:3;transform:rotate(-4deg);">'+card("marlow", { type: "membership", reward: "Pilates club", label: "Visits left", value: "2 of 2", sub: "This month", w: 220, scale: 0.76, member: "Priya S.", code: "M3K9RB", seed: 31 })+'</div>' +
    '</div></section>';
  const types = '<section style="background:var(--kept-surface);padding:88px 64px;"><div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:40px;"><h2 style="margin:0;font-size:60px;line-height:64px;letter-spacing:-0.035em;"><span class="w-light">Seven card types,</span><br><span class="w-heavy">one for how your shop works.</span></h2><p style="margin:0;font-size:18px;line-height:27px;color:var(--kept-ink-muted);max-width:380px;">Pick one when you set up. Each shop chooses its own colours, shown here on example shops.</p></div>' +
    '<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:20px;">'+TYPES.slice(0,4).map(t => typeTile(t, false)).join("")+'</div>' +
    '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px;margin-top:20px;max-width:990px;margin-left:auto;margin-right:auto;">'+TYPES.slice(4).map(t => typeTile(t, false)).join("")+'</div></section>';
  const how = '<section style="padding:88px 64px;"><h2 style="margin:0 0 40px;font-size:60px;line-height:64px;letter-spacing:-0.035em;"><span class="w-heavy">From poster to regular</span> <span class="w-light">in four steps.</span></h2><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:20px;background:var(--kept-surface);border-radius:28px;padding:20px;">'+STEPS.map((s, i) => step(i, s, false)).join("")+'</div></section>';
  const pricing = '<section style="background:var(--kept-surface);padding:88px 64px;"><div style="text-align:center;margin-bottom:40px;"><h2 style="margin:0;font-size:64px;line-height:68px;letter-spacing:-0.035em;"><span class="w-heavy">100 visits free.</span><br><span class="w-light">Then £19 + VAT a month.</span></h2></div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;max-width:980px;margin:0 auto;">'+priceCard("free", false)+priceCard("paid", false)+'</div><p style="text-align:center;margin:22px 0 0;font-size:15px;color:var(--kept-ink-muted);">Prices are for Unlimited. At 20% VAT, that’s £22.80 a month or £228 a year.</p></section>';
  const cta = '<section style="padding:72px 64px;"><div style="background:var(--kept-green);border-radius:32px;padding:56px 64px;display:flex;justify-content:space-between;align-items:center;gap:30px;"><h2 style="margin:0;font-size:52px;line-height:56px;letter-spacing:-0.035em;"><span class="w-light">Set up your</span> <span class="w-heavy">stamp card.</span></h2><span class="btn btn-dark btn-lg">Start free '+arrow+'</span></div></section>';
  return doc("Home desktop", 'body { width: 1440px; background: #fff; }', header(false) + hero + types + how + pricing + cta + footer(false));
}

function homePhone() {
  const hero = '<section style="padding:20px 18px 40px;"><div style="font-size:13px;font-weight:700;letter-spacing:0.01em;color:var(--kept-ink-muted);margin-bottom:12px;">Loyalty cards for UK shops</div>' +
    '<h1 style="margin:0;font-size:50px;line-height:52px;letter-spacing:-0.04em;"><span class="w-light">Your regulars,</span><br><span class="w-heavy">right in their phone’s wallet.</span></h1>' +
    '<p style="margin:18px 0 22px;font-size:17px;line-height:25px;color:var(--kept-ink-muted);">Give customers a stamp card that lives in Apple Wallet or Google Wallet. They join from your poster, and your staff stamp it at the counter.</p>' +
    '<div style="display:grid;gap:10px;"><span class="btn btn-primary btn-lg">Start free '+arrow+'</span><span class="btn btn-secondary btn-lg">See how it works</span></div>' + ticks(true) +
    '<div style="position:relative;margin-top:36px;height:700px;display:flex;justify-content:center;"><div style="position:absolute;top:30px;width:354px;height:580px;border-radius:40px;background:var(--kept-green-soft);"></div><div style="position:relative;z-index:2;margin-left:-30px;">'+phone(walletScreen("alder", { stamps: 5, total: 8, w: 250 }), { w: 286, h: 600, rot: 0 })+'</div>' +
    '<div style="position:absolute;right:-60px;bottom:-40px;z-index:3;transform:rotate(-6deg);">'+card("tidepool", { type: "points", stamps: 40, total: 60, reward: "Free cold brew", label: "Points", w: 170, scale: 0.6, member: "Owen T.", code: "T7P2QD", seed: 12 })+'</div></div></section>';
  const types = '<section style="background:var(--kept-surface);padding:44px 18px 0;"><h2 style="margin:0 0 12px;font-size:38px;line-height:42px;letter-spacing:-0.035em;"><span class="w-light">Seven card types,</span> <span class="w-heavy">one for how your shop works.</span></h2><p style="margin:0 0 24px;font-size:16px;line-height:24px;color:var(--kept-ink-muted);">Pick one when you set up. Each shop chooses its own colours, shown here on example shops.</p><p style="margin:0 0 14px;font-size:15px;font-weight:700;display:flex;align-items:center;gap:8px;">Swipe to see all 7 <span aria-hidden="true">→</span></p></section>' +
    '<div style="background:var(--kept-surface);padding:0 0 24px;display:flex;gap:14px;overflow-x:auto;scroll-snap-type:x mandatory;padding-left:18px;padding-right:18px;">'+TYPES.map(t => typeTile(t, true)).join("")+'</div>';
  const how = '<section style="padding:56px 18px;"><h2 style="margin:0 0 24px;font-size:38px;line-height:42px;letter-spacing:-0.035em;"><span class="w-heavy">From poster to regular</span> <span class="w-light">in four steps.</span></h2><div style="display:grid;gap:12px;background:var(--kept-surface);border-radius:24px;padding:12px;">'+STEPS.map((s, i) => step(i, s, true)).join("")+'</div></section>';
  const pricing = '<section style="background:var(--kept-surface);padding:56px 18px;"><h2 style="margin:0 0 24px;font-size:38px;line-height:42px;letter-spacing:-0.035em;"><span class="w-heavy">100 visits free.</span><br><span class="w-light">Then £19 + VAT<br>a month.</span></h2><div style="display:grid;gap:16px;">'+priceCard("free", true)+priceCard("paid", true)+'</div><p style="margin:18px 0 0;font-size:15px;color:var(--kept-ink-muted);">At 20% VAT, that’s £22.80 a month or £228 a year.</p></section>';
  const cta = '<section style="padding:48px 18px;"><div style="background:var(--kept-green);border-radius:26px;padding:32px 24px;"><h2 style="margin:0 0 20px;font-size:36px;line-height:40px;letter-spacing:-0.035em;"><span class="w-light">Set up your</span> <span class="w-heavy">stamp card.</span></h2><span class="btn btn-dark btn-lg" style="width:100%;">Start free '+arrow+'</span></div></section>';
  return doc("Home phone", 'body { width: 390px; background: #fff; }', header(true) + hero + types + how + pricing + cta + footer(true));
}

save("40-home-desktop", homeDesktop(), 1440, 4005, 1);
save("41-home-phone", homePhone(), 390, 9000, 2);
fs.writeFileSync("/workspace/kept-design/mockups/jobs-home.json", JSON.stringify(jobs, null, 2));
console.log("ok");
