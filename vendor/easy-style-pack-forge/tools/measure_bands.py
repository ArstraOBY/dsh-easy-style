"""Read a mark-only render: connected ink runs per tile, in card pixels.

Importable (`from measure_bands import analyse`) and also usable as a script. The
previous version ran its argv parsing at import time, which broke every caller that
only wanted `analyse`.

    python measure_bands.py <mark.png> <width> <pack count>
"""

import json
import sys

from PIL import Image

S = 3
TILE_H = (58 + 6) * S
THRESH = 24
BAND_Y = (10, 48)     # rows that could touch a glyph; the name block is centred here


def _merge(runs, tol=1.5):
	if not runs:
		return []
	runs = sorted(runs)
	out = [list(runs[0])]
	for a, b in runs[1:]:
		if a <= out[-1][1] + tol:
			out[-1][1] = max(out[-1][1], b)
		else:
			out.append([a, b])
	return [[round(a, 1), round(b, 1)] for a, b in out]


def analyse(path, width, count, want_runs=True):
	"""Connected ink runs and total ink per tile, in card pixels."""
	im = Image.open(path).convert("RGB")
	w, h = im.size
	px = im.load()
	right = int(min(width * S, w))
	out = []
	for i in range(count):
		top = i * TILE_H
		y0 = int(top)
		y1 = int(min(top + 58 * S, h))
		ty0 = int(top + BAND_Y[0] * S)
		ty1 = int(min(top + BAND_Y[1] * S, h))
		runs = []
		ink = 0
		for y in range(y0, y1):
			run = None
			for x in range(0, right):
				r, g, b = px[x, y]
				lit = (r + g + b) > THRESH
				if lit:
					ink += 1
				if want_runs and ty0 <= y < ty1:
					if lit and run is None:
						run = x
					elif not lit and run is not None:
						runs.append((run / S, (x - 1) / S))
						run = None
			if want_runs and run is not None and ty0 <= y < ty1:
				runs.append((run / S, (right - 1) / S))
		out.append({"runs": _merge(runs) if want_runs else [], "ink": ink})
	return out


if __name__ == "__main__":
	png, width, count = sys.argv[1], float(sys.argv[2]), int(sys.argv[3])
	print(json.dumps(analyse(png, width, count), ensure_ascii=False))