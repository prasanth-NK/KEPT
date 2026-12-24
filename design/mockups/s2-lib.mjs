import fs from "node:fs";
import { BRAND } from "./brand.mjs";

const HTML = "/workspace/kept-design/mockups/html";
const PNG = "/workspace/kept-design/mockups/png";

export function qrSvg(size = 104, seed = 42) {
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

export function doc(title, css, body) {
  return '<!doctype html>\n<html lang="en-GB"><head><meta charset="utf-8"><title>'+title+'</title>\n<link rel="stylesheet" href="../tokens.css">\n<link rel="stylesheet" href="../base.css">\n<style>'+css+'</style></head><body>'+body+'</body></html>';
}

// Invented example shops. None are demo shops from the product or shops used by Fourth Visit.
export const SHOPS = {
  alder:    { name: "Alder &amp; Oat", short: "AO", town: "Soho, London", bg: "#3B2A20", fg: "#FBF6EC", ac: "#E8D3AE", mut: "#E3D3C0" },
  bramble:  { name: "Bramble Bakery", short: "BB", town: "Stokes Croft, Bristol", bg: "#1F3A2E", fg: "#F4F1E4", ac: "#E9C46A", mut: "#CFD8CC" },
  tidepool: { name: "Tidepool Coffee", short: "TC", town: "North Laine, Brighton", bg: "#14304A", fg: "#EEF4F8", ac: "#8FD3E8", mut: "#C3D3DF" },
  kestrel:  { name: "Kestrel Barbers", short: "KB", town: "Northern Quarter, Manchester", bg: "#1E1F24", fg: "#F2F2F0", ac: "#D8A25E", mut: "#C9C9C4" },
  marlow:   { name: "Marlow Pilates", short: "MP", town: "Clifton, Bristol", bg: "#4A2336", fg: "#FBF1F4", ac: "#F2B8C6", mut: "#E2CBD3" },
  heather:  { name: "Heather &amp; Pine", short: "HP", town: "Stockbridge, Edinburgh", bg: "#2E2440", fg: "#F5F1FA", ac: "#CDB8F0", mut: "#D2C9DE" },
  rowan:    { name: "Rowan Books", short: "RB", town: "The Lanes, Brighton", bg: "#5A2A1E", fg: "#FBF3EA", ac: "#F0C9A0", mut: "#E6D0C2" },
  linden:   { name: "Linden Nail Studio", short: "LN", town: "Jesmond, Newcastle", bg: "#23303A", fg: "#F1F5F7", ac: "#BFE3D0", mut: "#C9D4DA" },
};

// A wallet-style card in a shop's colours.
export function card(shopKey, o = {}) {
  const s = SHOPS[shopKey];
  const { type = "stamps", stamps = 3, total = 8, reward = "Free flat white", member = "Hannah P.", code = "K4M8TA", w = 340, scale = 1, label = "Stamps", value, sub, seed = 107 } = o;
  const z = (n) => Math.round(n * scale);
  let progress = "";
  if (type === "stamps" || type === "spin") {
    const cols = total > 8 ? 5 : 4;
    progress = '<div style="display:grid;grid-template-columns:repeat('+cols+',1fr);gap:'+z(8)+'px;justify-items:center;background:rgba(255,255,255,0.05);border-radius:'+z(14)+'px;padding:'+z(12)+'px;margin-bottom:'+z(14)+'px;">' +
      Array.from({ length: total }, (_, i) => {
        const f = i < stamps, last = i === total - 1 && type === "stamps";
        const st = f ? 'background:'+s.ac+';color:'+s.bg+';' : last ? 'border:1.5px dashed '+s.ac+';color:'+s.ac+';' : 'border:1.5px solid rgba(255,255,255,0.25);color:'+s.mut+';';
        return '<div style="width:'+z(28)+'px;height:'+z(28)+'px;border-radius:99px;display:flex;align-items:center;justify-content:center;font-size:'+z(11)+'px;font-weight:700;'+st+'">'+(f ? '✓' : last ? '★' : i+1)+'</div>';
      }).join("") + '</div>';
  } else if (type === "points") {
    const pct = Math.round((stamps / total) * 100);
    progress = '<div style="margin-bottom:'+z(14)+'px;"><div style="display:flex;align-items:baseline;gap:6px;margin-bottom:'+z(8)+'px;"><span style="font-size:'+z(30)+'px;font-weight:800;color:'+s.ac+';">'+stamps+'</span><span style="font-size:'+z(14)+'px;color:'+s.mut+';">of '+total+' points</span></div><div style="height:'+z(10)+'px;border-radius:99px;background:rgba(255,255,255,0.12);overflow:hidden;"><div style="width:'+pct+'%;height:100%;background:'+s.ac+';"></div></div></div>';
  } else if (type === "levels") {
    progress = '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:'+z(6)+'px;margin-bottom:'+z(14)+'px;">' + ["Regular","Silver","Gold"].map((l, i) => '<div style="text-align:center;padding:'+z(8)+'px 0;border-radius:'+z(10)+'px;font-size:'+z(12)+'px;font-weight:700;'+(i <= 1 ? 'background:'+s.ac+';color:'+s.bg+';' : 'border:1.5px solid rgba(255,255,255,0.25);color:'+s.mut+';')+'">'+l+'</div>').join("") + '</div>';
  } else {
    progress = '<div style="margin-bottom:'+z(14)+'px;padding:'+z(12)+'px;border-radius:'+z(12)+'px;background:rgba(255,255,255,0.06);"><div style="font-size:'+z(12)+'px;color:'+s.mut+';">'+label+'</div><div style="font-size:'+z(26)+'px;font-weight:800;color:'+s.ac+';">'+(value || "")+'</div>'+(sub ? '<div style="font-size:'+z(12)+'px;color:'+s.mut+';">'+sub+'</div>' : '')+'</div>';
  }
  const headRight = (type === "stamps" || type === "spin") ? '<div style="font-size:'+z(12)+'px;color:'+s.mut+';font-weight:600;">'+(type === "spin" ? "Stamps" : "Stamps")+'</div><div style="font-size:'+z(20)+'px;font-weight:800;color:'+s.ac+';">'+stamps+'/'+total+'</div>' : '<div style="font-size:'+z(12)+'px;color:'+s.mut+';font-weight:600;">'+label+'</div>';
  return '<div style="width:'+w+'px;background:'+s.bg+';color:'+s.fg+';border-radius:'+z(20)+'px;padding:'+z(16)+'px;box-shadow:0 24px 48px -24px rgba(17,22,18,0.45);border:1px solid rgba(255,255,255,0.08);">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:'+z(14)+'px;"><div style="display:flex;align-items:center;gap:'+z(10)+'px;"><div style="width:'+z(32)+'px;height:'+z(32)+'px;border-radius:'+z(9)+'px;background:'+s.ac+';color:'+s.bg+';font-weight:800;font-size:'+z(12)+'px;display:flex;align-items:center;justify-content:center;">'+s.short+'</div><div><div style="font-weight:700;font-size:'+z(15)+'px;line-height:'+z(18)+'px;">'+s.name+'</div><div style="font-size:'+z(12)+'px;color:'+s.mut+';">'+s.town+'</div></div></div><div style="text-align:right;">'+headRight+'</div></div>' +
    progress +
    '<div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:'+z(14)+'px;font-size:'+z(13)+'px;"><div><div style="color:'+s.mut+';font-size:'+z(12)+'px;">'+(type === "coupon" ? "Offer" : "Reward")+'</div><div style="font-weight:600;">'+reward+'</div></div><div style="text-align:right;"><div style="color:'+s.mut+';font-size:'+z(12)+'px;">Member</div><div style="font-weight:600;">'+member+'</div></div></div>' +
    '<div style="display:flex;justify-content:center;"><div class="qr-box" style="padding:'+z(8)+'px '+z(10)+'px;">'+qrSvg(z(84), seed)+'<div class="qr-code-text">'+code+'</div></div></div></div>';
}

// Phone frame holding a wallet screen.
export function phone(inner, { w = 330, h = 680, rot = 0 } = {}) {
  return '<div style="width:'+w+'px;height:'+h+'px;border-radius:'+Math.round(w*0.15)+'px;background:#15181a;padding:'+Math.round(w*0.035)+'px;box-shadow:0 40px 80px -30px rgba(17,22,18,0.55), inset 0 0 0 2px #3a3f42;transform:rotate('+rot+'deg);position:relative;">' +
    '<div style="position:relative;width:100%;height:100%;border-radius:'+Math.round(w*0.12)+'px;overflow:hidden;background:#f2f2f7;">' +
    '<div style="position:absolute;top:10px;left:50%;transform:translateX(-50%);width:'+Math.round(w*0.3)+'px;height:'+Math.round(w*0.085)+'px;border-radius:99px;background:#15181a;z-index:3;"></div>' +
    inner + '</div></div>';
}

export const jobs = [];
export function save(name, html, width, height, scale) {
  const p = HTML + "/" + name + ".html";
  fs.writeFileSync(p, html);
  jobs.push({ html: p, png: PNG + "/" + name + ".png", width, height, scale });
}
