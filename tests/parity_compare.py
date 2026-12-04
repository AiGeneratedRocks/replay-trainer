#!/usr/bin/env python3
"""Compare two folders of parity screenshots; prints the % of pixels that differ and writes side-by-side images.
   python3 tests/parity_compare.py OLD NEW [OUT]"""
import os, sys
from PIL import Image, ImageChops
old, new = sys.argv[1], sys.argv[2]; out = sys.argv[3] if len(sys.argv) > 3 else os.path.join(new, "..", "side-by-side")
os.makedirs(out, exist_ok=True); worst = 0
for f in sorted(os.listdir(old)):
    if not f.endswith(".png"): continue
    p = os.path.join(new, f)
    if not os.path.exists(p): print(f"{f:28s} MISSING in new"); worst = 100; continue
    a, b = Image.open(os.path.join(old, f)).convert("RGB"), Image.open(p).convert("RGB")
    if a.size != b.size: b = b.resize(a.size)
    d = ImageChops.difference(a, b).convert("L").point(lambda v: 255 if v > 24 else 0)
    pct = 100 * sum(d.histogram()[255:]) / (a.size[0] * a.size[1]); worst = max(worst, pct)
    sbs = Image.new("RGB", (a.size[0] * 2 + 10, a.size[1]), "red"); sbs.paste(a, (0, 0)); sbs.paste(b, (a.size[0] + 10, 0)); sbs.save(os.path.join(out, f))
    print(f"{f:28s} {pct:6.2f}% pixels differ")
print(f"worst {worst:.2f}%")
