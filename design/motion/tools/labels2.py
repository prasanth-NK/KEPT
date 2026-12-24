p='/workspace/kept-design/motion/motion.js'; s=open(p).read()
a=s.index("    const flip = mid > 90 && mid < 270;")
b=s.index("</text></g>\";", a)
new='''    const left = mid > 180;
    const L = left ? list(p).reverse() : list(p);
    const anchor = left ? "start" : "end";
    const tx = left ? C - 128 : C + 128;
    svg += '<g transform="rotate(' + (left ? mid + 90 : mid - 90) + ' ' + C + ' ' + C + ')"><text x="' + tx + '" y="' + C + '" text-anchor="' + anchor + '" font-family="Figtree, sans-serif" font-weight="700" font-size="12.5" fill="' + (i % 2 ? "#F2F2F0" : "#D8A25E") + '">' +
      L.map((l, k) => '<tspan x="' + tx + '" dy="' + (k ? 14 : (L.length > 1 ? -3 : 4)) + '">' + l + "</tspan>").join("") + "'''
s=s[:a]+new+s[b:]
s=s.replace("  PRIZES.forEach((p, i) => {\n    const a0", "  const list = (p) => p === \"10% off\" ? [p] : p.replace(\"Free \", \"Free|\").split(\"|\").map(x => x.trim());\n  PRIZES.forEach((p, i) => {\n    const a0",1)
open(p,'w').write(s)
print("ok")
