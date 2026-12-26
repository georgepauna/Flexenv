#!/usr/bin/env python3
"""Puts a drawn picture beside the painting it goes by: beside.py REFERENCE DRAWN OUT.jpg (the painting left)."""
import sys
from PIL import Image
a, b = (Image.open(p).convert('RGB') for p in sys.argv[1:3])
h = 800
a, b = (i.resize((round(i.width * h / i.height), h), Image.LANCZOS) for i in (a, b))
o = Image.new('RGB', (a.width + b.width + 12, h), (245, 245, 245))
o.paste(a, (0, 0)), o.paste(b, (a.width + 12, 0)), o.save(sys.argv[3], quality=88)
