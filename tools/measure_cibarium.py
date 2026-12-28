"""Approximate bar heights in two archived published figure rasters.

Read only. No source points or individual-level variability are inferred.
Input filenames follow the PMC open access Amazon S3 XML record, issue 1.
"""
import argparse
from pathlib import Path
import hashlib
import json
from PIL import Image

root = Path(__file__).resolve().parents[1]
publication = 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11616994/'
base = 'https://pmc-oa-opendata.s3.amazonaws.com/PMC11616994.1/'
figure = ('elife-88614-fig1.jpg', '8bb10262be3d8c9e25ad1a7fa5e3bb5eac4a50d7095a8a5b0dd05e8cf0bb6124')
supplement = ('elife-88614-fig1-figsupp1.jpg', 'eb08a746ac06de904ed12e5e6f3c3879c8b25f434c12eda3fd0762e59a09e1ea')


def read(src, height, sha):
    assert hashlib.sha256(src.read_bytes()).hexdigest() == sha
    im = Image.open(src)
    assert im.mode == 'RGB' and im.height == height
    return im


def top(im, x0, x1, zero, high, lo, hi):
    # The bar is broad and blue. Individual observations and whiskers
    # are black and can obscure the bar top by a few pixels.
    for y in range(high, zero):
        pixels = [im.getpixel((x,y)) for x in range(x0,x1)]
        if sum(b-r>20 and g-r>10 and b>125 for r,g,b in pixels) >= (x1-x0)/3:
            unit = (hi-lo)/(zero-high)
            return dict(columns=[x0,x1], axis=[[zero,lo],[high,hi]], top=y,
                        estimate=lo+(zero-y)*unit, readingRange=4*unit)
    raise ValueError("No bar")


def measure(panel, supplement_path):
    left = read(panel,1431,figure[1])
    right = read(supplement_path,1312,supplement[1])
    return {
        'article':publication, 'figures':[[base+file, sha] for file,sha in [figure,supplement]],
        'scope':'w1118 controls, 60 fps. Values read from bar heights, not individual data. The reading range is +/- 4 pixels, not a biological error bar.',
        'main':{
            'frequencyHz':top(left,101,125,381,208,0,8),
            'intakeNLs':top(left,326,351,384,211,0,20),
            'strokeNL':top(left,552,579,385,212,0,3),
        },
        'supplement':{
            'fillMS':top(right,105,127,199,26,60,140),
            'emptyMS':top(right,505,527,198,25,0,300),
        },
    }


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('main',type=Path)
    ap.add_argument('supplement',type=Path)
    ap.add_argument('--check',action='store_true')
    args=ap.parse_args()
    result=measure(args.main,args.supplement)
    text=json.dumps(result,indent=2)+'\n'
    dest=root/'audit/cibarium_reference.json'
    if args.check:
        if dest.read_text()!=text:
            raise SystemExit('Pump measurements differ')
    else:
        dest.write_text(text)
    for name in ('main','supplement'):
        for k,row in result[name].items():print(k,round(row['estimate'],3),round(row['readingRange'],3))
