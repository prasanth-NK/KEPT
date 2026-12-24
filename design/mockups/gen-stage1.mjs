import fs from "node:fs";
import path from "node:path";
import { BRAND } from "./brand.mjs";

const HTML_DIR = "/workspace/kept-design/mockups/html";
const PNG_DIR = "/workspace/kept-design/mockups/png";

function qrSvg(size = 104, seed = 42) {
  const n = 21;
  let s = seed;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return (s >>> 24) & 1; };
  const rects = [];
  const inFinder = (r, c) =>
    (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  const drawFinder = (ox, oy) => {
    rects.push(`<rect x="${ox}" y="${oy}" width="7" height="7" fill="#111612"/>`);
    rects.push(`<rect x="${ox+1}" y="${oy+1}" width="5" height="5" fill="#ffffff"/>`);
    rects.push(`<rect x="${ox+2}" y="${oy+2}" width="3" height="3" fill="#111612"/>`);
  };
  drawFinder(0, 0);
  drawFinder(n - 7, 0);
  drawFinder(0, n - 7);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (inFinder(r, c)) continue;
      if ((r === 7 && c < 8) || (c === 7 && r < 8) || (r === 7 && c >= n - 8) || (c === n - 8 && r < 8) || (r === n - 8 && c < 8) || (c === 7 && r >= n - 8)) continue;
      if (r === 6 || c === 6) {
        if ((r + c) % 2 === 0) rects.push(`<rect x="${c}" y="${r}" width="1" height="1" fill="#111612"/>`);
        continue;
      }
      if (rand()) rects.push(`<rect x="${c}" y="${r}" width="1" height="1" fill="#111612"/>`);
    }
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" aria-hidden="true">${rects.join("")}</svg>`;
}

function wrapDoc(title, css, body) {
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<title>${title}</title>
<link rel="stylesheet" href="../tokens.css">
<link rel="stylesheet" href="../base.css">
<style>${css}</style>
</head>
<body>${body}</body>
</html>`;
}

function walletCardAlder({ shop = "Alder & Oat", town = "Soho, London", reward = "Free flat white", stamps = 3, total = 8, compact = false, placeholder = false } = {}) {
  const dots = Array.from({ length: total }, (_, i) => {
    const filled = !placeholder && i < stamps;
    const isLast = i === total - 1;
    return `<div style="width:${compact?28:34}px;height:${compact?28:34}px;border-radius:999px;display:flex;align-items:center;justify-content:center;font-size:${compact?11:13}px;font-weight:700;${
      filled
        ? "background:#E8D3AE;color:#3B2A20;"
        : isLast
        ? "border:1.5px dashed #E8D3AE;color:#E8D3AE;"
        : "border:1.5px solid rgba(255,255,255,0.22);color:rgba(255,255,255,0.55);"
    }">${filled ? "✓" : isLast ? "★" : i + 1}</div>`;
  }).join("");

  return `<div style="background:#3B2A20;color:#FBF6EC;border-radius:20px;padding:${compact?16:22}px;box-shadow:var(--kept-shadow-card);border:1px solid rgba(255,255,255,0.08);">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:${compact?14:18}px;">
      <div style="display:flex;align-items:center;gap:10px;">
        <div style="width:32px;height:32px;border-radius:9px;background:#E8D3AE;color:#3B2A20;font-weight:800;font-size:13px;display:flex;align-items:center;justify-content:center;">${placeholder ? "YS" : "AO"}</div>
        <div>
          <div style="font-weight:700;font-size:15px;line-height:18px;${placeholder ? "color:#B2B8B3;" : ""}">${shop}</div>
          <div style="font-size:12px;color:#E3D3C0;line-height:16px;">${town}</div>
        </div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:12px;color:#E3D3C0;font-weight:600;">Stamps</div>
        <div style="font-size:20px;font-weight:800;line-height:22px;color:#E8D3AE;">${placeholder ? "0" : stamps}/${total}</div>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:${compact?8:10}px;justify-items:center;background:rgba(255,255,255,0.04);border-radius:14px;padding:${compact?12:14}px;margin-bottom:${compact?14:18}px;">
      ${dots}
    </div>
    <div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:${compact?14:18}px;font-size:13px;">
      <div>
        <div style="color:#E3D3C0;font-size:12px;">Reward</div>
        <div style="font-weight:600;${placeholder ? "color:#B2B8B3;" : ""}">${reward}</div>
      </div>
      <div style="text-align:right;">
        <div style="color:#E3D3C0;font-size:12px;">Member</div>
        <div style="font-weight:600;">Hannah P.</div>
      </div>
    </div>
    <div style="display:flex;justify-content:center;">
      <div class="qr-box" style="padding:8px 10px;">
        ${qrSvg(compact ? 84 : 96, 107)}
        <div class="qr-code-text">K4M8TA</div>
      </div>
    </div>
  </div>`;
}

// =========================================================================
// 00 — SHARED PIECES (1440 x 1320)
// =========================================================================
const sharedHtml = wrapDoc("Shared Pieces", `
  body { padding: 44px 56px; background: #fff; width: 1440px; }
  .sheet-head { display: flex; justify-content: space-between; align-items: flex-end; padding-bottom: 22px; border-bottom: 1px solid var(--kept-border); margin-bottom: 28px; }
  .grid-2 { display: grid; grid-template-columns: 1.15fr 1fr; gap: 32px; margin-bottom: 28px; align-items: start; }
  .panel { background: var(--kept-surface); border-radius: var(--kept-radius-lg); padding: 24px 26px; border: 1px solid var(--kept-border); }
  .panel-title { font-size: 16px; font-weight: 800; margin: 0 0 16px; letter-spacing: -0.01em; }
  .swatches { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
  .swatch { background: #fff; border: 1px solid var(--kept-border); border-radius: 14px; overflow: hidden; }
  .swatch-chip { height: 54px; padding: 10px 12px; display: flex; align-items: flex-end; font-size: 13px; font-weight: 700; }
  .swatch-meta { padding: 10px 12px; font-size: 13px; line-height: 18px; }
  .swatch-hex { font-family: var(--kept-font-mono); font-size: 12px; color: var(--kept-ink-muted); }
  .type-row { display: flex; align-items: baseline; justify-content: space-between; padding: 9px 0; border-bottom: 1px solid var(--kept-border); }
  .type-row:last-child { border-bottom: none; }
  .btn-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; align-items: center; }
  .state-lbl { font-size: 13px; color: var(--kept-ink-muted); font-weight: 600; margin-bottom: 6px; }
  .radii-row { display: flex; gap: 14px; align-items: center; }
  .rad-box { flex: 1; background: #fff; border: 1.5px solid var(--kept-border-strong); padding: 12px; text-align: center; font-size: 13px; font-weight: 600; }
`, `
  <div class="sheet-head">
    <div>
      <div style="margin-bottom:10px;display:flex;align-items:center;gap:12px;">
        ${BRAND.wordmark()}
        <span class="badge badge-neutral">Wordmark isolated in brand.mjs (name may change)</span>
      </div>
      <h1 style="margin:0;font-size:36px;line-height:40px;letter-spacing:-0.03em;"><span class="w-light">Design system</span> <span class="w-heavy">shared pieces</span></h1>
    </div>
    <div style="text-align:right;font-size:14px;color:var(--kept-ink-muted);">
      <div>Tokens file: <span class="mono" style="color:var(--kept-ink);font-weight:600;">tokens.css</span> · Proposed visual direction</div>
      <div>Figtree (300–800) · IBM Plex Mono · WCAG AA/AAA verified</div>
    </div>
  </div>

  <div class="grid-2">
    <div class="panel">
      <h2 class="panel-title">1. Colour tokens &amp; verified WCAG contrast</h2>
      <div class="swatches">
        <div class="swatch"><div class="swatch-chip" style="background:#FFFFFF;color:#111612;border-bottom:1px solid #e2e4de;">18.3:1 AAA</div><div class="swatch-meta"><strong>Base</strong><div class="swatch-hex">#FFFFFF</div></div></div>
        <div class="swatch"><div class="swatch-chip" style="background:#F4F5F1;color:#111612;">16.7:1 AAA</div><div class="swatch-meta"><strong>Surface</strong><div class="swatch-hex">#F4F5F1</div></div></div>
        <div class="swatch"><div class="swatch-chip" style="background:#111612;color:#FFFFFF;">18.3:1 AAA</div><div class="swatch-meta"><strong>Ink</strong><div class="swatch-hex">#111612</div></div></div>
        <div class="swatch"><div class="swatch-chip" style="background:#525853;color:#FFFFFF;">7.29:1 AAA</div><div class="swatch-meta"><strong>Muted ink</strong><div class="swatch-hex">#525853</div></div></div>
        <div class="swatch"><div class="swatch-chip" style="background:#78D64B;color:#111612;">10.0:1 AAA</div><div class="swatch-meta"><strong>Brand green</strong><div class="swatch-hex">#78D64B</div></div></div>
        <div class="swatch"><div class="swatch-chip" style="background:#65C438;color:#111612;">8.29:1 AAA</div><div class="swatch-meta"><strong>Green hover</strong><div class="swatch-hex">#65C438</div></div></div>
        <div class="swatch"><div class="swatch-chip" style="background:#FEF0EE;color:#B42318;">5.92:1 AA</div><div class="swatch-meta"><strong>Danger</strong><div class="swatch-hex">#B42318</div></div></div>
        <div class="swatch"><div class="swatch-chip" style="background:#E6F5EA;color:#165E30;">6.95:1 AA</div><div class="swatch-meta"><strong>Success</strong><div class="swatch-hex">#165E30</div></div></div>
      </div>
      <div style="margin-top:12px;font-size:13px;color:var(--kept-ink-muted);">Dark ink (#111612) on green; never green text on white. Status always pairs icon + text.</div>
    </div>

    <div class="panel">
      <h2 class="panel-title">2. Type scale (Figtree + IBM Plex Mono)</h2>
      <div class="type-row"><div style="font-size:32px;line-height:36px;letter-spacing:-0.03em;"><span class="w-light">Display</span> <span class="w-heavy">light + heavy</span></div><span class="mono" style="font-size:13px;color:var(--kept-ink-muted);">64px / 300+800</span></div>
      <div class="type-row"><div style="font-size:24px;line-height:30px;font-weight:800;letter-spacing:-0.02em;">Section heading</div><span class="mono" style="font-size:13px;color:var(--kept-ink-muted);">38–44px / 800</span></div>
      <div class="type-row"><div style="font-size:19px;line-height:26px;font-weight:700;">Card title &amp; step prompt</div><span class="mono" style="font-size:13px;color:var(--kept-ink-muted);">19px / 700</span></div>
      <div class="type-row"><div style="font-size:16px;line-height:24px;">Body copy (minimum 16px on phones)</div><span class="mono" style="font-size:13px;color:var(--kept-ink-muted);">16px / 400</span></div>
      <div class="type-row"><div style="font-size:13px;line-height:18px;color:var(--kept-ink-muted);">Supporting label (minimum 13px everywhere)</div><span class="mono" style="font-size:13px;color:var(--kept-ink-muted);">13px / 500</span></div>
      <div class="type-row"><div class="mono" style="font-size:20px;font-weight:600;letter-spacing:0.12em;">224 957 · K4M8TA</div><span class="mono" style="font-size:13px;color:var(--kept-ink-muted);">IBM Plex Mono</span></div>
    </div>
  </div>

  <div class="grid-2">
    <div class="panel">
      <h2 class="panel-title">3. Buttons (44px min · 56px counter) &amp; states</h2>
      <div class="btn-grid" style="margin-bottom:16px;">
        <div><div class="state-lbl">Default</div><span class="btn btn-primary">Continue →</span></div>
        <div><div class="state-lbl">Hover</div><span class="btn btn-primary-hover">Continue →</span></div>
        <div><div class="state-lbl">Focus-visible</div><span class="btn btn-primary is-focus">Continue →</span></div>
        <div><div class="state-lbl">Disabled</div><span class="btn btn-disabled">Continue</span></div>
      </div>
      <div class="btn-grid">
        <div><div class="state-lbl">Dark solid</div><span class="btn btn-dark">Start free</span></div>
        <div><div class="state-lbl">Secondary</div><span class="btn btn-secondary">Print poster</span></div>
        <div><div class="state-lbl">Danger / Undo</div><span class="btn btn-danger">Undo (9:58)</span></div>
        <div><div class="state-lbl">Counter (56px)</div><span class="btn btn-primary btn-counter" style="font-size:15px;">Add 1 stamp</span></div>
      </div>
    </div>

    <div class="panel">
      <h2 class="panel-title">4. Inputs &amp; validation states</h2>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
        <div><label class="field-label">Default</label><div class="input">Alder &amp; Oat</div></div>
        <div><label class="field-label">Focus-visible</label><div class="input input-focus">Free flat white</div></div>
        <div><label class="field-label">Error (icon + text)</label><div class="input input-error">maya@alderoat</div><div style="color:var(--kept-danger);font-size:13px;font-weight:600;margin-top:4px;">⚠ Enter a valid email address</div></div>
        <div><label class="field-label">Disabled</label><div class="input input-disabled">Stamps (locked)</div></div>
      </div>
    </div>
  </div>

  <div class="grid-2" style="margin-bottom:0;grid-template-columns:1.25fr 0.75fr;">
    <div class="panel">
      <h2 class="panel-title">5. Staff navigation (replaces 12-tab strip) &amp; radii</h2>
      <div style="background:#fff;border:1px solid var(--kept-border);border-radius:16px;padding:12px 18px;display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;box-shadow:var(--kept-shadow-sm);">
        <div style="display:flex;align-items:center;gap:10px;font-weight:700;">${BRAND.mark(true)} Alder &amp; Oat</div>
        <div style="display:flex;align-items:center;gap:6px;">
          <span style="background:var(--kept-green);color:var(--kept-ink);font-weight:700;padding:8px 16px;border-radius:999px;font-size:14px;">Counter</span>
          <span style="color:var(--kept-ink-muted);font-weight:600;padding:8px 14px;font-size:14px;">Dashboard</span>
          <span style="color:var(--kept-ink-muted);font-weight:600;padding:8px 14px;font-size:14px;">Customers</span>
          <span style="background:var(--kept-ink);color:#fff;font-weight:600;padding:8px 14px;border-radius:999px;font-size:14px;">More ▴</span>
        </div>
        <span style="font-size:13px;color:var(--kept-ink-muted);">Maya · Soho</span>
      </div>
      <div style="position:relative;background:#fff;border:1px solid var(--kept-border);border-radius:16px;padding:14px;margin:0 0 18px;box-shadow:var(--kept-shadow-sm);">
        <div style="display:grid;grid-template-columns:1.35fr 1fr;gap:14px;align-items:start;">
          <div style="background:#fff;border:1px solid var(--kept-border);border-radius:16px;padding:12px;box-shadow:var(--kept-shadow-md);">
            <div style="display:flex;justify-content:space-between;align-items:center;padding:2px 12px 8px;">
              <span style="font-size:14px;font-weight:800;">More</span>
              <span style="font-size:13px;color:var(--kept-ink-muted);">Staff menu</span>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 8px;">
              <div>
                <div style="font-size:13px;font-weight:700;color:var(--kept-ink-muted);padding:4px 12px;">Grow</div>
                <div style="display:flex;align-items:center;justify-content:space-between;min-height:44px;padding:6px 12px;border-radius:10px;">
     <div><div style="font-size:15px;font-weight:700;">Marketing</div><div style="font-size:13px;color:var(--kept-ink-muted);">Send a promotion</div></div>
     <span style="color:var(--kept-ink-muted);font-size:16px;">›</span>
   </div>
                <div style="display:flex;align-items:center;justify-content:space-between;min-height:44px;padding:6px 12px;border-radius:10px;">
     <div><div style="font-size:15px;font-weight:700;">Offers</div><div style="font-size:13px;color:var(--kept-ink-muted);">Deals on the card</div></div>
     <span style="color:var(--kept-ink-muted);font-size:16px;">›</span>
   </div>
                <div style="display:flex;align-items:center;justify-content:space-between;min-height:44px;padding:6px 12px;border-radius:10px;">
     <div><div style="font-size:15px;font-weight:700;">Messages</div><div style="font-size:13px;color:var(--kept-ink-muted);">History and automations</div></div>
     <span style="color:var(--kept-ink-muted);font-size:16px;">›</span>
   </div>
                <div style="display:flex;align-items:center;justify-content:space-between;min-height:44px;padding:6px 12px;border-radius:10px;">
     <div><div style="font-size:15px;font-weight:700;">Reviews</div><div style="font-size:13px;color:var(--kept-ink-muted);">Private ratings</div></div>
     <span style="color:var(--kept-ink-muted);font-size:16px;">›</span>
   </div>
                <div style="display:flex;align-items:center;justify-content:space-between;min-height:44px;padding:6px 12px;border-radius:10px;">
     <div><div style="font-size:15px;font-weight:700;">Poster</div><div style="font-size:13px;color:var(--kept-ink-muted);">Print the join poster</div></div>
     <span style="color:var(--kept-ink-muted);font-size:16px;">›</span>
   </div>
              </div>
              <div>
                <div style="font-size:13px;font-weight:700;color:var(--kept-ink-muted);padding:4px 12px;">Set up</div>
                <div style="display:flex;align-items:center;justify-content:space-between;min-height:44px;padding:6px 12px;border-radius:10px;">
     <div><div style="font-size:15px;font-weight:700;">Card design</div><div style="font-size:13px;color:var(--kept-ink-muted);">Colours and reward</div></div>
     <span style="color:var(--kept-ink-muted);font-size:16px;">›</span>
   </div>
                <div style="display:flex;align-items:center;justify-content:space-between;min-height:44px;padding:6px 12px;border-radius:10px;">
     <div><div style="font-size:15px;font-weight:700;">Shop</div><div style="font-size:13px;color:var(--kept-ink-muted);">Name and details</div></div>
     <span style="color:var(--kept-ink-muted);font-size:16px;">›</span>
   </div>
                <div style="display:flex;align-items:center;justify-content:space-between;min-height:44px;padding:6px 12px;border-radius:10px;">
     <div><div style="font-size:15px;font-weight:700;">Team</div><div style="font-size:13px;color:var(--kept-ink-muted);">Staff logins</div></div>
     <span style="color:var(--kept-ink-muted);font-size:16px;">›</span>
   </div>
                <div style="display:flex;align-items:center;justify-content:space-between;min-height:44px;padding:6px 12px;border-radius:10px;">
     <div><div style="font-size:15px;font-weight:700;">Plan</div><div style="font-size:13px;color:var(--kept-ink-muted);">Plan and billing</div></div>
     <span style="color:var(--kept-ink-muted);font-size:16px;">›</span>
   </div>
                <div style="height:1px;background:var(--kept-border);margin:6px 12px;"></div>
                <div style="min-height:44px;display:flex;align-items:center;padding:0 12px;font-size:15px;font-weight:700;">Sign out</div>
              </div>
            </div>
          </div>
          <div style="display:grid;gap:12px;">
            <div style="background:var(--kept-surface);border:1px solid var(--kept-border);border-radius:14px;padding:14px;">
              <div style="font-size:14px;font-weight:800;margin-bottom:10px;">Marketing messages switch</div>
              <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px;">
                <div style="width:52px;height:32px;border-radius:99px;background:#D9DCD5;padding:3px;display:flex;justify-content:flex-start;align-items:center;border:1.5px solid var(--kept-border-input);"><div style="width:24px;height:24px;border-radius:99px;background:#525853;"></div></div>
                <span style="font-size:14px;font-weight:700;">Off <span style="font-weight:500;color:var(--kept-ink-muted);">· default</span></span>
              </div>
              <div style="display:flex;align-items:center;gap:12px;">
                <div style="width:52px;height:32px;border-radius:99px;background:var(--kept-green);padding:3px;display:flex;justify-content:flex-end;align-items:center;border:1.5px solid #111612;"><div style="width:24px;height:24px;border-radius:99px;background:#111612;"></div></div>
                <span style="font-size:14px;font-weight:700;">On <span style="font-weight:500;color:var(--kept-ink-muted);">· customer opted in</span></span>
              </div>
              <div style="font-size:13px;color:var(--kept-ink-muted);margin-top:10px;">State is shown by knob position and the word Off or On, not colour alone.</div>
            </div>
            <div style="background:#fff;border:1px solid var(--kept-border);border-radius:14px;padding:14px;">
              <div style="font-size:14px;font-weight:800;margin-bottom:8px;">Example shop colours</div>
              <div style="display:flex;gap:8px;">
                <div style="flex:1;height:44px;border-radius:10px;background:#3B2A20;color:#FBF6EC;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;">#3B2A20</div>
                <div style="flex:1;height:44px;border-radius:10px;background:#E8D3AE;color:#3B2A20;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;">#E8D3AE</div>
              </div>
              <div style="font-size:13px;color:var(--kept-ink-muted);margin-top:8px;">Alder &amp; Oat uses its own deep brown and oat. 9.34:1 between them.</div>
            </div>
          </div>
        </div>
      </div>
      <div class="radii-row">
        <div class="rad-box" style="border-radius:10px;">sm · 10px<div style="font-weight:400;color:var(--kept-ink-muted);">Inputs</div></div>
        <div class="rad-box" style="border-radius:16px;box-shadow:var(--kept-shadow-sm);">md · 16px<div style="font-weight:400;color:var(--kept-ink-muted);">Cards</div></div>
        <div class="rad-box" style="border-radius:24px;box-shadow:var(--kept-shadow-md);">lg · 24px<div style="font-weight:400;color:var(--kept-ink-muted);">Panels</div></div>
        <div class="rad-box" style="border-radius:999px;">full · 999px<div style="font-weight:400;color:var(--kept-ink-muted);">Buttons</div></div>
      </div>
    </div>

    <div class="panel" style="display:flex;flex-direction:column;gap:18px;">
      <h2 class="panel-title" style="margin-bottom:0;">6. Wallet card component</h2>
      <div style="display:grid;grid-template-columns:minmax(0,1fr) 200px;gap:22px;align-items:start;">
        ${walletCardAlder({ stamps: 5, total: 8, compact: true })}
        <div style="display:grid;gap:16px;padding-top:4px;">
          <div style="font-size:13px;font-weight:700;color:var(--kept-ink-muted);">Parts</div>
          <div style="display:flex;gap:12px;align-items:flex-start;"><span style="flex-shrink:0;width:26px;height:26px;border-radius:99px;background:var(--kept-ink);color:#fff;font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center;">1</span><div><div style="font-size:15px;font-weight:700;">Shop header</div><div style="font-size:14px;line-height:20px;color:var(--kept-ink-muted);">Logo tile, shop name and town in the shop's colours.</div></div></div>
          <div style="display:flex;gap:12px;align-items:flex-start;"><span style="flex-shrink:0;width:26px;height:26px;border-radius:99px;background:var(--kept-ink);color:#fff;font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center;">2</span><div><div style="font-size:15px;font-weight:700;">Progress</div><div style="font-size:14px;line-height:20px;color:var(--kept-ink-muted);">Filled stamps, then numbered empty ones; the last spot is the reward.</div></div></div>
          <div style="display:flex;gap:12px;align-items:flex-start;"><span style="flex-shrink:0;width:26px;height:26px;border-radius:99px;background:var(--kept-ink);color:#fff;font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center;">3</span><div><div style="font-size:15px;font-weight:700;">Reward and member</div><div style="font-size:14px;line-height:20px;color:var(--kept-ink-muted);">What a full card earns, and who the card belongs to.</div></div></div>
          <div style="display:flex;gap:12px;align-items:flex-start;"><span style="flex-shrink:0;width:26px;height:26px;border-radius:99px;background:var(--kept-ink);color:#fff;font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center;">4</span><div><div style="font-size:15px;font-weight:700;">Member code</div><div style="font-size:14px;line-height:20px;color:var(--kept-ink-muted);">Scanned or typed at the counter with the 6-digit code.</div></div></div>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <div style="background:#fff;border:1px solid var(--kept-border);border-radius:14px;padding:12px 14px;font-size:14px;line-height:20px;"><strong>Shop colours</strong><br><span style="color:var(--kept-ink-muted);">Each shop keeps its own background and accent. Kept's green is never used on a shop's card.</span></div>
        <div style="background:#fff;border:1px solid var(--kept-border);border-radius:14px;padding:12px 14px;font-size:14px;line-height:20px;"><strong>Wallets</strong><br><span style="color:var(--kept-ink-muted);">The same card is saved to Apple Wallet or Google Wallet from the customer card page.</span></div>
      </div>
    </div>
  </div>
`);

// =========================================================================
// 01 — GUIDED SIGNUP DESKTOP (1440 x 860)
// =========================================================================
const signupDesktopHtml = wrapDoc("Guided Signup Desktop", `
  body { width: 1440px; height: 860px; background: var(--kept-surface); display: flex; flex-direction: column; }
  .s-top { height: 74px; padding: 0 48px; background: #fff; border-bottom: 1px solid var(--kept-border); display: flex; align-items: center; justify-content: space-between; }
  .s-main { flex: 1; max-width: 1120px; width: 100%; margin: 0 auto; display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 64px; align-items: center; padding: 0 32px; }
  .prog { height: 6px; background: var(--kept-border); border-radius: 99px; overflow: hidden; margin-bottom: 22px; }
  .prog-fill { height: 100%; width: 50%; background: var(--kept-ink); border-radius: 99px; }
  .chip { display: inline-flex; align-items: center; min-height: 44px; padding: 0 16px; border-radius: 999px; background: #fff; border: 1.5px solid var(--kept-border-strong); font-size: 14px; font-weight: 600; color: var(--kept-ink); }
  .chip-active { background: var(--kept-ink); color: #fff; border-color: var(--kept-ink); }
`, `
  <header class="s-top">
    ${BRAND.wordmark()}
    <div style="font-size:14px;color:var(--kept-ink-muted);font-weight:600;">Step 2 of 4 · Reward setup</div>
    <div style="font-size:14px;color:var(--kept-ink-muted);">Already have a shop? <strong style="color:var(--kept-ink);text-decoration:underline;">Sign in</strong></div>
  </header>

  <main class="s-main">
    <div>
      <div class="prog"><div class="prog-fill"></div></div>
      <div style="font-size:14px;font-weight:600;color:var(--kept-ink-muted);margin-bottom:10px;">Question 2 of 4 · Stamps card</div>
      <h1 style="margin:0 0 14px;font-size:44px;line-height:48px;letter-spacing:-0.03em;">
        <span class="w-light">What do regulars earn</span><br>
        <span class="w-heavy">on a full card?</span>
      </h1>
      <p style="margin:0 0 26px;font-size:17px;color:var(--kept-ink-muted);">Your live wallet card updates as you type. You can change this any time later.</p>

      <label class="field-label" style="font-size:15px;">Reward text on card</label>
      <div class="input input-focus" style="font-size:18px;min-height:56px;padding:14px 18px;margin-bottom:14px;">Free flat white</div>

      <div style="font-size:13px;font-weight:600;color:var(--kept-ink-muted);margin-bottom:10px;">Popular UK shop rewards</div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:26px;">
        <span class="chip chip-active">Free flat white</span>
        <span class="chip">Free sourdough loaf</span>
        <span class="chip">£5 off a trim</span>
        <span class="chip">Free pastry</span>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;background:#fff;border:1px solid var(--kept-border);border-radius:14px;padding:14px 18px;margin-bottom:30px;">
        <div>
          <div style="font-weight:700;font-size:15px;">Stamps needed</div>
          <div style="font-size:13px;color:var(--kept-ink-muted);">How many stamps fill the card</div>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="width:44px;height:44px;border-radius:99px;border:1.5px solid var(--kept-border-strong);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;">−</span>
          <span style="font-size:20px;font-weight:800;min-width:28px;text-align:center;">8</span>
          <span style="width:44px;height:44px;border-radius:99px;border:1.5px solid var(--kept-border-strong);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;">+</span>
        </div>
      </div>

      <div style="display:flex;align-items:center;gap:12px;">
        <span class="btn btn-secondary btn-lg">← Back</span>
        <span class="btn btn-primary btn-lg" style="min-width:210px;">Continue →</span>
      </div>
    </div>

    <div style="display:flex;flex-direction:column;align-items:center;">
      <div style="width:350px;">
        ${walletCardAlder({ stamps: 3, total: 8, compact: false })}
      </div>
      <div style="margin-top:18px;text-align:center;font-size:14px;color:var(--kept-ink-muted);">
        <strong style="color:var(--kept-ink);">Live preview</strong> — example shop data.<br>Works in Apple Wallet and Google Wallet.
      </div>
    </div>
  </main>
`);

// =========================================================================
// 02 — GUIDED SIGNUP PHONE (390 x 844 @2x)
// =========================================================================
const signupPhoneHtml = wrapDoc("Guided Signup Phone", `
  body { width: 390px; height: 844px; background: var(--kept-surface); display: flex; flex-direction: column; }
  .sp-top { height: 58px; padding: 0 18px; background: #fff; border-bottom: 1px solid var(--kept-border); display: flex; align-items: center; justify-content: space-between; }
  .sp-body { flex: 1; padding: 18px 20px 24px; display: flex; flex-direction: column; justify-content: space-between; }
  .chip { display: inline-flex; align-items: center; min-height: 44px; padding: 0 14px; border-radius: 999px; background: #fff; border: 1.5px solid var(--kept-border-strong); font-size: 14px; font-weight: 600; }
  .chip-active { background: var(--kept-ink); color: #fff; border-color: var(--kept-ink); }
`, `
  <header class="sp-top">
    ${BRAND.wordmark(true)}
    <span style="font-size:14px;font-weight:600;color:var(--kept-ink-muted);">Step 2 of 4</span>
  </header>
  <div style="height:4px;background:var(--kept-border);"><div style="width:50%;height:100%;background:var(--kept-ink);"></div></div>

  <main class="sp-body">
    <div>
      <div style="background:#3B2A20;color:#FBF6EC;border-radius:18px;padding:16px 18px;margin-bottom:22px;box-shadow:var(--kept-shadow-md);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <div style="display:flex;align-items:center;gap:9px;">
            <span style="width:28px;height:28px;border-radius:8px;background:#E8D3AE;color:#3B2A20;font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center;">AO</span>
            <span style="font-weight:700;font-size:15px;">Alder &amp; Oat</span>
          </div>
          <span style="font-weight:800;color:#E8D3AE;font-size:15px;">3/8 stamps</span>
        </div>
        <div style="display:flex;gap:7px;margin-bottom:12px;">
          ${Array.from({length:8},(_,i)=>`<span style="flex:1;height:24px;border-radius:99px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;${i<3?"background:#E8D3AE;color:#3B2A20;":"border:1.5px solid rgba(251,246,236,0.3);color:#E3D3C0;"}">${i<3?"✓":i+1}</span>`).join("")}
        </div>
        <div style="display:flex;justify-content:space-between;font-size:13px;">
          <span style="color:#E3D3C0;">Reward: <strong style="color:#FBF6EC;">Free flat white</strong></span>
          <span style="color:#E3D3C0;">Live preview</span>
        </div>
      </div>

      <h1 style="margin:0 0 8px;font-size:28px;line-height:32px;letter-spacing:-0.03em;"><span class="w-light">What do regulars earn</span> <span class="w-heavy">on a full card?</span></h1>
      <p style="margin:0 0 18px;font-size:16px;color:var(--kept-ink-muted);">Updates your card live. Editable any time.</p>

      <label class="field-label">Reward on card</label>
      <div class="input input-focus" style="margin-bottom:14px;">Free flat white</div>

      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px;">
        <span class="chip chip-active">Free flat white</span>
        <span class="chip">Free loaf</span>
        <span class="chip">£5 off trim</span>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;background:#fff;border:1px solid var(--kept-border);border-radius:14px;padding:12px 14px;">
        <div>
          <div style="font-weight:700;font-size:15px;">Stamps needed</div>
          <div style="font-size:13px;color:var(--kept-ink-muted);">How many stamps fill the card</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="width:44px;height:44px;border-radius:99px;border:1.5px solid var(--kept-border-strong);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;">−</span>
          <span style="font-size:18px;font-weight:800;min-width:22px;text-align:center;">8</span>
          <span style="width:44px;height:44px;border-radius:99px;border:1.5px solid var(--kept-border-strong);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;">+</span>
        </div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:auto 1fr;gap:10px;padding-top:16px;">
      <span class="btn btn-secondary btn-lg">← Back</span>
      <span class="btn btn-primary btn-lg" style="width:100%;">Continue →</span>
    </div>
  </main>
`);

// =========================================================================
// 03 — POST-SIGNUP SETUP CHECKLIST (1440 x 840)
// =========================================================================
const setupChecklistHtml = wrapDoc("Setup Checklist", `
  body { width: 1440px; height: 840px; background: var(--kept-surface); display: flex; flex-direction: column; }
  .top { height: 68px; padding: 0 40px; background: #fff; border-bottom: 1px solid var(--kept-border); display: flex; align-items: center; justify-content: space-between; }
  .main { flex: 1; max-width: 1160px; width: 100%; margin: 0 auto; padding: 38px 32px; display: grid; grid-template-columns: 1.2fr 0.8fr; gap: 40px; align-items: start; }
  .cl-item { background: #fff; border: 1.5px solid var(--kept-border); border-radius: 18px; padding: 20px 22px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
  .cl-active { border-color: var(--kept-ink); box-shadow: var(--kept-shadow-md); }
  .cl-done { background: #F9FAF7; border-color: var(--kept-border); }
  .cl-num { width: 34px; height: 34px; border-radius: 99px; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 14px; flex-shrink: 0; }
`, `
  <header class="top">
    <div style="display:flex;align-items:center;gap:12px;">
      ${BRAND.mark(true)}
      <span style="font-weight:800;font-size:17px;">Alder &amp; Oat</span>
      <span class="badge badge-neutral">Free plan · 100 visits left</span>
    </div>
    <div style="display:flex;align-items:center;gap:6px;">
      <span style="padding:8px 16px;border-radius:99px;font-size:14px;font-weight:600;color:var(--kept-ink-muted);">Counter</span>
      <span style="padding:8px 16px;border-radius:99px;font-size:14px;font-weight:700;background:var(--kept-green);color:var(--kept-ink);">Dashboard</span>
      <span style="padding:8px 16px;border-radius:99px;font-size:14px;font-weight:600;color:var(--kept-ink-muted);">Customers</span>
      <span style="padding:8px 16px;border-radius:99px;font-size:14px;font-weight:600;background:var(--kept-surface);">More ▾</span>
    </div>
    <span style="font-size:14px;color:var(--kept-ink-muted);">Maya · Soho</span>
  </header>

  <main class="main">
    <div>
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
        <span class="badge badge-success">✓ Shop created</span>
        <span class="badge badge-neutral">Example shop</span>
      </div>
      <h1 style="margin:0 0 10px;font-size:40px;line-height:44px;letter-spacing:-0.03em;">
        <span class="w-light">Four quick steps</span> <span class="w-heavy">to your first stamp.</span>
      </h1>
      <p style="margin:0 0 26px;font-size:16px;color:var(--kept-ink-muted);">1 of 4 complete.</p>

      <div style="display:grid;gap:12px;">
        <div class="cl-item cl-done">
          <div style="display:flex;align-items:center;gap:14px;">
            <div class="cl-num" style="background:var(--kept-success-bg);color:var(--kept-success);">✓</div>
            <div>
              <div style="font-weight:700;font-size:16px;color:var(--kept-ink-muted);text-decoration:line-through;">Create your stamp card</div>
              <div style="font-size:14px;color:var(--kept-ink-muted);">Alder &amp; Oat · 8 stamps for a free flat white</div>
            </div>
          </div>
          <span style="font-size:14px;font-weight:600;color:var(--kept-ink-muted);">Edit</span>
        </div>

        <div class="cl-item cl-active">
          <div style="display:flex;align-items:center;gap:14px;">
            <div class="cl-num" style="background:var(--kept-green);color:var(--kept-ink);">2</div>
            <div>
              <div style="font-weight:800;font-size:17px;">Print your counter poster</div>
              <div style="font-size:14px;color:var(--kept-ink-muted);">Download your A4 QR poster for the till.</div>
            </div>
          </div>
          <span class="btn btn-primary">Download A4 PDF →</span>
        </div>

        <div class="cl-item">
          <div style="display:flex;align-items:center;gap:14px;">
            <div class="cl-num" style="background:var(--kept-surface);color:var(--kept-ink);">3</div>
            <div>
              <div style="font-weight:700;font-size:16px;">Try a test stamp on your counter</div>
              <div style="font-size:14px;color:var(--kept-ink-muted);">Scan your own phone once so staff know how fast it feels.</div>
            </div>
          </div>
          <span class="btn btn-secondary">Open counter</span>
        </div>

        <div class="cl-item">
          <div style="display:flex;align-items:center;gap:14px;">
            <div class="cl-num" style="background:var(--kept-surface);color:var(--kept-ink);">4</div>
            <div>
              <div style="font-weight:700;font-size:16px;">Invite your team (optional)</div>
              <div style="font-size:14px;color:var(--kept-ink-muted);">Give staff their own login for the counter.</div>
            </div>
          </div>
          <span class="btn btn-secondary">Add staff</span>
        </div>
      </div>
      <div style="margin-top:14px;background:#fff;border:1px solid var(--kept-border);border-radius:18px;padding:16px 22px;display:flex;align-items:center;gap:14px;">
        <div style="width:34px;height:34px;border-radius:99px;background:var(--kept-surface);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#111612" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16v12H4z"/><path d="m4 7 8 6 8-6"/></svg>
        </div>
        <div style="flex:1;">
          <div style="font-weight:800;font-size:15px;">0 customers have opted in to messages</div>
          <div style="font-size:14px;line-height:20px;color:var(--kept-ink-muted);">Customers choose whether to get offers, news and rating requests when they join, and messages stay off until a customer opts in. Once your poster is out, customers who opt in will show here.</div>
        </div>
        <span class="badge badge-neutral">Example data</span>
      </div>
    </div>

    <div style="background:#fff;border:1px solid var(--kept-border);border-radius:24px;padding:28px;text-align:center;box-shadow:var(--kept-shadow-md);">
      <div style="font-size:13px;font-weight:600;color:var(--kept-ink-muted);margin-bottom:16px;">Ready-to-print A4 counter poster</div>
      <div style="background:#3B2A20;color:#FBF6EC;border-radius:6px;padding:28px 24px;margin-bottom:18px;">
        <div style="width:40px;height:40px;border-radius:11px;background:#E8D3AE;color:#3B2A20;font-weight:800;display:flex;align-items:center;justify-content:center;margin:0 auto 12px;">AO</div>
        <div style="font-size:22px;font-weight:800;margin-bottom:4px;">Alder &amp; Oat</div>
        <div style="font-size:15px;color:#E3D3C0;margin-bottom:20px;">Collect 8 stamps for a free flat white</div>
        <div class="qr-box" style="padding:14px;">
          ${qrSvg(138, 303)}
          <div class="qr-code-text" style="margin-top:4px;">SCAN TO JOIN</div>
        </div>
        <div style="margin-top:16px;font-size:13px;color:#E3D3C0;">Point your camera · Adds to Apple &amp; Google Wallet</div>
      </div>
      <div style="display:flex;gap:10px;justify-content:center;">
        <span class="btn btn-secondary" style="flex:1;">Copy join link</span>
        <span class="btn btn-dark" style="flex:1;">Print poster</span>
      </div>
    </div>
  </main>
`);

// =========================================================================
// 04 — SIGNUP EMPTY, LOADING & ERROR STATES (1440 x 680)
// =========================================================================
const signupStatesHtml = wrapDoc("Signup States", `
  body { width: 1440px; height: 680px; background: #fff; padding: 40px 56px; }
  .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 24px; }
  .st-card { background: var(--kept-surface); border: 1px solid var(--kept-border); border-radius: 24px; padding: 26px; display: flex; flex-direction: column; justify-content: space-between; min-height: 510px; }
  .st-inner { background: #fff; border: 1px solid var(--kept-border); border-radius: 18px; padding: 20px; }
  .spinner { width: 18px; height: 18px; border-radius: 99px; border: 2.5px solid rgba(17,22,18,0.2); border-top-color: #111612; display: inline-block; }
  .skel { height: 12px; border-radius: 6px; background: #E4E6DF; }
`, `
  <div style="display:flex;justify-content:space-between;align-items:flex-end;">
    <div>
      <div style="font-size:14px;font-weight:600;color:var(--kept-ink-muted);margin-bottom:6px;">Guided signup · Engineering handoff states</div>
      <h1 style="margin:0;font-size:34px;line-height:38px;letter-spacing:-0.03em;"><span class="w-light">Empty, loading</span> <span class="w-heavy">and error states.</span></h1>
    </div>
    <span class="badge badge-neutral">All states meet WCAG AA · status uses icon + text</span>
  </div>

  <div class="grid-3">
    <!-- Empty -->
    <div class="st-card">
      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
          <span style="font-weight:800;font-size:17px;">1. Empty state</span>
          <span class="badge badge-neutral">Before typing</span>
        </div>
        <div class="st-inner" style="margin-bottom:16px;">
          <div style="font-size:13px;color:var(--kept-ink-muted);font-weight:600;margin-bottom:8px;">Question 1 of 4</div>
          <div style="font-size:20px;font-weight:800;margin-bottom:14px;">What is your shop called?</div>
          <label class="field-label">Shop name</label>
          <div class="input" style="color:var(--kept-ink-muted);">e.g. Alder &amp; Oat</div>
          <div style="font-size:13px;color:var(--kept-ink-muted);margin-top:8px;">Shown at the top of your wallet card and poster.</div>
        </div>
        <div style="background:#fff;color:var(--kept-ink-muted);border-radius:16px;padding:16px;border:1.5px dashed var(--kept-border-strong);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <span style="font-weight:700;color:var(--kept-ink-muted);">Your shop name</span>
            <span style="color:var(--kept-ink-muted);font-weight:700;font-size:13px;">0/8</span>
          </div>
          <div style="font-size:13px;">Card preview fills in live as you type.</div>
        </div>
      </div>
      <div style="margin-top:18px;"><span class="btn btn-disabled" style="width:100%;min-height:48px;">Continue →</span></div>
    </div>

    <!-- Loading -->
    <div class="st-card">
      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
          <span style="font-weight:800;font-size:17px;">2. Loading state</span>
          <span class="badge badge-neutral">Submitting step 4</span>
        </div>
        <div class="st-inner" style="margin-bottom:16px;">
          <div style="font-size:13px;color:var(--kept-ink-muted);font-weight:600;margin-bottom:8px;">Creating your shop…</div>
          <div style="font-size:20px;font-weight:800;margin-bottom:14px;">Setting up Alder &amp; Oat</div>
          <div style="display:grid;gap:10px;">
            <div style="display:flex;align-items:center;gap:10px;font-size:14px;font-weight:600;color:var(--kept-success);"><span>✓</span><span>Apple &amp; Google Wallet pass template</span></div>
            <div style="display:flex;align-items:center;gap:10px;font-size:14px;font-weight:600;color:var(--kept-ink);"><span class="spinner"></span><span>Generating A4 counter poster…</span></div>
            <div style="display:flex;align-items:center;gap:10px;font-size:14px;color:var(--kept-ink-muted);"><span>○</span><span>Opening setup checklist</span></div>
          </div>
        </div>
        <div class="st-inner" style="background:#F9FAF7;">
          <div class="skel" style="width:45%;margin-bottom:10px;"></div>
          <div class="skel" style="width:85%;margin-bottom:8px;"></div>
          <div class="skel" style="width:65%;"></div>
        </div>
      </div>
      <div style="margin-top:18px;"><span class="btn btn-disabled" style="width:100%;min-height:48px;"><span class="spinner"></span> Creating shop…</span></div>
    </div>

    <!-- Error -->
    <div class="st-card">
      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
          <span style="font-weight:800;font-size:17px;">3. Error state</span>
          <span class="badge badge-danger">⚠ Validation</span>
        </div>
        <div class="st-inner">
          <div class="alert alert-error" style="margin-bottom:16px;">
            <span style="font-weight:800;">⚠</span>
            <div><strong>Check the two fields below</strong> before creating your shop.</div>
          </div>
          <div style="margin-bottom:14px;">
            <label class="field-label">Work email</label>
            <div class="input input-error">maya@alderandoat.example</div>
            <div style="color:var(--kept-danger);font-size:13px;font-weight:600;margin-top:5px;">⚠ An account already uses this email. <span style="text-decoration:underline;color:var(--kept-ink);">Sign in instead</span></div>
          </div>
          <div>
            <label class="field-label">Password</label>
            <div class="input input-error">•••••</div>
            <div style="color:var(--kept-danger);font-size:13px;font-weight:600;margin-top:5px;">⚠ Use at least 8 characters (currently 5).</div>
          </div>
        </div>
      </div>
      <div style="margin-top:18px;"><span class="btn btn-primary" style="width:100%;min-height:48px;">Try again →</span></div>
    </div>
  </div>
`);

// =========================================================================
// 05 — CUSTOMER CARD PHONE (390 x 1180 @2x)
// =========================================================================
const customerCardPhoneHtml = wrapDoc("Customer Card Phone", `
  body { width: 390px; background: var(--kept-surface); padding: 18px 16px 32px; font-size: 16px; }
  .cc-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; padding: 0 4px; }
  .hero-code { background: #3B2A20; color: #FBF6EC; border-radius: 24px; padding: 22px 20px; margin-bottom: 14px; box-shadow: var(--kept-shadow-card); }
  .card-box { background: #fff; border: 1px solid var(--kept-border); border-radius: 22px; padding: 20px; margin-bottom: 14px; }
  .quiet-box { background: #ECEEE8; border: 1px solid var(--kept-border); border-radius: 20px; padding: 18px; margin-bottom: 12px; }
  .toggle-track { width: 52px; height: 32px; border-radius: 99px; background: #D9DCD5; padding: 3px; display: flex; justify-content: flex-start; align-items: center; flex-shrink: 0; border: 1.5px solid var(--kept-border-input); }
  .toggle-knob { width: 24px; height: 24px; border-radius: 99px; background: #525853; }
`, `
  <header class="cc-head">
    <div style="display:flex;align-items:center;gap:10px;">
      <span style="width:34px;height:34px;border-radius:10px;background:#E8D3AE;color:#3B2A20;font-weight:800;font-size:14px;display:flex;align-items:center;justify-content:center;">AO</span>
      <div>
        <div style="font-weight:800;font-size:17px;line-height:20px;">Alder &amp; Oat</div>
        <div style="font-size:13px;color:var(--kept-ink-muted);">Example member card</div>
      </div>
    </div>
    <span class="badge badge-neutral mono" style="font-size:13px;">K4M8TA</span>
  </header>

  <!-- 1. Hero Live Check-In Code -->
  <section class="hero-code">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
      <span style="font-size:13px;font-weight:700;color:#E8D3AE;display:flex;align-items:center;gap:7px;">
        <span style="width:8px;height:8px;border-radius:99px;background:#E8D3AE;"></span>
        Live check-in code
      </span>
      <span style="font-size:13px;color:#E3D3C0;">Show at counter</span>
    </div>
    <div class="mono" style="font-size:48px;font-weight:700;letter-spacing:0.08em;text-align:center;line-height:54px;margin:8px 0 18px;">224 957</div>
    <div style="height:6px;border-radius:99px;background:rgba(255,255,255,0.14);overflow:hidden;margin-bottom:10px;">
      <div style="width:68%;height:100%;background:#E8D3AE;border-radius:99px;"></div>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;color:#E3D3C0;">
      <span>Refreshes in 14s</span>
      <span style="background:rgba(255,255,255,0.1);color:#fff;padding:7px 14px;border-radius:99px;font-weight:600;font-size:13px;">Show QR code</span>
    </div>
  </section>

  <!-- 2. Progress & Reward -->
  <section class="card-box">
    <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:14px;">
      <div>
        <div style="font-size:14px;color:var(--kept-ink-muted);font-weight:600;">Hannah Patel</div>
        <div style="font-size:28px;font-weight:800;line-height:32px;letter-spacing:-0.02em;">3 <span style="font-size:17px;font-weight:500;color:var(--kept-ink-muted);">of 8 stamps</span></div>
      </div>
      <span class="badge" style="background:#F3E8D6;color:#3B2A20;">5 to go</span>
    </div>
    <div style="display:grid;grid-template-columns:repeat(8,1fr);gap:6px;margin-bottom:16px;">
      ${Array.from({length:8},(_,i)=>`<div style="height:34px;border-radius:99px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800;${
        i<3 ? "background:#E8D3AE;color:#3B2A20;border:1.5px solid #E8D3AE;" : i===7 ? "border:1.5px dashed #111612;color:#111612;" : "border:1.5px solid var(--kept-border-strong);color:var(--kept-ink-muted);"
      }">${i<3 ? "✓" : i===7 ? "★" : i+1}</div>`).join("")}
    </div>
    <div style="background:var(--kept-surface);border-radius:14px;padding:12px 14px;margin-bottom:16px;font-size:15px;">
      <span style="color:var(--kept-ink-muted);">Next reward:</span> <strong>Free flat white</strong>
    </div>
    <span class="btn" style="width:100%;min-height:48px;font-size:15px;background:#3B2A20;color:#FBF6EC;">Add to Apple Wallet</span>
  </section>

  <!-- 3. Quieter secondary items -->
  <div style="font-size:13px;font-weight:700;color:var(--kept-ink-muted);margin:18px 4px 10px;">Preferences &amp; activity</div>

  <!-- Marketing messages opt-out -->
  <section class="card-box" style="padding:18px;margin-bottom:12px;">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;">
      <div>
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
          <span style="font-weight:800;font-size:16px;">Marketing messages</span>
        </div>
        <div style="font-size:14px;line-height:20px;color:var(--kept-ink-muted);">
          Off: Alder &amp; Oat won&rsquo;t send you offers, news or rating requests. You can change this at any time.
        </div>
      </div>
      <div style="display:flex;flex-direction:column;align-items:center;gap:4px;">
        <div class="toggle-track" role="switch" aria-checked="false"><div class="toggle-knob"></div></div>
        <span style="font-size:13px;font-weight:700;color:var(--kept-ink);">Off</span>
      </div>
    </div>
  </section>

  <section class="quiet-box">
    <div style="font-weight:700;font-size:15px;margin-bottom:10px;">Recent visits</div>
    <div style="display:flex;justify-content:space-between;font-size:14px;padding:7px 0;border-bottom:1px solid var(--kept-border);">
      <span>+1 stamp · Soho</span><span style="color:var(--kept-ink-muted);">24 Dec 2026</span>
    </div>
    <div style="display:flex;justify-content:space-between;font-size:14px;padding:7px 0;border-bottom:1px solid var(--kept-border);">
      <span>+1 stamp · Soho</span><span style="color:var(--kept-ink-muted);">19 Dec 2026</span>
    </div>
    <div style="display:flex;justify-content:space-between;font-size:14px;padding:7px 0 0;">
      <span>Joined card</span><span style="color:var(--kept-ink-muted);">12 Dec 2026</span>
    </div>
  </section>

  <div style="text-align:center;font-size:13px;color:var(--kept-ink-muted);margin-top:16px;">
    Alder &amp; Oat · 14 Berwick St, Soho · Powered by ${BRAND.name}
  </div>
`);

// =========================================================================
// 06 — RATING PAGE PHONE: RATING STEP (390 x 780 @2x)
// =========================================================================
const ratingStepHtml = wrapDoc("Rating Page — Step", `
  body { width: 390px; height: 780px; background: var(--kept-surface); padding: 28px 18px 24px; display: flex; flex-direction: column; justify-content: space-between; font-size: 16px; }
  .r-card { background: #fff; border: 1px solid var(--kept-border); border-radius: 26px; padding: 26px 22px; box-shadow: var(--kept-shadow-md); }
  .star-btn { height: 58px; border-radius: 14px; border: 1.5px solid var(--kept-border-strong); background: var(--kept-surface); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; }
  .star-on { background: var(--kept-green-soft); border-color: var(--kept-ink); color: var(--kept-ink); }
`, `
  <div style="text-align:center;">
    <div style="width:44px;height:44px;border-radius:13px;background:#E8D3AE;color:#3B2A20;font-weight:800;font-size:16px;display:flex;align-items:center;justify-content:center;margin:0 auto 10px;">AO</div>
    <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;">Alder &amp; Oat</div>
    <div style="font-size:14px;color:var(--kept-ink-muted);">Visit on 24 Dec 2026</div>
  </div>

  <main class="r-card">
    <h1 style="margin:0 0 8px;font-size:28px;line-height:32px;letter-spacing:-0.03em;">
      <span class="w-light">How was your visit,</span><br>
      <span class="w-heavy">Hannah?</span>
    </h1>
    <p style="margin:0 0 22px;font-size:16px;color:var(--kept-ink-muted);">Tap a score from 1 to 5.</p>

    <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-bottom:22px;">
      <div class="star-btn star-on"><span style="font-size:22px;line-height:22px;">★</span><span style="font-size:13px;font-weight:700;">1</span></div>
      <div class="star-btn star-on"><span style="font-size:22px;line-height:22px;">★</span><span style="font-size:13px;font-weight:700;">2</span></div>
      <div class="star-btn"><span style="font-size:22px;line-height:22px;color:var(--kept-ink-muted);">☆</span><span style="font-size:13px;font-weight:600;color:var(--kept-ink-muted);">3</span></div>
      <div class="star-btn"><span style="font-size:22px;line-height:22px;color:var(--kept-ink-muted);">☆</span><span style="font-size:13px;font-weight:600;color:var(--kept-ink-muted);">4</span></div>
      <div class="star-btn"><span style="font-size:22px;line-height:22px;color:var(--kept-ink-muted);">☆</span><span style="font-size:13px;font-weight:600;color:var(--kept-ink-muted);">5</span></div>
    </div>

    <label class="field-label" style="font-size:15px;">A note for the shop (optional)</label>
    <div class="input" style="min-height:96px;padding:12px 14px;color:var(--kept-ink);margin-bottom:20px;">
      Flat white was lukewarm today, though the staff were lovely.
    </div>

    <span class="btn btn-primary btn-lg" style="width:100%;">Send rating →</span>
    <p style="margin:14px 0 0;text-align:center;font-size:13px;color:var(--kept-ink-muted);line-height:19px;">
      Your rating is private and goes to the shop. You can also review the shop on Google.
    </p>
  </main>

  <footer style="text-align:center;font-size:13px;color:var(--kept-ink-muted);display:flex;align-items:center;justify-content:center;gap:8px;">
    ${BRAND.mark(true)} <span>${BRAND.name} · loyalty cards</span>
  </footer>
`);

// =========================================================================
// 07 — RATING PAGE PHONE: THANK-YOU (LOW SCORE 2/5 — EQUAL GOOGLE LINK) (390 x 780 @2x)
// =========================================================================
const ratingThanksLowHtml = wrapDoc("Rating Page — Thank You (2 of 5)", `
  body { width: 390px; height: 780px; background: var(--kept-surface); padding: 28px 18px 24px; display: flex; flex-direction: column; justify-content: space-between; font-size: 16px; }
  .r-card { background: #fff; border: 1px solid var(--kept-border); border-radius: 26px; padding: 26px 22px; box-shadow: var(--kept-shadow-md); }
`, `
  <div style="text-align:center;">
    <div style="width:44px;height:44px;border-radius:13px;background:#E8D3AE;color:#3B2A20;font-weight:800;font-size:16px;display:flex;align-items:center;justify-content:center;margin:0 auto 10px;">AO</div>
    <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;">Alder &amp; Oat</div>
    <div style="font-size:14px;color:var(--kept-ink-muted);">Visit on 24 Dec 2026</div>
  </div>

  <main class="r-card">
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;">
      <span class="badge badge-success">✓ Rating sent</span>
      <span class="badge badge-neutral">2 of 5 stars</span>
    </div>

    <h1 style="margin:0 0 10px;font-size:30px;line-height:34px;letter-spacing:-0.03em;">
      <span class="w-light">Thank you,</span> <span class="w-heavy">Hannah.</span>
    </h1>
    <p style="margin:0 0 22px;font-size:16px;line-height:24px;color:var(--kept-ink-muted);">
      You rated this visit <strong>2 of 5</strong>. The shop owner can read your note. It is not public.
    </p>

    <div style="border-top:1px solid var(--kept-border);padding-top:20px;">
      <div style="font-weight:800;font-size:17px;margin-bottom:6px;">Leave a Google review</div>
      <p style="margin:0 0 16px;font-size:15px;line-height:22px;color:var(--kept-ink-muted);">
        If you would like to share your experience publicly, you can post a review on Google.
      </p>
      <span class="btn btn-primary btn-lg" style="width:100%;">Open Google review →</span>
    </div>

    <div style="margin-top:16px;text-align:center;">
      <span style="font-size:14px;font-weight:600;color:var(--kept-ink-muted);text-decoration:underline;">Back to your card</span>
    </div>
  </main>

  <footer style="text-align:center;font-size:13px;color:var(--kept-ink-muted);display:flex;align-items:center;justify-content:center;gap:8px;">
    ${BRAND.mark(true)} <span>${BRAND.name} · loyalty cards</span>
  </footer>
`);

// =========================================================================
// 07b — RATING PAGE PHONE: THANK-YOU, SHOP WITH NO GOOGLE LINK (390 x 780 @2x)
// =========================================================================
const ratingThanksNoGoogleHtml = wrapDoc("Rating Page — Thank You (2 of 5, shop with no Google link)", `
  body { width: 390px; height: 780px; background: var(--kept-surface); padding: 28px 18px 24px; display: flex; flex-direction: column; justify-content: space-between; font-size: 16px; }
  .r-card { background: #fff; border: 1px solid var(--kept-border); border-radius: 26px; padding: 26px 22px; box-shadow: var(--kept-shadow-md); }
`, `
  <div style="text-align:center;">
    <div style="width:44px;height:44px;border-radius:13px;background:#E8D3AE;color:#3B2A20;font-weight:800;font-size:16px;display:flex;align-items:center;justify-content:center;margin:0 auto 10px;">AO</div>
    <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;">Alder &amp; Oat</div>
    <div style="font-size:14px;color:var(--kept-ink-muted);">Visit on 24 Dec 2026</div>
  </div>

  <main class="r-card">
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;">
      <span class="badge badge-success">✓ Rating sent</span>
      <span class="badge badge-neutral">2 of 5 stars</span>
    </div>

    <h1 style="margin:0 0 10px;font-size:30px;line-height:34px;letter-spacing:-0.03em;">
      <span class="w-light">Thank you,</span> <span class="w-heavy">Hannah.</span>
    </h1>
    <p style="margin:0;font-size:16px;line-height:24px;color:var(--kept-ink-muted);">
      You rated this visit <strong>2 of 5</strong>. The shop owner can read it. It is not public.
    </p>

    <div style="margin-top:16px;text-align:center;">
      <span style="font-size:14px;font-weight:600;color:var(--kept-ink-muted);text-decoration:underline;">Back to your card</span>
    </div>
  </main>

  <footer style="text-align:center;font-size:13px;color:var(--kept-ink-muted);display:flex;align-items:center;justify-content:center;gap:8px;">
    ${BRAND.mark(true)} <span>${BRAND.name} · loyalty cards</span>
  </footer>
`);


// =========================================================================
// 08 — PRICING DESKTOP (1440 x 1060)
// =========================================================================
const pricingDesktopHtml = wrapDoc("Pricing Desktop", `
  body { width: 1440px; background: #fff; }
  .wrap { max-width: 1160px; margin: 0 auto; padding: 0 32px; }
  .nav { height: 78px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--kept-border); padding: 0 140px; }
  .nav-links { display: flex; gap: 30px; font-size: 15px; font-weight: 600; color: var(--kept-ink-muted); }
  .p-grid { display: grid; grid-template-columns: 1.05fr 0.95fr; gap: 24px; max-width: 980px; margin: 36px auto 0; }
  .check-list { list-style: none; padding: 0; margin: 22px 0 0; display: grid; gap: 11px; font-size: 15px; }
  .check-list li { display: flex; align-items: center; gap: 10px; }
  .tick { width: 20px; height: 20px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 800; flex-shrink: 0; }
  .notes-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; max-width: 980px; margin: 32px auto 0; }
  .note-card { background: var(--kept-surface); border: 1px solid var(--kept-border); border-radius: 20px; padding: 22px; }
`, `
  <header class="nav">
    ${BRAND.wordmark()}
    <nav class="nav-links">
      <span>How it works</span>
      <span>Card types</span>
      <span style="color:var(--kept-ink);font-weight:700;">Pricing</span>
    </nav>
    <div style="display:flex;align-items:center;gap:14px;">
      <span style="font-size:15px;font-weight:600;">Sign in</span>
      <span class="btn btn-dark">Start free</span>
    </div>
  </header>

  <main class="wrap" style="padding-top:54px;padding-bottom:60px;">
    <div style="text-align:center;max-width:680px;margin:0 auto;">
      <div style="font-size:14px;font-weight:600;color:var(--kept-ink-muted);margin-bottom:10px;">Simple UK pricing · No card to start</div>
      <h1 style="margin:0 0 14px;font-size:52px;line-height:56px;letter-spacing:-0.035em;">
        <span class="w-heavy">100 visits free.</span><br><span class="w-light">Then £19 + VAT<br>a month.</span>
      </h1>
      <p style="margin:0 0 26px;font-size:17px;color:var(--kept-ink-muted);">
        Every shop starts free with all seven card types and no time limit. Upgrade to Unlimited when you need more visits.
      </p>
      <div style="display:inline-flex;background:var(--kept-surface);border:1px solid var(--kept-border);border-radius:999px;padding:4px;gap:4px;">
        <span style="background:var(--kept-ink);color:#fff;padding:10px 20px;border-radius:999px;font-size:14px;font-weight:700;">Monthly · £19 + VAT</span>
        <span style="color:var(--kept-ink);padding:10px 20px;border-radius:999px;font-size:14px;font-weight:600;">Yearly · £190 + VAT a year</span>
      </div>
    </div>

    <div class="p-grid">
      <article style="background:var(--kept-green);color:var(--kept-ink);border-radius:28px;padding:34px;display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div style="font-size:15px;font-weight:700;margin-bottom:8px;">Free</div>
          <div style="display:flex;align-items:baseline;gap:10px;margin-bottom:6px;">
            <span style="font-size:56px;font-weight:800;line-height:58px;letter-spacing:-0.03em;">£0</span>
            <span style="font-size:16px;font-weight:600;">for your first 100 visits</span>
          </div>
          <div style="font-size:15px;">No card needed. No time limit.</div>
          <ul class="check-list" style="grid-template-columns:1fr 1fr;gap:12px 16px;">
            <li><span class="tick" style="background:#111612;color:#fff;">✓</span>100 counter visits</li>
            <li><span class="tick" style="background:#111612;color:#fff;">✓</span>All 7 card types</li>
            <li><span class="tick" style="background:#111612;color:#fff;">✓</span>Unlimited customers</li>
            <li><span class="tick" style="background:#111612;color:#fff;">✓</span>Apple &amp; Google Wallet</li>
            <li><span class="tick" style="background:#111612;color:#fff;">✓</span>Printable A4 poster</li>
            <li><span class="tick" style="background:#111612;color:#fff;">✓</span>Messages, offers &amp; reviews</li>
          </ul>
          <div style="margin-top:16px;font-size:13px;color:#1b261c;">Includes Stamps, Spin to win, Points, Levels, Membership, Visit pack and Coupon.</div>
        </div>
        <div style="margin-top:26px;"><span class="btn btn-dark btn-lg" style="width:100%;">Start free →</span></div>
      </article>

      <article style="background:var(--kept-ink);color:#fff;border-radius:28px;padding:34px;display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div style="font-size:15px;font-weight:700;margin-bottom:8px;">Unlimited</div>
          <div style="display:flex;align-items:baseline;gap:10px;margin-bottom:6px;">
            <span style="font-size:56px;font-weight:800;line-height:58px;letter-spacing:-0.03em;">£19</span>
            <span style="font-size:16px;color:var(--kept-muted-on-dark);">+ VAT a month</span>
          </div>
          <div style="font-size:15px;color:var(--kept-muted-on-dark);">Or £190 + VAT a year.</div>
          <ul class="check-list">
            <li><span class="tick" style="background:#78D64B;color:#111612;">✓</span>Everything in Free, with no visit limit</li>
            <li><span class="tick" style="background:#78D64B;color:#111612;">✓</span>Your counter never pauses</li>
            <li><span class="tick" style="background:#78D64B;color:#111612;">✓</span>Keep every customer card you collect</li>
            <li><span class="tick" style="background:#78D64B;color:#111612;">✓</span>Cancel any time from Plan &amp; billing</li>
          </ul>
        </div>
        <div style="margin-top:26px;"><span class="btn btn-primary btn-lg" style="width:100%;">Start free, upgrade later →</span></div>
      </article>
    </div>

    <section class="notes-3">
      <div class="note-card">
        <div style="font-weight:800;font-size:16px;margin-bottom:6px;">What counts as a visit</div>
        <div style="font-size:14px;line-height:21px;color:var(--kept-ink-muted);">One staff visit is one visit on the meter, on every card type. A join, a reward or a gift stamp does not use it.</div>
      </div>
      <div class="note-card">
        <div style="font-weight:800;font-size:16px;margin-bottom:6px;">When 100 visits run out</div>
        <div style="font-size:14px;line-height:21px;color:var(--kept-ink-muted);">The counter pauses at 100. Every card, stamp and reward stays. Subscribe and the counter opens again.</div>
      </div>
      <div class="note-card">
        <div style="font-weight:800;font-size:16px;margin-bottom:6px;">Cancel any time</div>
        <div style="font-size:14px;line-height:21px;color:var(--kept-ink-muted);">Cancel from Plan &amp; billing. You keep Unlimited until the end of your paid month or year, and it does not renew.</div>
      </div>
    </section>
    <p style="max-width:980px;margin:18px auto 0;text-align:center;font-size:14px;color:var(--kept-ink-muted);">Prices are for Unlimited. At 20% VAT, that&rsquo;s £22.80 a month or £228 a year.</p>
  </main>
`);

// =========================================================================
// 09 — PRICING PHONE (390 x 1260 @2x)
// =========================================================================
const pricingPhoneHtml = wrapDoc("Pricing Phone", `
  body { width: 390px; background: #fff; font-size: 16px; }
  .p-nav { height: 60px; padding: 0 18px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--kept-border); }
  .p-body { padding: 28px 18px 40px; }
  .check-list { list-style: none; padding: 0; margin: 18px 0 0; display: grid; gap: 10px; font-size: 15px; }
  .check-list li { display: flex; align-items: center; gap: 10px; }
  .tick { width: 20px; height: 20px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 800; flex-shrink: 0; }
`, `
  <header class="p-nav">
    ${BRAND.wordmark(true)}
    <span class="btn btn-dark" style="min-height:44px;padding:0 16px;font-size:14px;">Start free</span>
  </header>

  <main class="p-body">
    <div style="font-size:14px;font-weight:600;color:var(--kept-ink-muted);margin-bottom:8px;">Simple UK pricing · No card to start</div>
    <h1 style="margin:0 0 12px;font-size:36px;line-height:40px;letter-spacing:-0.03em;">
      <span class="w-heavy">100 visits free.</span><br>
      <span class="w-light">Then £19 + VAT<br>a month.</span>
    </h1>
    <p style="margin:0 0 22px;font-size:16px;color:var(--kept-ink-muted);">All seven card types included from day one, with no time limit.</p>

    <div style="display:grid;grid-template-columns:1fr 1fr;background:var(--kept-surface);border:1px solid var(--kept-border);border-radius:999px;padding:4px;margin-bottom:20px;text-align:center;">
      <span style="background:var(--kept-ink);color:#fff;padding:8px 6px;border-radius:999px;font-size:14px;line-height:20px;font-weight:700;display:flex;flex-direction:column;justify-content:center;">Monthly<span style="font-weight:600;">£19 + VAT a month</span></span>
      <span style="color:var(--kept-ink);padding:8px 6px;border-radius:999px;font-size:14px;line-height:20px;font-weight:600;display:flex;flex-direction:column;justify-content:center;">Yearly<span>£190 + VAT a year</span></span>
    </div>

    <article style="background:var(--kept-green);color:var(--kept-ink);border-radius:24px;padding:24px;margin-bottom:16px;">
      <div style="font-size:15px;font-weight:700;margin-bottom:6px;">Free</div>
      <div style="font-size:46px;font-weight:800;line-height:48px;margin-bottom:6px;">£0</div>
      <div style="font-size:15px;">Your first 100 counter visits. No card needed.</div>
      <ul class="check-list">
        <li><span class="tick" style="background:#111612;color:#fff;">✓</span>All 7 card types (Stamps, Points, Levels &amp; more)</li>
        <li><span class="tick" style="background:#111612;color:#fff;">✓</span>Unlimited customers &amp; Apple/Google Wallet</li>
        <li><span class="tick" style="background:#111612;color:#fff;">✓</span>Printable counter poster, offers &amp; reviews</li>
      </ul>
      <div style="margin-top:22px;"><span class="btn btn-dark btn-lg" style="width:100%;">Start free →</span></div>
    </article>

    <article style="background:var(--kept-ink);color:#fff;border-radius:24px;padding:24px;margin-bottom:16px;">
      <div style="font-size:15px;font-weight:700;margin-bottom:6px;">Unlimited</div>
      <div style="display:flex;align-items:baseline;gap:8px;margin-bottom:4px;">
        <span style="font-size:46px;font-weight:800;line-height:48px;">£19</span>
        <span style="font-size:15px;color:var(--kept-muted-on-dark);">+ VAT / month</span>
      </div>
      <div style="font-size:14px;color:var(--kept-muted-on-dark);">Or £190 + VAT a year.</div>
      <ul class="check-list">
        <li><span class="tick" style="background:#78D64B;color:#111612;">✓</span>No visit limit — counter never pauses</li>
        <li><span class="tick" style="background:#78D64B;color:#111612;">✓</span>Keep every customer card you collect</li>
        <li><span class="tick" style="background:#78D64B;color:#111612;">✓</span>Cancel any time from Plan &amp; billing</li>
      </ul>
      <div style="margin-top:22px;"><span class="btn btn-primary btn-lg" style="width:100%;">Start free, upgrade later →</span></div>
    </article>

    <div style="background:var(--kept-surface);border:1px solid var(--kept-border);border-radius:18px;padding:18px;font-size:14px;line-height:21px;color:var(--kept-ink-muted);">
      <strong style="color:var(--kept-ink);">When 100 visits run out:</strong> the counter pauses, and every card, stamp and reward stays until you subscribe.
    </div>
    <p style="margin:14px 4px 0;font-size:14px;line-height:20px;color:var(--kept-ink-muted);">At 20% VAT, that&rsquo;s £22.80 a month or £228 a year.</p>
  </main>
`);

const files = [
  { name: "00-shared-pieces", html: sharedHtml, width: 1440, height: 1654, scale: 1 },
  { name: "01-signup-desktop", html: signupDesktopHtml, width: 1440, height: 860, scale: 1 },
  { name: "02-signup-phone", html: signupPhoneHtml, width: 390, height: 844, scale: 2 },
  { name: "03-setup-checklist", html: setupChecklistHtml, width: 1440, height: 840, scale: 1 },
  { name: "04-signup-states", html: signupStatesHtml, width: 1440, height: 680, scale: 1 },
  { name: "05-customer-card-phone", html: customerCardPhoneHtml, width: 390, height: 1030, scale: 2 },
  { name: "06-rating-phone-step", html: ratingStepHtml, width: 390, height: 780, scale: 2 },
  { name: "07-rating-phone-thanks-low", html: ratingThanksLowHtml, width: 390, height: 780, scale: 2 },
  { name: "07b-rating-phone-thanks-no-google", html: ratingThanksNoGoogleHtml, width: 390, height: 780, scale: 2 },
  { name: "08-pricing-desktop", html: pricingDesktopHtml, width: 1440, height: 1190, scale: 1 },
  { name: "09-pricing-phone", html: pricingPhoneHtml, width: 390, height: 1340, scale: 2 },
];

const jobs = [];
for (const f of files) {
  const htmlPath = path.join(HTML_DIR, f.name + ".html");
  const pngPath = path.join(PNG_DIR, f.name + ".png");
  fs.writeFileSync(htmlPath, f.html);
  jobs.push({ html: htmlPath, png: pngPath, width: f.width, height: f.height, scale: f.scale });
}
fs.writeFileSync("/workspace/kept-design/mockups/jobs-stage1.json", JSON.stringify(jobs, null, 2));
console.log("Generated", files.length, "Stage 1 HTML mockups");
