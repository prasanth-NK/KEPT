import json, re, importlib.util
spec = importlib.util.spec_from_file_location("t", "tools/tojsx.py")
# reuse jsx converter by exec of definitions only
src = open("tools/tojsx.py").read().split("out={}")[0]
exec(src)
d = json.load(open("tools/jsx.json"))
# brand
for k in d:
    d[k]["jsx"] = d[k]["jsx"].replace('<span className={"kept-brand"} data-brand={""} />', '<span className={"kept-brand"}><span className={"kept-mark kept-mark-sm"} aria-hidden={"true"} /><span>{"Kept."}</span></span>')
# qr
qr = open("tools/qr.svg").read()
p = P(); p.feed(qr)
svg = [x for x in p.root["kids"] if not isinstance(x, str)][0]
qrjsx = jsx(svg, 0)
w = d["04-card-into-wallet"]["jsx"]
assert w.count('<div className={"qr"} data-qr={""} />') == 1
d["04-card-into-wallet"]["jsx"] = w.replace('<div className={"qr"} data-qr={""} />', '<div className={"qr"}>' + qrjsx + '</div>')
# wheel
PRIZES = ["Free cut and finish", "10% off", "Free beard trim", "10% off", "Free hot towel shave", "10% off"]
import math
R=150; C=150; SEG=60
def pt(deg, r):
    a=(deg-90)*math.pi/180; return (C+r*math.cos(a), C+r*math.sin(a))
def f(x): return str(round(x, 3))
s='<svg viewBox="0 0 300 300" aria-hidden="true">'
for i,p_ in enumerate(PRIZES):
    a0=i*SEG; a1=(i+1)*SEG
    x0,y0=pt(a0,R-6); x1,y1=pt(a1,R-6)
    fill = "#2A2B31" if i%2 else "#1E1F24"
    s+='<path d="M'+str(C)+' '+str(C)+' L'+f(x0)+' '+f(y0)+' A'+str(R-6)+' '+str(R-6)+' 0 0 1 '+f(x1)+' '+f(y1)+' Z" fill="'+fill+'"/>'
    mid=a0+SEG/2; left = mid>180
    L = [p_] if p_=="10% off" else [x.strip() for x in p_.replace("Free ","Free|").split("|")]
    if left: L=L[::-1]
    anchor = "start" if left else "end"
    tx = C-128 if left else C+128
    s+='<g transform="rotate('+str(mid+90 if left else mid-90)+' '+str(C)+' '+str(C)+')"><text x="'+str(tx)+'" y="'+str(C)+'" text-anchor="'+anchor+'" font-family="Figtree, sans-serif" font-weight="700" font-size="12.5" fill="'+("#F2F2F0" if i%2 else "#D8A25E")+'">'
    s+=''.join('<tspan x="'+str(tx)+'" dy="'+str(14 if k else (-3 if len(L)>1 else 4))+'">'+l+'</tspan>' for k,l in enumerate(L))+'</text></g>'
s+='<circle cx="150" cy="150" r="146" fill="none" stroke="#D8A25E" stroke-width="6"/></svg>'
p=P(); p.feed(s)
svg=[x for x in p.root["kids"] if not isinstance(x,str)][0]
wj = jsx(svg, 0)
x = d["03-prize-wheel"]["jsx"]
assert x.count('<div className={"wheel"} />')==1
d["03-prize-wheel"]["jsx"] = x.replace('<div className={"wheel"} />', '<div className={"wheel"}>'+wj+'</div>')
d["03-prize-wheel"]["jsx"] = d["03-prize-wheel"]["jsx"].replace('<div className={"p"} />', '<div className={"p"}>{"Free beard trim"}</div>')
json.dump(d, open("tools/jsx-page.json","w"), ensure_ascii=False)
print("ok", "Kept." in d["01-stamp-landing"]["jsx"])
