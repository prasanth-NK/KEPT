p="gen-dashboard.mjs"; s=open(p).read()
def rep(a,b):
    global s
    assert a in s, a[:60]
    s=s.replace(a,b)
rep("Busiest day: 23 on 23 Dec", "Peak: 23 visits today")
rep("""align-items:start;"><div style="display:grid;gap:16px;">'+joinQr(false)+preview(false)""", """align-items:stretch;"><div style="display:grid;gap:16px;grid-template-rows:auto 1fr;">'+joinQr(false)+preview(false)""")
rep("""function manage(phone) {
  return '<section class="panel" style="padding:'""", """function manage(phone) {
  return '<section class="panel" style="height:100%;box-sizing:border-box;padding:'""")
open(p,"w").write(s)
p="gen-counter.mjs"; s=open(p).read()
old = """'<div style="margin-top:12px;display:flex;align-items:center;justify-content:space-between;gap:12px;border:1.5px solid var(--kept-border);border-radius:16px;padding:10px 10px 10px 16px;"><span style="font-size:15px;line-height:21px;">Wrong card? You can undo this visit for 10 minutes.</span>"""
print("undo rows", s.count(old))
s = s.replace(old, """'<div style="margin-top:12px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 12px;border:1.5px solid var(--kept-border);border-radius:16px;padding:10px 10px 10px 16px;"><span style="font-size:15px;line-height:21px;'+(phone ? 'flex-basis:100%;' : '')+'">Wrong card? You can undo this visit for 10 minutes.</span>""")
open(p,"w").write(s)
print("patched")
