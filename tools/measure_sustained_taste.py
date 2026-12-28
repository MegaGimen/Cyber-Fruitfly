"""Measure the published control points in Kim et al. Fig. 3 F-I.
The authors report 1-second averages, not individual spikes. Use exactly
the archived article and embedded raster, excluding SEM bars and labels.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from statistics import mean
from subprocess import run
from tempfile import TemporaryDirectory

from PIL import Image

URL = 'https://pmc-oa-opendata.s3.amazonaws.com/PMC11100615.1/PMC11100615.1.pdf'
DIGEST = 'd1c0f1d189343f9034ed0f300bb64a87ba5dd5e6fa58383201d5b397c6f1fa71'
ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / 'thirst_circuit/sustained_taste.json'


def grey(p):
    return max(p) < 193 and max(p) - min(p) < 16


def center(im, left, right, top, bottom):
    # Dot centroids use the contiguous part of the roughly circular
    # control marker. Short, detached horizontal caps are outside the ROI.
    weights = [(y, sum(grey(im.getpixel((x, y))) for x in range(left, right)))
               for y in range(top, bottom)]
    visible = [(y, count) for y, count in weights if count > 5]
    assert visible and max(c for _, c in visible) >= 12
    assert len(visible) == visible[-1][0] - visible[0][0] + 1
    return sum(y * n for y, n in visible) / sum(n for _, n in visible)


def measure(pdf):
    assert sha256(pdf.read_bytes()).hexdigest() == DIGEST
    with TemporaryDirectory() as folder:
        run(['pdfimages', '-f', '9', '-l', '9', '-png', str(pdf), folder + '/page'], check=True)
        with Image.open(folder + '/page-000.png') as im:
            assert im.size == (2129, 2442) and im.mode == 'RGB'
            # Gray Gr64f>+ series, excluding the colored RNAi series.
            panels = [('F', 0, 120, 750, 2005), ('G', 10, 20, 1140, 2222),
                      ('H', 30, 20, 1520, 2244), ('I', 50, 20, 1885, 2219)]
            rows = []
            for label, start, full, x, y in panels:
                ticks = [center(im, x - 21, x + 11, t - 3, t + 3) for t in (1975, 2163, 2350)]
                assert abs(ticks[1] - mean((ticks[0], ticks[2]))) < 1.2
                cy = center(im, x + 19, x + 74, y - 13, y + 14)
                slope = full / (ticks[2] - ticks[0])
                rows.append(dict(panel=label, startS=start, scaleHz=full,
                                 tickY=[round(v, 3) for v in ticks], centerY=round(cy, 3),
                                 hz=round(slope * (ticks[2] - cy), 4),
                                 hzPerPixel=round(slope, 5)))
    return dict(source=URL, sha256=DIGEST, doi='10.1101/2024.05.06.592591',
                figure='3F-I', status='preprint', cell='labellar L4, Gr64f>+',
                sucroseMM=500, binSeconds=1, rows=rows)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('article', type=Path)
    p.add_argument('--check', action='store_true')
    a = p.parse_args()
    data = measure(a.article)
    if a.check:
        assert data == json.loads(TARGET.read_text())
    else:
        TARGET.write_text(json.dumps(data, indent=2) + '\n')
    print([(row['startS'], row['hz']) for row in data['rows']])
