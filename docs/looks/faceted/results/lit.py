#!/usr/bin/env python3
"""How many times as light as in `real` a place is in this look: from above, and with the light, into it and across it, at noon, 15:00 and 17:00.
  python3 -B lit.py VIEW FOLDER [meadow hills stream]     draws what FOLDER lacks (`real` takes 20 to 60 s a picture in software; two at a time, or it is not ready in its 120 s), then prints the table"""
import os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
view, folder, places = sys.argv[1], sys.argv[2], sys.argv[3:] or ['meadow', 'hills', 'stream']
AT = {'meadow': '--place meadow/2', 'hills': '--place hills/3 --eye 20,-90', 'stream': '--place hills/3 --eye 60,-110'}
SUN = {12: 180, 15: 244, 17: 264}  # where it stands, by the points of the compass
WAYS = {'above': None, 'with': 180, 'into': 0, 'left': 270, 'right': 90}
name = lambda look, p, h, w: os.path.join(folder, f'{look}-{p}-{h}-{w}.png')
def draw(a):
    look, p, h, w = a; o = name(*a)
    if os.path.exists(o): return
    eye = '--way 0 --tilt -89 --up 14' if w == 'above' else f'--way {(SUN[h] + WAYS[w]) % 360} --tilt -22 --up 2.2'
    subprocess.run([view, o, *f'{AT[p]} --look {look} --quality low --size 240x160 --frames 17 --still --hour {h} --weather clear {eye}'.split()], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if not os.path.exists(o): print('not ready in time:', o, '(ask again)')
os.makedirs(folder, exist_ok=True)
with ThreadPoolExecutor(2) as many: list(many.map(draw, [(l, p, h, w) for l in ('real', 'faceted') for p in places for h in SUN for w in WAYS]))
def light(*a):
    try: return (np.asarray(Image.open(name(*a)).convert('RGB')).astype(float) @ [.2126, .7152, .0722]).mean()
    except FileNotFoundError: return float('nan')
print(' ' * 10, *(w.rjust(6) for w in WAYS))
for p in places:
    for h in SUN: print(p.ljust(7), h, *(f"{light('faceted', p, h, w) / light('real', p, h, w):6.2f}" for w in WAYS))
