p="gen-counter.mjs"; s=open(p).read()
marker = "  return '<section class=\"panel\" style=\"padding:22px;display:flex;flex-direction:column;\">' +"
old_start = s.index(marker)
old_end = s.index("}\n\nfunction dots")
new = """  return '<section class="panel" style="padding:22px;display:flex;flex-direction:column;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;"><h2 style="margin:0;font-size:24px;letter-spacing:-0.02em;white-space:nowrap;"><span class="w-light">Scan or</span> <span class="w-heavy">key in</span></h2>'+scan+'</div>' +
    '<div style="display:grid;grid-template-columns:minmax(0,1fr) 228px;gap:20px;align-items:start;"><div style="display:grid;gap:16px;">' +
    '<div><div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:6px;white-space:nowrap;"><span class="lbl">Member code</span><span class="hint">On their card</span></div><div class="field" style="'+(member ? '' : 'color:var(--kept-ink-muted);font-size:18px;letter-spacing:0;font-family:var(--kept-font-sans);')+'">'+(member || 'e.g. K4M8TA')+'</div></div>' +
    '<div><div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:6px;white-space:nowrap;"><span class="lbl">6-digit code</span><span class="hint">'+code.length+'/6 · every 20s</span></div>'+slots(code, st === "error")+errLine+'</div>' +
    '<div style="margin-top:4px;">'+primary+'</div></div>' +
    '<div><div style="display:flex;justify-content:space-between;margin-bottom:6px;"><span class="lbl">Keypad</span><span class="hint">6 digits</span></div>'+keypad()+'</div></div>' + note + '</section>';
"""
s = s[:old_start] + new + s[old_end:]
s = s.replace(".slot { height: 60px;", ".slot { height: 60px; min-width: 0;")
anchor = "function memberCard(n, { ready = false, phone = false } = {}) {"
compact = anchor + """
  return '<div style="background:'+S.bg+';color:'+S.fg+';border-radius:20px;padding:'+(phone ? 16 : 18)+'px;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;"><div style="display:flex;align-items:center;gap:10px;min-width:0;"><span style="width:30px;height:30px;border-radius:8px;background:'+S.ac+';color:'+S.bg+';display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;flex-shrink:0;">AO</span><div><div style="font-weight:700;font-size:16px;">Alder &amp; Oat</div><div style="font-size:14px;color:'+S.mut+';">Stamps card</div></div></div><span style="font-family:var(--kept-font-mono);font-size:15px;border:1.5px solid rgba(255,255,255,0.3);border-radius:99px;padding:4px 10px;">K4M8TA</span></div>' +
    '<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:10px;margin-top:12px;"><div><div style="font-size:14px;color:'+S.mut+';">Member</div><div style="font-size:'+(phone ? 26 : 28)+'px;font-weight:800;letter-spacing:-0.02em;white-space:nowrap;">Hannah Patel</div></div><div style="text-align:right;"><div><span style="font-size:'+(phone ? 36 : 40)+'px;font-weight:800;line-height:1;">'+n+'</span><span style="font-size:16px;color:'+S.mut+';"> / 8</span></div><div style="font-size:15px;font-weight:700;color:'+S.ac+';white-space:nowrap;">'+(ready ? 'Reward ready' : (8-n)+' to go')+'</div></div></div>' +
    '<div style="margin-top:12px;">'+dots(n)+'</div><div style="margin-top:10px;font-size:16px;"><span style="color:'+S.mut+';">Reward · </span>Free flat white</div></div>';
"""
assert anchor in s
s = s.replace(anchor, compact, 1)
open(p,"w").write(s)
print("ok")
