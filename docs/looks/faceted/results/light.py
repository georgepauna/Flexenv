#!/usr/bin/env python3
"""
How light two looks draw one place, side by side: light.py OUT.jpg CLEAR_A CLEAR_B  A B "what they show"  [A B "…"]...
CLEAR_A and CLEAR_B are the same view at noon under a clear sky, by which it is known where its sky is: what is blue from the upper edge down.
Under every picture stands the mean lightness, of 255, of its sky (the upper 45 %), its plants (what stands over the ground, down to 60 %, but for two pixels beside the sky, where a crown is leaves with sky between them), its ground (from 65 % down) and all of it; and how many times that of the left the right one has.
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
out, clear, rest = sys.argv[1], sys.argv[2:4], sys.argv[4:]
load = lambda p: Image.open(p).convert('RGB')
def sky_of(p):
    a = np.asarray(load(p)).astype(int); m = (a[..., 2] >= a[..., 1] + 2) & (a[..., 2] > 70); m[: a.shape[0] // 20] = True
    return np.logical_and.accumulate(m, 0)
def light_of(p, sky):
    near = np.asarray(Image.fromarray(sky.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5))) > 0
    a = np.asarray(load(p)).astype(float) @ [.2126, .7152, .0722]; h = a.shape[0]; row = np.arange(h)[:, None] * np.ones(a.shape[1])
    return {k: a[m].mean() for k, m in (('sky', sky & (row < h * .45)), ('plants', ~near & (row < h * .6)), ('ground', ~sky & (row >= h * .65)), ('all', sky | ~sky))}
skies = [sky_of(p) for p in clear]; W, H = load(rest[0]).size; GAP, FOOT = 10, 30; n = len(rest) // 3
o = Image.new('RGB', (2 * W + GAP, n * (H + FOOT + GAP) - GAP), (245, 245, 245)); d = ImageDraw.Draw(o); font = ImageFont.load_default(17)
for k in range(n):
    a, b, says = rest[k * 3 : k * 3 + 3]; y = k * (H + FOOT + GAP); left, right = light_of(a, skies[0]), light_of(b, skies[1])
    for x, p, l, r in ((0, a, left, None), (W + GAP, b, right, left)):
        o.paste(load(p), (x, y)); d.text((x + 6, y + H + 5), f'{says}   ' + '   '.join(f'{q} {v:.0f}' + (f' (x{v / r[q]:.2f})' if r else '') for q, v in l.items()), fill=(30, 30, 30), font=font)
    print(says.ljust(8), '  '.join(f'{q} {left[q]:.0f} {right[q]:.0f} {right[q] / left[q]:.2f}' for q in left))
o.save(out, quality=88)
