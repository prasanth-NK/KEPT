p='/workspace/kept-design/motion/motion.js'; s=open(p).read()
a=s.index("    const [tx, ty] = pt(mid, 92);")
b=s.index("</text></g>\";", a)
new='''    const flip = mid > 90 && mid < 270;
    const lines = p === "10% off" ? [p] : p.replace("Free ", "Free|").split("|").map(x => x.trim());
    const base = flip ? 112 : -112;
    svg += '<g transform="rotate(' + (flip ? mid + 180 : mid) + ' ' + C + ' ' + C + ')"><text x="' + C + '" y="' + (C + base) + '" text-anchor="middle" font-family="Figtree, sans-serif" font-weight="700" font-size="13" fill="' + (i % 2 ? "#F2F2F0" : "#D8A25E") + '">' +
      lines.map((l, k) => '<tspan x="' + C + '" dy="' + (k ? 15 : (lines.length > 1 ? -6 : 4)) + '">' + l + "</tspan>").join("") + "'''
s=s[:a]+new+s[b:]
open(p,'w').write(s)
print("ok")
