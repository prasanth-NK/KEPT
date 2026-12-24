# Labelled counter sheets, same grid as the earlier counter sheets
# (margin 24, gap 24, Figtree bold labels, background #e6e6e1).
from PIL import Image, ImageDraw, ImageFont
import os

PNG = "/workspace/kept-design/mockups/png/"
OUT = "/workspace/kept-design/mockups/sheets/"
FONT = "/usr/share/fonts/truetype/sand-box/google/Figtree/Figtree-VariableFont_wght.ttf"
BG = (230, 230, 225)
INK = (17, 22, 18)
M, G = 24, 24

def font(size):
    f = ImageFont.truetype(FONT, size)
    try:
        f.set_variation_by_axes([800])
    except Exception:
        pass
    return f

BASE_T = [("20-counter-tablet-ready", "Ready"), ("21-counter-tablet-found", "Visit too soon (3-hour cooldown)"),
          ("22-counter-tablet-added", "Stamp added, with undo"), ("23-counter-tablet-reward", "Reward ready"),
          ("24-counter-tablet-empty", "Empty: no cards yet"), ("25-counter-tablet-loading", "Loading: checking the code"),
          ("26-counter-tablet-error", "Error: wrong or expired code")]
BASE_P = [(a.replace("-tablet-", "-phone-").replace("2", "3", 1), b) for a, b in BASE_T]
SCAN_T = [("27a-counter-tablet-scan-open", "27a · Camera open"), ("27b-counter-tablet-scan-loading", "27b · Scanner loading"),
          ("27c-counter-tablet-scan-camera", "27c · Camera blocked"), ("27d-counter-tablet-scan-failed", "27d · Failed scan"),
          ("27e-counter-tablet-scan-many", "27e · Too many scans")]
SCAN_P = [(a.replace("27", "37", 1).replace("-tablet-", "-phone-"), b.replace("27", "37", 1)) for a, b in SCAN_T]

def sheet(items, cols, path, label_size=30):
    ims = [(Image.open(PNG + n + ".png").convert("RGB"), lab) for n, lab in items]
    cw = max(im.width for im, _ in ims)
    f = font(label_size)
    lab_h = int(label_size * 1.0)
    rows = [ims[i:i + cols] for i in range(0, len(ims), cols)]
    W = M * 2 + cols * cw + (cols - 1) * G
    H = M
    for r in rows:
        H += lab_h + 15 + max(im.height for im, _ in r) + 38
    H = H - 38 + M
    out = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(out)
    y = M
    for r in rows:
        for c, (im, lab) in enumerate(r):
            x = M + c * (cw + G)
            d.text((x, y - 4), lab, font=f, fill=INK)
            out.paste(im, (x, y + lab_h + 15))
        y += lab_h + 15 + max(im.height for im, _ in r) + 38
    out.save(path, optimize=True)
    print(path, out.size, os.path.getsize(path) // 1024, "KB")

sheet(SCAN_T, 2, OUT + "counter-scan-tablet.png")
sheet(SCAN_P, 5, OUT + "counter-scan-phone.png")
sheet(BASE_T + SCAN_T, 2, OUT + "counter-tablet-with-scan.png")
sheet(BASE_P + SCAN_P, 4, OUT + "counter-phone-with-scan.png")
