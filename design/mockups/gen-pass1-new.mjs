import fs from "node:fs";
import path from "node:path";
import { BRAND } from "./brand.mjs";

const HTML_DIR = "/workspace/kept-design/mockups/html";
const PNG_DIR = "/workspace/kept-design/mockups/png";
const DEEP = "#3B2A20", OAT = "#E8D3AE", CREAM = "#FBF6EC", MUTED = "#E3D3C0", OATSOFT = "#F3E8D6";

function qrSvg(size = 104, seed = 42) {
  const n = 21;
  let s = seed;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return (s >>> 24) & 1; };
  const rects = [];
  const inFinder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  const drawFinder = (ox, oy) => {
    rects.push('<rect x="' + ox + '" y="' + oy + '" width="7" height="7" fill="#111612"/>');
    rects.push('<rect x="' + (ox+1) + '" y="' + (oy+1) + '" width="5" height="5" fill="#ffffff"/>');
    rects.push('<rect x="' + (ox+2) + '" y="' + (oy+2) + '" width="3" height="3" fill="#111612"/>');
  };
  drawFinder(0, 0); drawFinder(n - 7, 0); drawFinder(0, n - 7);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (inFinder(r, c)) continue;
    if ((r === 7 && c < 8) || (c === 7 && r < 8) || (r === 7 && c >= n - 8) || (c === n - 8 && r < 8) || (r === n - 8 && c < 8) || (c === 7 && r >= n - 8)) continue;
    if (r === 6 || c === 6) { if ((r + c) % 2 === 0) rects.push('<rect x="' + c + '" y="' + r + '" width="1" height="1" fill="#111612"/>'); continue; }
    if (rand()) rects.push('<rect x="' + c + '" y="' + r + '" width="1" height="1" fill="#111612"/>');
  }
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges" aria-hidden="true">' + rects.join("") + '</svg>';
}

function wrapDoc(title, css, body) {
  return '<!doctype html>\n<html lang="en-GB">\n<head>\n<meta charset="utf-8">\n<title>' + title + '</title>\n<link rel="stylesheet" href="../tokens.css">\n<link rel="stylesheet" href="../base.css">\n<style>' + css + '</style>\n</head>\n<body>' + body + '</body>\n</html>';
}

function shopMark(size = 34) {
  return '<span style="width:' + size + 'px;height:' + size + 'px;border-radius:' + Math.round(size * 0.3) + 'px;background:' + OAT + ';color:' + DEEP + ';font-weight:800;font-size:' + Math.round(size * 0.38) + 'px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">AO</span>';
}

function walletCard({ stamps = 1, total = 8 } = {}) {
  const dots = Array.from({ length: total }, (_, i) => {
    const filled = i < stamps;
    const isLast = i === total - 1;
    const st = filled ? 'background:' + OAT + ';color:' + DEEP + ';' : isLast ? 'border:1.5px dashed ' + OAT + ';color:' + OAT + ';' : 'border:1.5px solid rgba(251,246,236,0.3);color:' + MUTED + ';';
    return '<div style="width:28px;height:28px;border-radius:999px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;' + st + '">' + (filled ? '✓' : isLast ? '★' : i + 1) + '</div>';
  }).join("");
  return '<div style="background:' + DEEP + ';color:' + CREAM + ';border-radius:20px;padding:16px;box-shadow:var(--kept-shadow-card);">' +
    '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;"><div style="display:flex;align-items:center;gap:10px;">' + shopMark(32) +
    '<div><div style="font-weight:700;font-size:15px;line-height:18px;">Alder &amp; Oat</div><div style="font-size:12px;color:' + MUTED + ';line-height:16px;">Soho, London</div></div></div>' +
    '<div style="text-align:right;"><div style="font-size:12px;color:' + MUTED + ';font-weight:600;">Stamps</div><div style="font-size:20px;font-weight:800;line-height:22px;color:' + OAT + ';">' + stamps + '/' + total + '</div></div></div>' +
    '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;justify-items:center;background:rgba(251,246,236,0.07);border-radius:14px;padding:12px;margin-bottom:12px;">' + dots + '</div>' +
    '<div style="display:flex;justify-content:space-between;gap:12px;font-size:13px;"><div><div style="color:' + MUTED + ';font-size:12px;">Reward</div><div style="font-weight:600;">Free flat white</div></div>' +
    '<div style="text-align:right;"><div style="color:' + MUTED + ';font-size:12px;">Welcome</div><div style="font-weight:600;">First stamp on us</div></div></div></div>';
}

// ===================== 10 JOIN PAGE PHONE =====================
const joinHtml = wrapDoc("Join page phone", [
  'body { width: 390px; background: var(--kept-surface); padding: 20px 18px 28px; font-size: 16px; }',
  '.sel { flex: 1; min-height: 48px; border-radius: 10px; border: 1.5px solid var(--kept-border-input); background: #fff; display: flex; align-items: center; justify-content: space-between; padding: 0 14px; font-size: 16px; color: var(--kept-ink-muted); }',
].join("\n"), [
  '<header style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px;">',
  '<div style="display:flex;align-items:center;gap:10px;">' + shopMark(34) + '<span style="font-weight:800;font-size:17px;">Alder &amp; Oat</span></div>',
  '<span class="badge badge-neutral">Example shop</span>',
  '</header>',
  walletCard({ stamps: 1 }),
  '<h1 style="margin:24px 0 6px;font-size:32px;line-height:36px;letter-spacing:-0.03em;"><span class="w-light">Get your</span> <span class="w-heavy">stamp card</span></h1>',
  '<p style="margin:0 0 14px;font-size:16px;line-height:24px;color:var(--kept-ink-muted);">Type your first name. Your stamp card goes straight into your phone.</p>',
  '<span class="badge" style="background:' + OATSOFT + ';color:' + DEEP + ';margin-bottom:16px;"><span style="width:7px;height:7px;border-radius:99px;background:' + DEEP + ';"></span>Your first stamp is on us</span>',
  '<div style="background:#fff;border:1px solid var(--kept-border);border-radius:22px;padding:20px 18px;">',
  '<label class="field-label" style="font-size:15px;">Your first name</label>',
  '<div class="input" style="color:var(--kept-ink);">Hannah</div>',
  '<div style="display:flex;justify-content:space-between;align-items:baseline;margin:16px 0 6px;"><span class="field-label" style="margin:0;font-size:15px;">Birthday <span style="font-weight:500;color:var(--kept-ink-muted);">(optional)</span></span><span style="font-size:13px;color:var(--kept-ink-muted);">A gift stamp on the day</span></div>',
  '<div style="display:flex;gap:8px;"><div class="sel"><span>Month</span><span>▾</span></div><div class="sel"><span>Day</span><span>▾</span></div></div>',
  '<div style="margin-top:18px;border-top:1px solid var(--kept-border);padding-top:16px;display:flex;gap:12px;align-items:flex-start;">',
  '<span style="width:44px;height:44px;margin:-10px 0 0 -10px;display:flex;align-items:center;justify-content:center;flex-shrink:0;"><span style="width:24px;height:24px;border-radius:6px;border:2px solid var(--kept-ink);background:#fff;display:block;"></span></span>',
  '<div style="flex:1;"><div style="font-size:16px;line-height:23px;font-weight:600;">Send me offers, news and rating requests from Alder &amp; Oat</div>',
  '<div style="font-size:14px;line-height:20px;color:var(--kept-ink-muted);margin-top:3px;">Optional. Leave it unticked and you still get your card. <span style="color:var(--kept-ink);font-weight:600;text-decoration:underline;">Privacy notice</span></div></div>',
  '</div>',
  '<span class="btn btn-primary btn-lg" style="width:100%;margin-top:18px;">Get my card</span>',
  '<p style="margin:12px 0 0;text-align:center;font-size:14px;color:var(--kept-ink-muted);">No app. No account.</p>',
  '</div>',
  '<p style="margin:16px 4px 0;font-size:14px;line-height:20px;color:var(--kept-ink-muted);">The card lives in Apple Wallet on iPhone or Google Wallet on Android. There is nothing to install, and you can delete it at any time.</p>',
].join("\n"));

// ===================== CAMPAIGN SCREENS =====================
function staffHeader(active) {
  const item = (t) => '<span style="padding:10px 16px;border-radius:99px;font-size:15px;font-weight:' + (t === active ? '700' : '600') + ';' + (t === active ? 'background:var(--kept-ink);color:#fff;' : 'color:var(--kept-ink-muted);') + '">' + t + '</span>';
  return '<header style="height:68px;padding:0 40px;background:#fff;border-bottom:1px solid var(--kept-border);display:flex;align-items:center;justify-content:space-between;">' +
    '<div style="display:flex;align-items:center;gap:12px;">' + BRAND.mark(true) + '<span style="font-weight:800;font-size:17px;">Alder &amp; Oat</span><span class="badge badge-neutral">Example shop</span></div>' +
    '<nav style="display:flex;align-items:center;gap:4px;">' + item("Counter") + item("Dashboard") + item("Customers") + item("More ▾") + '</nav>' +
    '<span style="font-size:14px;color:var(--kept-ink-muted);">Maya · Soho</span></header>';
}

function lockPreview(text) {
  return '<div style="background:var(--kept-ink);border-radius:16px;padding:14px;color:#fff;">' +
    '<div style="display:flex;justify-content:space-between;font-size:13px;color:var(--kept-muted-on-dark);margin-bottom:10px;"><span>Lock screen preview</span><span>Wallet update</span></div>' +
    '<div style="background:#fff;color:var(--kept-ink);border-radius:12px;padding:12px 14px;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span style="display:flex;align-items:center;gap:8px;">' + shopMark(22) + '<span style="font-size:14px;font-weight:700;">Alder &amp; Oat</span></span><span style="font-size:13px;color:var(--kept-ink-muted);">now</span></div>' +
    '<div style="font-size:15px;line-height:21px;">' + text + '</div></div></div>';
}

const REASON = "Customers choose whether to get offers, news and rating requests when they join, and messages stay off until a customer opts in.";

function audienceBox(zero) {
  if (zero) {
    return '<div style="background:var(--kept-surface);border:1px solid var(--kept-border);border-radius:14px;padding:14px 16px;">' +
      '<div style="font-size:15px;font-weight:800;">Will be sent to 0 customers</div>' +
      '<div style="font-size:14px;line-height:20px;color:var(--kept-ink-muted);margin-top:2px;">0 customers have opted in to messages.</div></div>';
  }
  return '<div style="background:var(--kept-surface);border:1px solid var(--kept-border);border-radius:14px;padding:14px 16px;">' +
    '<div style="font-size:15px;font-weight:800;">Will be sent to 18 customers who opted in</div>' +
    '<div style="font-size:14px;line-height:20px;color:var(--kept-ink-muted);margin-top:2px;">18 of 64 customers have opted in. The other 46 won&rsquo;t receive it.</div></div>';
}

function posterPanel(zero) {
  return '<div style="background:#fff;border:1px solid var(--kept-border);border-radius:22px;padding:22px;box-shadow:var(--kept-shadow-sm);">' +
    '<div style="font-size:18px;font-weight:800;margin-bottom:4px;">' + (zero ? "Share your join poster" : "Grow who you can reach") + '</div>' +
    '<p style="margin:0 0 16px;font-size:15px;line-height:22px;color:var(--kept-ink-muted);">' + (zero ? "Put the A4 poster by the till so customers can join. Each person decides on the join page whether to hear from you." : "Customers who join from your poster choose on the join page whether to hear from you.") + '</p>' +
    '<div style="background:' + DEEP + ';color:' + CREAM + ';border-radius:6px;padding:20px 18px;text-align:center;margin-bottom:16px;">' +
    '<div style="display:flex;justify-content:center;margin-bottom:8px;">' + shopMark(34) + '</div>' +
    '<div style="font-size:19px;font-weight:800;">Alder &amp; Oat</div>' +
    '<div style="font-size:14px;color:' + MUTED + ';margin-bottom:14px;">Collect 8 stamps for a free flat white</div>' +
    '<div class="qr-box" style="padding:10px;">' + qrSvg(104, 303) + '<div class="qr-code-text">SCAN TO JOIN</div></div></div>' +
    '<div style="display:flex;gap:10px;"><span class="btn ' + (zero ? 'btn-primary' : 'btn-secondary') + '" style="flex:1;">Print poster</span><span class="btn btn-secondary" style="flex:1;">Copy join link</span></div></div>';
}

function composeForm(zero, phone) {
  const text = "New winter blend is in. Drop by this week.";
  return '<div style="background:#fff;border:1px solid var(--kept-border);border-radius:22px;padding:' + (phone ? '18px' : '24px') + ';box-shadow:var(--kept-shadow-sm);">' +
    '<div style="font-size:20px;font-weight:800;margin-bottom:14px;">Send a promotion</div>' +
    '<label class="field-label">Message</label>' +
    '<div class="input" style="min-height:76px;' + (zero ? 'color:var(--kept-ink-muted);' : '') + '">' + (zero ? 'Write your message' : text) + '</div>' +
    '<div style="text-align:right;font-size:13px;color:var(--kept-ink-muted);margin:4px 0 12px;">' + (zero ? '0' : text.length) + '/140</div>' +
    '<div style="display:grid;grid-template-columns:' + (phone ? '1fr' : '1fr 1fr') + ';gap:12px;margin-bottom:14px;">' +
    '<div><label class="field-label">Who gets it</label><div class="input" style="display:flex;justify-content:space-between;align-items:center;"><span>Everyone who opted in</span><span>▾</span></div></div>' +
    '<div><label class="field-label">When</label><div class="input" style="display:flex;justify-content:space-between;align-items:center;"><span>Send now</span><span>▾</span></div></div></div>' +
    audienceBox(zero) +
    '<div style="margin-top:14px;">' + lockPreview(zero ? 'Your message appears here' : text) + '</div>' +
    (zero
      ? '<p style="margin:16px 0 0;font-size:15px;line-height:22px;color:var(--kept-ink-muted);">Sending opens once at least one customer has opted in.</p>'
      : '<span class="btn btn-primary btn-lg" style="width:100%;margin-top:16px;">Send to 18 customers</span>') +
    '</div>';
}

function campaignDesktop(zero) {
  return wrapDoc("Campaign desktop " + (zero ? "zero" : "normal"), [
    'body { width: 1440px; min-height: 900px; background: var(--kept-surface); }',
    '.main { max-width: 1200px; margin: 0 auto; padding: 32px 40px 40px; }',
    '.cols { display: grid; grid-template-columns: 1.25fr 0.75fr; gap: 24px; align-items: start; }',
  ].join("\n"), [
    staffHeader(""),
    '<main class="main">',
    '<div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:20px;">',
    '<div><h1 style="margin:0 0 6px;font-size:36px;line-height:40px;letter-spacing:-0.03em;"><span class="w-light">Marketing</span> <span class="w-heavy">messages</span></h1>',
    '<p style="margin:0;font-size:16px;color:var(--kept-ink-muted);max-width:720px;">' + REASON + '</p></div>',
    '<div style="background:#fff;border:1px solid var(--kept-border);border-radius:16px;padding:12px 18px;text-align:right;"><div style="font-size:13px;color:var(--kept-ink-muted);font-weight:600;">Opted in to messages · example data</div><div style="font-size:26px;font-weight:800;">' + (zero ? '0 of 0' : '18 of 64') + ' <span style="font-size:15px;font-weight:500;color:var(--kept-ink-muted);">customers</span></div></div>',
    '</div>',
    '<div class="cols"><div>' + composeForm(zero, false) + '</div><div>' + posterPanel(zero) + '</div></div>',
    '</main>',
  ].join("\n"));
}

function campaignPhone(zero) {
  return wrapDoc("Campaign phone " + (zero ? "zero" : "normal"), [
    'body { width: 390px; background: var(--kept-surface); font-size: 16px; }',
    '.top { height: 60px; padding: 0 18px; background: #fff; border-bottom: 1px solid var(--kept-border); display: flex; align-items: center; justify-content: space-between; }',
  ].join("\n"), [
    '<header class="top"><div style="display:flex;align-items:center;gap:10px;">' + BRAND.mark(true) + '<span style="font-weight:800;font-size:16px;">Alder &amp; Oat</span></div><span style="min-height:44px;display:inline-flex;align-items:center;padding:0 14px;border-radius:99px;background:var(--kept-surface);border:1px solid var(--kept-border);font-weight:700;font-size:15px;">Menu</span></header>',
    '<main style="padding:20px 16px 28px;">',
    '<h1 style="margin:0 0 6px;font-size:30px;line-height:34px;letter-spacing:-0.03em;"><span class="w-light">Marketing</span> <span class="w-heavy">messages</span></h1>',
    '<p style="margin:0 0 14px;font-size:16px;line-height:23px;color:var(--kept-ink-muted);">' + REASON + '</p>',
    '<div style="background:#fff;border:1px solid var(--kept-border);border-radius:16px;padding:12px 16px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;"><span style="font-size:14px;color:var(--kept-ink-muted);font-weight:600;">Opted in · example data</span><span style="font-size:20px;font-weight:800;">' + (zero ? '0 of 0' : '18 of 64') + '</span></div>',
    zero ? '<div style="margin-bottom:14px;">' + posterPanel(true) + '</div>' : '',
    composeForm(zero, true),
    zero ? '' : '<div style="margin-top:14px;">' + posterPanel(false) + '</div>',
    '</main>',
  ].join("\n"));
}

const files = [
  { name: "10-join-phone", html: joinHtml, width: 390, height: 1058, scale: 2 },
  { name: "11-campaign-desktop-zero", html: campaignDesktop(true), width: 1440, height: 940, scale: 1 },
  { name: "12-campaign-desktop-normal", html: campaignDesktop(false), width: 1440, height: 940, scale: 1 },
  { name: "13-campaign-phone-zero", html: campaignPhone(true), width: 390, height: 1540, scale: 2 },
  { name: "14-campaign-phone-normal", html: campaignPhone(false), width: 390, height: 1590, scale: 2 },
];
const jobs = [];
for (const f of files) {
  const htmlPath = path.join(HTML_DIR, f.name + ".html");
  const pngPath = path.join(PNG_DIR, f.name + ".png");
  fs.writeFileSync(htmlPath, f.html);
  jobs.push({ html: htmlPath, png: pngPath, width: f.width, height: f.height, scale: f.scale });
}
fs.writeFileSync("/workspace/kept-design/mockups/jobs-pass1-new.json", JSON.stringify(jobs, null, 2));
console.log("Generated", files.length, "new pass 1 mockups");
