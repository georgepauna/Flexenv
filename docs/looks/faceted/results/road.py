#!/usr/bin/env python3
"""The works of the first picture: a cart road through hills with grass between its ruts, a great oak beside it, fields. Prints JSON for `view --works`."""
import json, math
X, Z, DEG = -272, -152, 112.5
w = math.radians(DEG)
dx, dz = math.sin(w), -math.cos(w)
def at(along, right):
    """A place so many metres ahead of the eye and to the right of it."""
    return [round(X + dx * along - dz * right, 2), round(Z + dz * along + dx * right, 2)]
def bend(d):
    return 2.2 + 13 * math.sin(d / 62) * min(1, d / 40) - 0.05 * d
line = [at(d, bend(d)) for d in range(-30, 560, 8)]
def strip(half, off=0.0, first=-30, last=560, step=3, wave=0.0):
    a, b = [], []
    for k, d in enumerate(range(first, last, step)):
        e = wave * math.sin(d * 1.7) + wave * math.sin(d * 0.61)
        a.append(at(d, bend(d) + off - half - e)), b.append(at(d, bend(d) + off + half + e))
    return a + b[::-1]
tree = lambda kind, d, r, scale=1.0, variant=0, turn=0.0: {'id': f'tree{d}', 'kind': kind, 'at': at(d, r), 'scale': scale, 'variant': variant, 'turn': turn}
things = [tree('oak', 27, -14.5, 0.95, 2, 1.0), tree('oak', 88, -24, 0.7, 1, 2.0), tree('linden', 92, 26, 0.6, 0, 0.4), tree('oak', 210, -36, 1, 3, 0.2), tree('ash', 260, 40, 0.9, 1, 3.0), tree('oak', 330, 60, 1, 0, 1.4)]
for k in range(16):  # a dry-stone wall down the left side
    d = 3.2 + k * 1.34
    a, b = at(d - 0.5, bend(d - 0.5) - 5.2), at(d + 0.5, bend(d + 0.5) - 5.2)
    things.append({'id': f'wall{k}', 'kind': 'drystone', 'at': at(d, bend(d) - 5.2), 'variant': k % 3, 'turn': round(math.atan2(-(b[1] - a[1]), b[0] - a[0]), 3)})
def row(name, kinds, a, b, step, big=1.0):
    n = max(1, int(math.dist(a, b) / step))
    for k in range(n + 1):
        t = k / n + 0.25 * math.sin(k * 2.7) / n
        things.append({'id': f'{name}{k}', 'kind': kinds[k * 7 % len(kinds)], 'at': at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 0.5 * math.sin(k * 1.9)), 'variant': k % 3, 'turn': round(k * 1.7 % 6.28, 2), 'scale': round(big * (0.9 + 0.2 * math.sin(k * 4.1)), 2)})
row('hedge', ['hawthorn', 'hazel', 'hawthorn'], (5.5, 6.6), (34, 10), 1.8, 0.85)
row('left', ['hawthorn', 'hazel', 'elder'], (60, -10), (56, -90), 3.4, 1.1)
row('right', ['hazel', 'hawthorn', 'elder'], (64, 16), (110, 80), 3.4, 1.1)
row('across', ['hawthorn', 'elder', 'hazel'], (150, -130), (175, -14), 4, 1.4)
row('over', ['hawthorn', 'elder', 'hazel'], (172, 6), (165, 120), 4, 1.4)
open_ = [at(-60, -90), at(-60, 60), at(120, 95), at(520, 240), at(520, -260), at(120, -120)]
works = [
    {'id': 'open', 'kind': 'clear', 'outline': [[open_]], 'layers': ['trees', 'under']},
    {'id': 'road', 'kind': 'way', 'line': line, 'width': 4.2, 'skirt': {'slope': 24}, 'surface': 'goldgravel'},
    {'id': 'fields', 'kind': 'lay', 'outline': [[[at(100, -120), at(100, -6), at(165, -10), at(150, -130)]]], 'surface': 'pasture', 'edge': 1},
    {'id': 'hay', 'kind': 'lay', 'outline': [[[at(112, 8), at(112, 80), at(165, 118), at(170, 4)]]], 'surface': 'meadow', 'edge': 1},
    {'id': 'strip', 'kind': 'lay', 'outline': [[strip(0.42, 0, wave=0.1)]], 'surface': 'grass', 'edge': 0.3},
    {'id': 'trees', 'kind': 'put', 'things': things},
]
print(json.dumps(works))
