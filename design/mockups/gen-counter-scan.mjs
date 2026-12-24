// Camera-scanning states for the staff counter (27a-27e tablet, 37a-37e phone).
// Reuses gen-counter.mjs unchanged: its screens are rendered to a scratch folder and the
// entry panel and "waiting" card panel are lifted from that HTML.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { doc, save, jobs } from "./s2-lib.mjs";

const DIR = "/workspace/kept-design/mockups";
const TMP = "/workspace/kept-design/scan-work/tmp";
fs.mkdirSync(TMP, { recursive: true });

execFileSync("node", ["gen-counter.mjs"], { cwd: DIR, stdio: "pipe" });
const scratch = JSON.parse(fs.readFileSync(DIR + "/jobs-counter.json", "utf8")).map((j) => {
  const html = TMP + "/" + j.html.split("/").pop();
  fs.writeFileSync(html, fs.readFileSync(j.html));
  return { ...j, html, png: TMP + "/" + j.png.split("/").pop() };
});
fs.writeFileSync(TMP + "/jobs.json", JSON.stringify(scratch, null, 2));
execFileSync("node", ["render.mjs", TMP + "/jobs.json"], { cwd: DIR, stdio: "pipe" });
// Put the real counter outputs back from the generator run (same content apart from the scan label).
execFileSync("node", ["gen-counter.mjs"], { cwd: DIR, stdio: "pipe" });

const read = (n) => fs.readFileSync(DIR + "/html/" + n + ".html", "utf8");
const styleOf = (h) => h.match(/<style>([\s\S]*?)<\/style>/)[1];
const bodyOf = (h) => h.match(/<body>([\s\S]*)<\/body>/)[1];

function sections(body) {
  const out = []; let i = 0;
  while ((i = body.indexOf('<section class="panel"', i)) !== -1) {
    let depth = 0, j = i;
    const re = /<section\b|<\/section>/g; re.lastIndex = i;
    let m;
    while ((m = re.exec(body))) { depth += m[0] === "</section>" ? -1 : 1; if (depth === 0) { j = m.index + m[0].length; break; } }
    out.push({ start: i, end: j, html: body.slice(i, j) });
    i = j;
  }
  return out;
}

const I = {
  cam: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1-1.6h6.6l1 1.6h1.2A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5Z"/><circle cx="12" cy="12.5" r="3.2"/></svg>',
  stop: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" stroke="none"/></svg>',
  alert: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.2"/></svg>',
  clock: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  spin: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9" /></svg>',
};

const MSG = {
  camera: "The camera is blocked. Allow camera access in your browser settings, or type both codes.",
  failed: "That QR code isn't a loyalty card. Ask the customer to open their card.",
  many: "Too many scans didn't match a card. Try again in 5 minutes, or type both codes.",
  loading: "Getting the scanner ready…",
};

const scanCss = [
  '.scanbtn { min-height: 56px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; gap: 10px; font-size: 16px; font-weight: 800; padding: 0 22px; background: #fff; border: 1.5px solid var(--kept-border-strong); white-space: nowrap; }',
  '.stopbtn { background: var(--kept-ink); color: #fff; border-color: var(--kept-ink); }',
  '.scanmsg { display: flex; gap: 12px; align-items: flex-start; border-radius: 16px; padding: 14px 16px; }',
  '.scanmsg.err { background: #FEF3F2; color: #912018; }',
  '.scanmsg.wait { background: #F4F5F1; color: #3D433E; }',
  '.scanmsg .t { font-size: 17px; font-weight: 800; line-height: 23px; }',
  '.scanmsg .s { font-size: 15px; line-height: 21px; margin-top: 2px; }',
  '.preview { position: relative; overflow: hidden; border-radius: 20px; background: #1b1d19; }',
  '.preview .cap { position: relative; display: flex; align-items: center; justify-content: center; gap: 10px; background: #111612; color: #fff; font-size: 15px; font-weight: 600; padding: 12px 14px; min-height: 46px; text-align: center; }',
].join("\n");

function msg(kind, text, sub, icon) {
  const ic = icon || (kind === "wait" ? I.clock : I.alert);
  const col = kind === "wait" ? "#111612" : "#B42318";
  return '<div class="scanmsg '+kind+'" role="alert"><span style="color:'+col+';display:inline-flex;margin-top:1px;flex-shrink:0;">'+ic+'</span><div><div class="t">'+text+'</div>'+(sub ? '<div class="s">'+sub+'</div>' : '')+'</div></div>';
}

// Drawn stand-in for the live camera picture: a customer's phone on the counter, seen from above.
function cameraPicture(w, h, loading) {
  const cx = w / 2, cy = h / 2;
  const pw = Math.round(h * 0.40), ph = Math.round(pw * 1.95);
  const px = cx - pw / 2, py = cy - ph / 2 + 4;
  const q = Math.round(pw * 0.62), qx = cx - q / 2, qy = py + ph * 0.30;
  const cell = q / 9;
  let qr = "";
  const pat = ["111111101","100000101","101110101","101110001","101110111","100000100","111111101","000000011","110101101"];
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (pat[r][c] === "1") qr += '<rect x="'+(qx + c*cell).toFixed(1)+'" y="'+(qy + r*cell).toFixed(1)+'" width="'+(cell+0.3).toFixed(1)+'" height="'+(cell+0.3).toFixed(1)+'" fill="#2a201a"/>';
  return '<svg width="100%" height="'+h+'" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="xMidYMid slice" aria-label="Drawn placeholder for the live camera picture" role="img" style="display:block;'+(loading ? 'opacity:0.55;' : '')+'">' +
    '<defs><linearGradient id="tb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b5a4a"/><stop offset="1" stop-color="#4a3c31"/></linearGradient>' +
    '<linearGradient id="ph" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b2d31"/><stop offset="1" stop-color="#17181b"/></linearGradient></defs>' +
    '<rect width="'+w+'" height="'+h+'" fill="url(#tb)"/>' +
    '<path d="M0 '+(h*0.18).toFixed(0)+' H'+w+'" stroke="#7d6b59" stroke-width="2" opacity="0.5"/>' +
    '<ellipse cx="'+cx+'" cy="'+(py+ph+6)+'" rx="'+(pw*0.9)+'" ry="14" fill="#000" opacity="0.22"/>' +
    '<rect x="'+(px-3)+'" y="'+(py-3)+'" width="'+(pw+6)+'" height="'+(ph+6)+'" rx="'+(pw*0.17)+'" fill="url(#ph)"/>' +
    '<rect x="'+px+'" y="'+py+'" width="'+pw+'" height="'+ph+'" rx="'+(pw*0.15)+'" fill="#f6efe3"/>' +
    '<rect x="'+(cx-pw*0.16)+'" y="'+(py+8)+'" width="'+(pw*0.32)+'" height="7" rx="3.5" fill="#1b1d19"/>' +
    '<rect x="'+(px+pw*0.14)+'" y="'+(py+ph*0.13)+'" width="'+(pw*0.3)+'" height="'+(pw*0.08)+'" rx="3" fill="#3B2A20" opacity="0.85"/>' +
    '<rect x="'+(qx-8)+'" y="'+(qy-8)+'" width="'+(q+16)+'" height="'+(q+16)+'" rx="8" fill="#fff" stroke="#e3d8c6"/>' +
    qr +
    '<rect x="'+(cx-pw*0.22)+'" y="'+(qy+q+18)+'" width="'+(pw*0.44)+'" height="6" rx="3" fill="#3B2A20" opacity="0.35"/>' +
    '</svg>';
}

function frame(size) {
  const c = 'position:absolute;width:26px;height:26px;border-color:var(--kept-green);border-style:solid;';
  return '<div aria-hidden="true" style="position:absolute;left:50%;top:50%;width:'+size+'px;height:'+size+'px;transform:translate(-50%,-50%);border:1.5px solid rgba(120,214,75,0.55);border-radius:24px;">' +
    '<span style="'+c+'left:-2px;top:-2px;border-width:3px 0 0 3px;border-radius:24px 0 0 0;"></span>' +
    '<span style="'+c+'right:-2px;top:-2px;border-width:3px 3px 0 0;border-radius:0 24px 0 0;"></span>' +
    '<span style="'+c+'left:-2px;bottom:-2px;border-width:0 0 3px 3px;border-radius:0 0 0 24px;"></span>' +
    '<span style="'+c+'right:-2px;bottom:-2px;border-width:0 3px 3px 0;border-radius:0 0 24px 0;"></span>' +
    '<span style="position:absolute;left:16px;right:16px;top:50%;height:2px;border-radius:99px;background:var(--kept-green);box-shadow:0 0 16px 3px rgba(120,214,75,0.5);"></span></div>';
}

function preview(w, h, loading, frameSize) {
  const overlay = loading
    ? '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(17,22,18,0.35);"><div style="display:flex;align-items:center;gap:12px;background:#fff;color:var(--kept-ink);border-radius:999px;padding:12px 20px;font-size:17px;font-weight:800;box-shadow:0 10px 30px rgba(0,0,0,0.25);"><span style="display:inline-flex;color:var(--kept-ink);">'+I.spin+'</span>'+MSG.loading+'</div></div>'
    : frame(frameSize);
  return '<div class="preview"><div style="position:relative;">'+cameraPicture(w, h, loading)+
    '<div aria-hidden="true" style="position:absolute;inset:0;background:radial-gradient(ellipse at center,transparent 40%,rgba(0,0,0,0.45) 100%);"></div>'+overlay+'</div>' +
    '<div class="cap">'+(loading ? 'Camera open' : 'Hold the QR inside the frame.')+'</div></div>';
}

const stopBtn = (full) => '<div class="scanbtn stopbtn"'+(full ? ' style="display:flex;"' : '')+'>'+I.stop+'Stop camera</div>';
const scanBtn = (full, label = "Scan card") => '<div class="scanbtn"'+(full ? ' style="display:flex;"' : '')+'>'+I.cam+label+'</div>';

// ---------------- tablet ----------------
const tReady = read("20-counter-tablet-ready");
const tBody = bodyOf(tReady);
const tSecs = sections(tBody);
if (tSecs.length !== 2) throw new Error("tablet sections " + tSecs.length);
const tEntry = tSecs[0].html, tWait = tSecs[1].html;
const tScanBtn = tEntry.match(/<div class="cbtn" style="background:#fff;border:1\.5px solid var\(--kept-border-strong\);font-size:16px;min-height:56px;">[\s\S]*?Scan card<\/div>/)[0];

function tabletScanPanel(kind) {
  // kind: open | loading
  return '<section class="panel" style="padding:22px;display:flex;flex-direction:column;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;"><h2 style="margin:0;font-size:24px;letter-spacing:-0.02em;white-space:nowrap;"><span class="w-light">Scan the</span> <span class="w-heavy">customer’s card</span></h2>'+stopBtn(false)+'</div>' +
    preview(498, 372, kind === "loading", 200) +
    '<p style="margin:12px 0 0;font-size:14px;line-height:20px;color:var(--kept-ink-muted);">Tap Stop camera to go back to typing both codes.</p></section>';
}

function tabletMsgPanel(kind) {
  // kind: camera | failed | many ; typed entry kept, with the scan button back to "Scan card"
  let m;
  if (kind === "camera") m = msg("err", MSG.camera);
  else if (kind === "failed") m = msg("err", MSG.failed);
  else m = msg("wait", MSG.many);
  const head = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">';
  if (!tEntry.includes(head)) throw new Error("tablet head not found");
  return tEntry.replace(head, m + '<div style="height:14px;"></div>' + head);
}

function tabletRight(kind) {
  if (kind === "failed" || kind === "many") {
    const tag = '<span class="tag">Waiting · example data</span>';
    if (!tWait.includes(tag)) throw new Error("tag not found");
    return tWait.replace(tag, '<span class="tag">Not stamped · example data</span>');
  }
  if (kind === "open" || kind === "loading") {
    return tWait.replace("Waiting for the next card", "Waiting for the scan");
  }
  return tWait;
}

function tabletPage(kind) {
  const left = (kind === "open" || kind === "loading") ? tabletScanPanel(kind) : tabletMsgPanel(kind);
  let body = tBody.slice(0, tSecs[0].start) + left + tBody.slice(tSecs[0].end, tSecs[1].start) + tabletRight(kind) + tBody.slice(tSecs[1].end);
  return doc("Counter tablet scan " + kind, styleOf(tReady) + "\n" + scanCss, body);
}

// ---------------- phone ----------------
const pReady = read("30-counter-phone-ready");
const pBody = bodyOf(pReady);
const pSecs = sections(pBody);
if (pSecs.length !== 2) throw new Error("phone sections " + pSecs.length);
const pEntry = pSecs[0].html, pWait = pSecs[1].html;
const pScanRow = '<div class="cbtn" style="background:#fff;border:1.5px solid var(--kept-border-strong);font-size:16px;min-height:56px;">'+I.cam+'Scan card</div>';
if (!pEntry.includes(pScanRow)) throw new Error("phone scan row not found");

function phoneScanEntry(kind) {
  // Preview at the top of the entry panel; typed entry follows underneath, unchanged.
  const top = '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;"><h2 style="margin:0;font-size:20px;font-weight:800;letter-spacing:-0.02em;white-space:nowrap;">Scan the card</h2>'+stopBtn(false)+'</div>' +
    preview(330, 236, kind === "loading", 150) +
    '<div style="height:1px;background:var(--kept-border);margin:16px 0 14px;"></div>' +
    '<div style="font-size:15px;font-weight:700;margin-bottom:10px;color:var(--kept-ink-muted);">Or type both codes</div>';
  const inner = pEntry.replace(/^<section class="panel" style="padding:16px;">/, '<section class="panel" style="padding:16px;">' + top);
  return inner.replace(pScanRow, stopBtn(true)); // same place as Scan card, now Stop camera
}

function phoneMsgEntry(kind) {
  let m;
  if (kind === "camera") m = msg("err", MSG.camera);
  else if (kind === "failed") m = msg("err", MSG.failed);
  else m = msg("wait", MSG.many);
  return pEntry.replace(/^<section class="panel" style="padding:16px;">/, '<section class="panel" style="padding:16px;">' + m + '<div style="height:14px;"></div>');
}

function phonePage(kind) {
  const entryHtml = (kind === "open" || kind === "loading") ? phoneScanEntry(kind) : phoneMsgEntry(kind);
  const wait = (kind === "failed" || kind === "many") ? pWait.replace('<span class="tag">Waiting · example data</span>', '<span class="tag">Not stamped · example data</span>')
    : (kind === "open" || kind === "loading") ? pWait.replace("Waiting for the next card", "Waiting for the scan") : pWait;
  const body = pBody.slice(0, pSecs[0].start) + entryHtml + pBody.slice(pSecs[0].end, pSecs[1].start) + wait + pBody.slice(pSecs[1].end);
  return doc("Counter phone scan " + kind, styleOf(pReady) + "\n" + scanCss, body);
}

const kinds = [["a","open"],["b","loading"],["c","camera"],["d","failed"],["e","many"]];
const names = [];
for (const [l, k] of kinds) {
  const a = "27"+l+"-counter-tablet-scan-"+k, b = "37"+l+"-counter-phone-scan-"+k;
  save(a, tabletPage(k), 1024, 768, 1); names.push(a);
  save(b, phonePage(k), 390, 2400, 2); names.push(b);
}
fs.writeFileSync(DIR + "/jobs-counter-scan.json", JSON.stringify(jobs, null, 2));
console.log(names.join(" "));
