# How restless a look is while the eye moves: in frames that follow one another (`view … --fly 40 --film 24`), the share of points a frame that go one way and back again by more
# than 6 of 255 within two frames. For the whole picture, and for its upper, middle and lowest third.
#   python3 flicker.py out        (reads out-00.png, out-01.png …)
import sys, glob
import numpy as np
from PIL import Image
for stem in sys.argv[1:]:
    a = np.stack([np.asarray(Image.open(f).convert('RGB'), np.int16) for f in sorted(glob.glob(glob.escape(stem) + '-[0-9][0-9].png'))])
    on, back = a[1:-1] - a[:-2], a[2:] - a[1:-1]
    flips = (((on > 6) & (back < -6)) | ((on < -6) & (back > 6))).any(3)
    h = flips.shape[1]
    parts = [flips, flips[:, :h // 3], flips[:, h // 3:h * 2 // 3], flips[:, h * 2 // 3:]]
    print(f'{stem.split("/")[-1]:24s} {len(a)} frames  ' + '  '.join(f'{n} {100 * p.mean():5.2f} %' for n, p in zip(('all', 'upper', 'middle', 'lowest'), parts)))
