#!/usr/bin/env python3
"""
Puts a drawn picture beside the painting it goes by, the painting left: beside.py REFERENCE DRAWN OUT.jpg [X,Y X,Y].
With places (the upper left corner in % of width and height, first in the painting) a quarter of the width and the height of each stands below it, four times as large.
"""
import sys
from PIL import Image
W, H, GAP = 1200, 800, 12
pictures, places = [Image.open(p).convert('RGB') for p in sys.argv[1:3]], [tuple(float(v) for v in a.split(',')) for a in sys.argv[4:6]]
o = Image.new('RGB', (2 * W + GAP, 2 * H + GAP if places else H), (245, 245, 245))
for k, i in enumerate(pictures):
    o.paste(i.resize((W, H), Image.LANCZOS), (k * (W + GAP), 0))
    if places:
        x, y = places[k][0] / 100 * i.width, places[k][1] / 100 * i.height
        o.paste(i.resize((W, H), Image.LANCZOS, box=(x, y, x + i.width / 4, y + i.height / 4)), (k * (W + GAP), H + GAP))
o.save(sys.argv[3], quality=86)
