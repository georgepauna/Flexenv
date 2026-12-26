#!/usr/bin/env python3
"""
Three numbers of a picture that say how it is made of triangles: measure.py PICTURE… (of a sheet of beside.py its two whole pictures are measured, not the enlarged pieces).
  size   how far one has to go along a row or a column from one edge to the next, in the middle of all such ways, as the edge of a triangle that is crossed so (a chord is 0.453 of it on the whole): % of the picture's width
  step   how much lighter one side of such an edge is than the other, of 255, in the middle of all
  grain  the spread of lightness in 5 x 5 pixels once a blur of 9 x 9 is taken away, in the middle of all pixels
Every picture is measured at 1200 pixels across, that of a sheet's half, so that numbers can be held against one another.
"""
import sys
import numpy as np
from PIL import Image

def box(a, n):
    """The mean of n x n pixels round each."""
    p = np.pad(a, ((n // 2 + 1, n // 2), (n // 2 + 1, n // 2)), mode='edge').cumsum(0).cumsum(1)
    return (p[n:, n:] - p[:-n, n:] - p[n:, :-n] + p[:-n, :-n]) / (n * n)

def grain(l):
    h = l - box(l, 9)
    return np.sqrt(np.maximum(box(h * h, 5) - box(h, 5) ** 2, 0))

def across(l):
    """Of all rows: how far it is from one edge to the next, and how large each step is. An edge is where five pixels on one side differ from five on the other by more than what is grain."""
    s = (np.pad(l, ((1, 1), (0, 0)), mode='edge')[:-2] + l + np.pad(l, ((1, 1), (0, 0)), mode='edge')[2:]) / 3  # (three rows together, or grain is counted)
    c = np.pad(s, ((0, 0), (1, 0))).cumsum(1)
    n = 5
    d = np.zeros_like(l)
    d[:, n:-n] = (c[:, 2 * n:-1] - c[:, n:-n - 1] - c[:, n:-n - 1] + c[:, :-2 * n - 1]) / n
    a = np.abs(d)
    top = a > LEAST
    for k in range(1, 5):
        top[:, k:] &= a[:, k:] >= a[:, :-k]
        top[:, :-k] &= a[:, :-k] > a[:, k:]
    runs, steps = [], a[top]
    for row in top[::3]:
        at = np.flatnonzero(row)
        if len(at) > 1: runs.append(np.diff(at))
    return np.concatenate(runs) if runs else np.array([l.shape[1]]), steps

LEAST = 4.0
def numbers(im):
    im = im.convert('RGB').resize((1200, round(im.height * 1200 / im.width)), Image.LANCZOS)
    l = np.asarray(im).astype(float) @ [0.299, 0.587, 0.114]
    (ra, sa), (rb, sb) = across(l), across(l.T)
    # (long ways weigh by their length: what counts is how much of the picture lies in triangles so large)
    r = np.sort(np.concatenate([ra, rb])); w = r.cumsum()
    return {'size': r[np.searchsorted(w, w[-1] / 2)] / 0.453 / 12 / 1.5, 'mean': r.mean() / 0.453 / 12, 'step': np.median(np.concatenate([sa, sb])), 'grain': np.median(grain(l)), 'light': np.median(l)}

if __name__ == '__main__':
    for p in sys.argv[1:]:
        im = Image.open(p)
        halves = [im.crop((0, 0, 1200, 800)), im.crop((1212, 0, 2412, 800))] if im.width == 2412 else [im]
        print(p.split('/')[-1].ljust(28), '  |  '.join('  '.join(f'{k} {v:5.2f}' for k, v in numbers(h).items()) for h in halves))
