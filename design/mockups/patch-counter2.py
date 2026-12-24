p="gen-counter.mjs"; s=open(p).read()
def rep(a,b):
    global s
    assert a in s, a[:60]
    s=s.replace(a,b)
# error: duplicate inline message -> short line
rep("""'<span>That code is wrong or expired. Ask the member to refresh it.</span>""", """'<span>Check the code and try again.</span>'""")
# collapsed entry for result states on phone
anchor = "function phoneView(st) {"
fn = '''function collapsedEntry(st) {
  const retry = st === "error";
  const label = retry ? "Try again with a fresh code" : "Next customer";
  return '<section class="panel" style="padding:16px;"><div class="cbtn" style="background:var(--kept-ink);color:#fff;">'+label+'</div>' +
    '<div style="display:flex;justify-content:space-between;gap:10px;margin-top:12px;font-size:15px;line-height:21px;"><span style="color:var(--kept-ink-muted);">Last card: <span style="font-family:var(--kept-font-mono);color:var(--kept-ink);">K4M8TA</span> · code '+(retry ? '481203' : '729154')+'</span></div>' +
    '<div class="cbtn" style="margin-top:12px;background:#fff;border:1.5px solid var(--kept-border-strong);font-size:16px;">'+I.cam+(retry ? 'Scan card QR instead' : 'Scan next card QR')+'</div></section>';
}

'''
rep(anchor, fn + anchor)
rep('''(showResultFirst ? result(st, true) + '<div style="margin-top:12px;">'+entry(st, true)+'</div>' :''', '''(showResultFirst ? result(st, true) + '<div style="margin-top:12px;">'+collapsedEntry(st)+'</div>' :''')
# spinner nowrap
rep("""'+I.spin+'Checking the code…</div>'""", """white-space:nowrap;">'+I.spin+'Checking…</div>'""")
open(p,"w").write(s)
print("ok")
