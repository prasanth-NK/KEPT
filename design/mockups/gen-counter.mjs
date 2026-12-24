import { BRAND } from "./brand.mjs";
import { doc, card, save, jobs, SHOPS } from "./s2-lib.mjs";
import fs from "node:fs";

const S = SHOPS.alder;
const I = {
  cam: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1-1.6h6.6l1 1.6h1.2A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5Z"/><circle cx="12" cy="12.5" r="3.2"/></svg>',
  check: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7"/></svg>',
  alert: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.2"/></svg>',
  clock: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  star: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
  undo: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
  spin: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9" /></svg>',
};

const css = [
  '.lbl { font-size: 15px; font-weight: 700; color: var(--kept-ink); }',
  '.hint { font-size: 14px; color: var(--kept-ink-muted); }',
  '.field { height: 60px; border-radius: 14px; border: 1.5px solid var(--kept-border-strong); background: #fff; display: flex; align-items: center; padding: 0 18px; font-family: var(--kept-font-mono); font-size: 26px; font-weight: 500; letter-spacing: 0.12em; color: var(--kept-ink); }',
  '.slot { height: 60px; min-width: 0; border-radius: 12px; border: 1.5px solid var(--kept-border-strong); background: #fff; display: flex; align-items: center; justify-content: center; font-family: var(--kept-font-mono); font-size: 28px; font-weight: 500; }',
  '.key { height: 56px; border-radius: 14px; border: 1.5px solid var(--kept-border); background: var(--kept-surface); display: flex; align-items: center; justify-content: center; font-family: var(--kept-font-mono); font-size: 24px; font-weight: 500; }',
  '.key-alt { background: #fff; font-family: var(--kept-font-sans); font-size: 16px; font-weight: 700; }',
  '.cbtn { min-height: 56px; border-radius: 999px; display: flex; align-items: center; justify-content: center; gap: 10px; font-size: 18px; font-weight: 800; padding: 0 24px; }',
  '.panel { background: #fff; border: 1px solid var(--kept-border); border-radius: 22px; }',
  '.tag { display: inline-flex; align-items: center; min-height: 28px; padding: 0 10px; border-radius: 99px; background: var(--kept-surface); font-size: 13px; font-weight: 700; color: var(--kept-ink-muted); }',
].join("\n");

function nav(phone) {
  if (phone) return '<header style="height:60px;padding:0 16px;background:#fff;border-bottom:1px solid var(--kept-border);display:flex;align-items:center;justify-content:space-between;"><div style="display:flex;align-items:center;gap:10px;font-weight:800;font-size:17px;">'+BRAND.mark(true)+'Alder &amp; Oat</div><div style="display:flex;gap:8px;align-items:center;"><span style="min-height:44px;display:inline-flex;align-items:center;padding:0 14px;border-radius:99px;background:var(--kept-green);font-weight:700;font-size:15px;">Counter</span><span style="min-height:44px;display:inline-flex;align-items:center;padding:0 14px;border-radius:99px;background:var(--kept-surface);border:1px solid var(--kept-border);font-weight:700;font-size:15px;">Menu</span></div></header>';
  const item = (t, on) => '<span style="min-height:44px;display:inline-flex;align-items:center;padding:0 18px;border-radius:99px;font-size:15px;font-weight:700;'+(on ? 'background:var(--kept-green);color:var(--kept-ink);' : 'color:var(--kept-ink-muted);')+'">'+t+'</span>';
  return '<header style="height:68px;padding:0 28px;background:#fff;border-bottom:1px solid var(--kept-border);display:flex;align-items:center;justify-content:space-between;"><div style="display:flex;align-items:center;gap:12px;font-weight:800;font-size:17px;">'+BRAND.mark(true)+'Alder &amp; Oat <span class="tag">Counter · example shop</span></div><nav style="display:flex;gap:4px;">'+item("Counter", true)+item("Dashboard")+item("Customers")+'<span style="min-height:44px;display:inline-flex;align-items:center;padding:0 16px;border-radius:99px;font-size:15px;font-weight:700;color:var(--kept-ink-muted);">More ▾</span></nav><span style="font-size:15px;color:var(--kept-ink-muted);font-weight:600;">Maya · Soho</span></header>';
}

function slots(code, err) {
  return '<div style="display:grid;grid-template-columns:repeat(6,1fr);gap:8px;">' + Array.from({ length: 6 }, (_, i) => {
    const d = code[i] || "";
    const active = !d && i === code.length && !err;
    const st = err ? 'border-color:#B42318;background:#FEF3F2;' : d ? '' : active ? 'border-color:var(--kept-ink);border-width:2px;' : 'background:var(--kept-surface);';
    return '<div class="slot" style="'+st+'">'+d+'</div>';
  }).join("") + '</div>';
}

function keypad() {
  const k = ["1","2","3","4","5","6","7","8","9"];
  return '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">' + k.map(n => '<div class="key">'+n+'</div>').join("") + '<div class="key key-alt">Clear</div><div class="key">0</div><div class="key key-alt" aria-label="Delete">⌫</div></div>';
}

// Left/entry area. st: ready | found | added | reward | empty | loading | error
function entry(st, phone) {
  const filled = ["found","added","reward","loading"].includes(st);
  const member = st === "error" ? "K4M8TA" : filled ? "K4M8TA" : "";
  const code = st === "error" ? "481203" : filled ? "729154" : "";
  const primary = st === "loading"
    ? '<div class="cbtn" style="background:var(--kept-green);color:var(--kept-ink);opacity:0.85;white-space:nowrap;">'+I.spin+'Checking…</div>'
    : (st === "added" || st === "reward" || st === "found")
    ? '<div class="cbtn" style="'+(st === "reward" ? 'background:#fff;border:1.5px solid var(--kept-border-strong);color:var(--kept-ink);' : 'background:var(--kept-ink);color:#fff;')+'">Next customer</div>'
    : '<div class="cbtn" style="background:var(--kept-green);color:var(--kept-ink);">Add stamp</div>';
  const scan = '<div class="cbtn" style="background:#fff;border:1.5px solid var(--kept-border-strong);font-size:16px;min-height:56px;">'+I.cam+'Scan card</div>';
  const errLine = st === "error" ? '<div style="display:flex;gap:8px;align-items:flex-start;margin-top:8px;color:#B42318;font-size:15px;font-weight:600;line-height:21px;">'+I.alert+'<span>Check the code and try again.</span></div>' : '';
  const fields = '<div style="display:grid;grid-template-columns:'+(phone ? '1fr' : '1fr 1.25fr')+';gap:'+(phone ? 12 : 16)+'px;">' +
    '<div><div style="display:flex;justify-content:space-between;margin-bottom:6px;"><span class="lbl">Member code</span><span class="hint">On their card</span></div><div class="field" style="'+(member ? '' : 'color:var(--kept-ink-muted);font-size:18px;letter-spacing:0;font-family:var(--kept-font-sans);')+'">'+(member || 'e.g. K4M8TA')+'</div></div>' +
    '<div><div style="display:flex;justify-content:space-between;margin-bottom:6px;"><span class="lbl">6-digit code</span><span class="hint">'+code.length+'/6 · changes every 20s</span></div>'+slots(code, st === "error")+errLine+'</div></div>';
  const note = '<p style="margin:12px 0 0;font-size:14px;line-height:20px;color:var(--kept-ink-muted);">One visit per card every 3 hours. A code works once.</p>';
  if (phone) {
    return '<section class="panel" style="padding:16px;">' + fields + '<div style="margin-top:12px;">'+keypad()+'</div><div style="display:grid;gap:10px;margin-top:12px;">'+primary+scan+'</div>'+note+'</section>';
  }
  return '<section class="panel" style="padding:22px;display:flex;flex-direction:column;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;"><h2 style="margin:0;font-size:24px;letter-spacing:-0.02em;white-space:nowrap;"><span class="w-light">Scan or</span> <span class="w-heavy">key in</span></h2>'+scan+'</div>' +
    '<div style="display:grid;grid-template-columns:minmax(0,1fr) 228px;gap:20px;align-items:start;"><div style="display:grid;gap:16px;">' +
    '<div><div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:6px;white-space:nowrap;"><span class="lbl">Member code</span><span class="hint">On their card</span></div><div class="field" style="'+(member ? '' : 'color:var(--kept-ink-muted);font-size:18px;letter-spacing:0;font-family:var(--kept-font-sans);')+'">'+(member || 'e.g. K4M8TA')+'</div></div>' +
    '<div><div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:6px;white-space:nowrap;"><span class="lbl">6-digit code</span><span class="hint">'+code.length+'/6 · every 20s</span></div>'+slots(code, st === "error")+errLine+'</div>' +
    '<div style="margin-top:4px;">'+primary+'</div></div>' +
    '<div><div style="display:flex;justify-content:space-between;margin-bottom:6px;"><span class="lbl">Keypad</span><span class="hint">6 digits</span></div>'+keypad()+'</div></div>' + note + '</section>';
}

function dots(n, total = 8) {
  return '<div style="display:flex;gap:8px;flex-wrap:wrap;">' + Array.from({ length: total }, (_, i) => '<span style="width:26px;height:26px;border-radius:99px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;'+(i < n ? 'background:'+S.ac+';color:'+S.bg+';' : i === total-1 ? 'border:1.5px dashed '+S.ac+';color:'+S.ac+';' : 'border:1.5px solid rgba(255,255,255,0.3);color:'+S.mut+';')+'">'+(i < n ? '✓' : i === total-1 ? '★' : i+1)+'</span>').join("") + '</div>';
}

function memberCard(n, { ready = false, phone = false, compact = false } = {}) {
  return '<div style="background:'+S.bg+';color:'+S.fg+';border-radius:20px;padding:'+(phone ? 16 : compact ? 14 : 18)+'px;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;"><div style="display:flex;align-items:center;gap:10px;min-width:0;"><span style="width:30px;height:30px;border-radius:8px;background:'+S.ac+';color:'+S.bg+';display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;flex-shrink:0;">AO</span><div><div style="font-weight:700;font-size:16px;">Alder &amp; Oat</div><div style="font-size:14px;color:'+S.mut+';">Stamps card</div></div></div><span style="font-family:var(--kept-font-mono);font-size:15px;border:1.5px solid rgba(255,255,255,0.3);border-radius:99px;padding:4px 10px;">K4M8TA</span></div>' +
    '<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:10px;margin-top:'+(compact ? 8 : 12)+'px;"><div><div style="font-size:14px;color:'+S.mut+';">Member</div><div style="font-size:'+(phone ? 26 : 28)+'px;font-weight:800;letter-spacing:-0.02em;white-space:nowrap;">Hannah Patel</div></div><div style="text-align:right;"><div><span style="font-size:'+(phone ? 36 : 40)+'px;font-weight:800;line-height:1;">'+n+'</span><span style="font-size:16px;color:'+S.mut+';"> / 8</span></div><div style="font-size:15px;font-weight:700;color:'+S.ac+';white-space:nowrap;">'+(ready ? 'Reward ready' : (8-n)+' to go')+'</div></div></div>' +
    '<div style="margin-top:'+(compact ? 8 : 12)+'px;">'+dots(n)+'</div><div style="margin-top:'+(compact ? 8 : 10)+'px;font-size:16px;"><span style="color:'+S.mut+';">Reward · </span>Free flat white</div></div>';

  return '<div style="background:'+S.bg+';color:'+S.fg+';border-radius:20px;padding:'+(phone ? 16 : 20)+'px;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;"><div style="display:flex;align-items:center;gap:10px;"><span style="width:30px;height:30px;border-radius:8px;background:'+S.ac+';color:'+S.bg+';display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;">AO</span><span style="font-weight:700;font-size:16px;">Alder &amp; Oat</span></div><span style="font-size:14px;color:'+S.mut+';font-weight:600;">Stamps card</span></div>' +
    '<div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:14px;"><div><div style="font-size:14px;color:'+S.mut+';">Member</div><div style="font-size:'+(phone ? 26 : 30)+'px;font-weight:800;letter-spacing:-0.02em;">Hannah Patel</div></div><span style="font-family:var(--kept-font-mono);font-size:15px;border:1.5px solid rgba(255,255,255,0.3);border-radius:99px;padding:4px 10px;">K4M8TA</span></div>' +
    '<div style="display:flex;align-items:baseline;justify-content:space-between;margin:12px 0;"><div><span style="font-size:'+(phone ? 40 : 48)+'px;font-weight:800;line-height:1;">'+n+'</span><span style="font-size:17px;color:'+S.mut+';"> of 8 stamps</span></div><span style="font-size:16px;font-weight:700;color:'+S.ac+';">'+(ready ? 'Reward ready' : (8-n)+' to go')+'</span></div>' +
    dots(n) + '<div style="margin-top:12px;font-size:16px;"><span style="color:'+S.mut+';">Reward · </span>Free flat white</div></div>';
}

function banner(kind, text, sub) {
  const map = {
    ok: ['#EAF5E4', '#1F5A12', '#2F6B1E', I.check],
    err: ['#FEF3F2', '#B42318', '#912018', I.alert],
    info: ['#F4F5F1', '#111612', '#3D433E', I.clock],
    reward: ['#F3E8D6', '#3B2A20', '#3B2A20', I.star],
  }[kind];
  return '<div style="display:flex;gap:12px;align-items:flex-start;background:'+map[0]+';color:'+map[2]+';border-radius:16px;padding:14px 16px;"><span style="color:'+map[1]+';display:inline-flex;margin-top:1px;">'+map[3]+'</span><div><div style="font-size:17px;font-weight:800;line-height:23px;">'+text+'</div>'+(sub ? '<div style="font-size:15px;line-height:21px;margin-top:2px;">'+sub+'</div>' : '')+'</div></div>';
}

function result(st, phone) {
  const head = (status) => '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;"><h2 style="margin:0;font-size:20px;font-weight:800;">Current card</h2><span class="tag">'+status+' · example data</span></div>';
  let body = "";
  if (st === "ready" || st === "loading") {
    body = head(st === "loading" ? "Checking" : "Waiting") +
      '<div style="border:1.5px dashed var(--kept-border-strong);border-radius:20px;padding:'+(phone ? 20 : 28)+'px;text-align:center;background:var(--kept-surface);">' +
      '<div style="display:flex;justify-content:center;margin-bottom:12px;opacity:'+(st === "loading" ? 0.6 : 1)+';">'+card("alder", { stamps: 0, w: phone ? 250 : 280, scale: 0.85 })+'</div>' +
      '<div style="font-size:19px;font-weight:800;">'+(st === "loading" ? 'Checking the code…' : 'Waiting for the next card')+'</div>' +
      '<div style="font-size:15px;color:var(--kept-ink-muted);margin-top:4px;">The customer’s card appears here.</div></div>';
  } else if (st === "empty") {
    body = head("No cards yet") +
      '<div style="border:1.5px dashed var(--kept-border-strong);border-radius:20px;padding:28px 22px;background:var(--kept-surface);text-align:center;">' +
      '<div style="font-size:22px;font-weight:800;margin-bottom:6px;">No customer cards yet</div>' +
      '<p style="margin:0 0 16px;font-size:16px;line-height:23px;color:var(--kept-ink-muted);">When a customer joins from your poster, their card can be stamped here.</p>' +
      '<div class="cbtn" style="background:var(--kept-ink);color:#fff;display:inline-flex;">Print poster</div></div>';
  } else if (st === "error") {
    body = head("Not stamped") + memberCard(3, { phone }) + '<div style="margin-top:14px;">'+banner("err", "That code is wrong or expired.", "Ask the member to refresh the code on their card, then try again. No stamp was added.")+'</div>';
  } else if (st === "found") {
    body = head("Card found") + memberCard(3, { phone }) + '<div style="margin-top:14px;">'+banner("info", "This card had a visit in the last 3 hours.", "No stamp was added. Try again later.")+'</div>';
  } else if (st === "added") {
    body = head("Stamped") + memberCard(4, { phone }) + '<div style="margin-top:14px;">'+banner("ok", "4 of 8 stamps.", "Stamp added for Hannah.")+'</div>' +
      '<div style="margin-top:12px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 12px;border:1.5px solid var(--kept-border);border-radius:16px;padding:10px 10px 10px 16px;"><span style="font-size:15px;line-height:21px;'+(phone ? 'flex-basis:100%;' : '')+'">Wrong card? You can undo this visit for 10 minutes.</span><span class="cbtn" style="min-height:56px;background:#fff;border:1.5px solid #B42318;color:#B42318;font-size:16px;flex-shrink:0;">'+I.undo+'Undo visit · 9:58</span></div>';
  } else if (st === "reward") {
    body = head("Stamped") + memberCard(8, { ready: true, phone, compact: !phone }) + '<div style="margin-top:'+(phone ? 14 : 10)+'px;">'+banner("reward", "Reward ready. Hand it over, then redeem it.", "Free flat white for Hannah.")+'</div>' +
      '<div class="cbtn" style="margin-top:'+(phone ? 12 : 10)+'px;background:var(--kept-green);color:var(--kept-ink);white-space:nowrap;">'+(phone ? 'Redeem and restart card' : 'Redeem reward and restart the card')+'</div>' +
      '<div style="margin-top:12px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;border:1.5px solid var(--kept-border);border-radius:16px;padding:'+(phone ? '10px 10px 10px 16px' : '8px 8px 8px 14px')+';">'+(phone ? '<span style="font-size:15px;line-height:21px;flex-basis:100%;">Wrong card? You can undo this visit for 10 minutes.</span>' : '<span style="font-size:15px;line-height:20px;white-space:nowrap;">Wrong card? Undo within 10 minutes.</span>')+'<span class="cbtn" style="min-height:56px;background:#fff;border:1.5px solid #B42318;color:#B42318;font-size:16px;flex-shrink:0;">'+I.undo+'Undo visit · 9:51</span></div>';
  }
  return '<section class="panel" style="padding:'+(phone ? 16 : st === "reward" ? 18 : 22)+'px;">'+body+'</section>';
}

const TITLE = { ready: "Add a stamp", found: "Add a stamp", added: "Add a stamp", reward: "Add a stamp", empty: "Add a stamp", loading: "Add a stamp", error: "Add a stamp" };

function tablet(st) {
  return doc("Counter tablet " + st, css + '\nbody { width: 1024px; height: 768px; background: var(--kept-surface); overflow: hidden; }',
    nav(false) + '<main style="padding:20px 24px;"><div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:16px;"><div><h1 style="margin:0;font-size:32px;line-height:36px;letter-spacing:-0.03em;"><span class="w-light">Add a</span> <span class="w-heavy">stamp</span></h1><p style="margin:4px 0 0;font-size:16px;color:var(--kept-ink-muted);">Key in the member code and 6-digit code, or scan the QR on their card page.</p></div><div style="display:flex;gap:10px;"><span style="background:#fff;border:1px solid var(--kept-border);border-radius:14px;padding:8px 14px;font-size:15px;"><strong>Today</strong> · '+(st === "empty" ? '0 visits' : '23 visits')+' · example data</span></div></div>' +
    '<div style="display:grid;grid-template-columns:1.12fr 0.88fr;gap:18px;align-items:start;"><div>'+entry(st, false)+'</div><div>'+result(st, false)+'</div></div></main>');
}

function collapsedEntry(st) {
  const retry = st === "error";
  const label = retry ? "Try again with a fresh code" : "Next customer";
  return '<section class="panel" style="padding:16px;"><div class="cbtn" style="'+(st === "reward" ? 'background:#fff;border:1.5px solid var(--kept-border-strong);color:var(--kept-ink);' : 'background:var(--kept-ink);color:#fff;')+'">'+label+'</div>' +
    '<div style="display:flex;justify-content:space-between;gap:10px;margin-top:12px;font-size:15px;line-height:21px;"><span style="color:var(--kept-ink-muted);">Last card: <span style="font-family:var(--kept-font-mono);color:var(--kept-ink);">K4M8TA</span> · code '+(retry ? '481203' : '729154')+'</span></div>' +
    '<div class="cbtn" style="margin-top:12px;background:#fff;border:1.5px solid var(--kept-border-strong);font-size:16px;">'+I.cam+(retry ? 'Scan card instead' : 'Scan next card')+'</div></section>';
}

function phoneView(st) {
  const showResultFirst = ["added","reward","found","error"].includes(st);
  return doc("Counter phone " + st, css + '\nbody { width: 390px; background: var(--kept-surface); }',
    nav(true) + '<main style="padding:16px 14px 20px;"><h1 style="margin:0 0 2px;font-size:28px;line-height:32px;letter-spacing:-0.03em;"><span class="w-light">Add a</span> <span class="w-heavy">stamp</span></h1><p style="margin:0 0 12px;font-size:15px;line-height:21px;color:var(--kept-ink-muted);">Key in the member code and 6-digit code, or scan the QR.</p>' +
    (showResultFirst ? result(st, true) + '<div style="margin-top:12px;">'+collapsedEntry(st)+'</div>' : entry(st, true) + '<div style="margin-top:12px;">'+result(st, true)+'</div>') + '</main>');
}

const states = ["ready", "found", "added", "reward", "empty", "loading", "error"];
const names = [];
states.forEach((st, i) => {
  const a = "2" + i + "-counter-tablet-" + st, b = "3" + i + "-counter-phone-" + st;
  save(a, tablet(st), 1024, 768, 1); names.push(a);
  save(b, phoneView(st), 390, 1500, 2); names.push(b);
});
fs.writeFileSync("/workspace/kept-design/mockups/jobs-counter.json", JSON.stringify(jobs, null, 2));
console.log(names.join(" "));
