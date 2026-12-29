"""Digitise the boxed ground-reaction interval in Furuya et al., MEMS 2016 Fig. 8.
Fetch the source via --fetch or supply a local PDF. No data from simulated trajectories.
Requires pymupdf, numpy and Pillow. Prints a JSON audit, never updates the running model.
"""
import hashlib, io, json, math, sys, urllib.request
from pathlib import Path
import fitz
from PIL import Image
import numpy as np
URL = 'https://engineering.purdue.edu/oxidemems/conferences/mems2016/PDFs/Papers/044_0256.pdf'
PDF = '27996679b161a78e7618c5b3e5cbc2ec6432860c52e450874b9f6a33508e4732'
SCALE = (355 - 87) / 40
ORIGIN = 779.5
PER_UN = (990 - ORIGIN) / 90
L, R = 276, 327
T_PEAK_MS = 8.2
ISOMETRIC_UN = 101
MASS_MG = .98462147

def estimate(pixels, left, right, threshold):
    # Blue excess weighted centreline, not top or bottom of the thick trace.
    v = pixels[770:970, left:right]
    w = np.maximum(v[:, :, 2] - v[:, :, 0] - threshold, 0)
    assert np.all(np.sum(w, axis=0) > 0)
    y = np.sum(w*np.arange(770, 970)[:, None], axis=0)/np.sum(w, axis=0)
    force = (y-ORIGIN)/PER_UN
    duration = (right-left)/SCALE
    impulse = float(np.sum(force)/SCALE)
    # Integrate net force twice starting from rest, approximating a
    # fixed-mass two-leg jump without aerodynamic lift. Millimetre units.
    remaining = np.arange(right-left,0,-1,dtype=float)-0.5
    travel = float(np.sum(remaining*(force/MASS_MG-9.81))*1e-3/SCALE**2)
    tau = T_PEAK_MS
    area = math.e*tau*(1-(1+duration/tau)*math.exp(-duration/tau))
    return dict(start=left, endExclusive=right, threshold=threshold,
                durationMs=duration, travelMM=travel, peakUN=float(max(force)), impulseUNms=impulse,
                dvMMperS=impulse/MASS_MG, transmission=impulse/(2*area*ISOMETRIC_UN))

def main(path):
    data = urllib.request.urlopen(URL, timeout=45).read() if path == '--fetch' else Path(path).read_bytes()
    if hashlib.sha256(data).hexdigest() != PDF:
        raise ValueError('Changed PDF. Recheck figure identity, rendering and axes.')
    document = fitz.open(stream=data, filetype='pdf')
    xref, = [i for i, _, width, height, *_ in document[2].get_images() if (width,height)==(629,1056)]
    raw = document.extract_image(xref)['image']
    pixels = np.asarray(Image.open(io.BytesIO(raw))).astype(float)
    primary = estimate(pixels, L, R, 10)
    sensitivity = [estimate(pixels, L+l, R+r, q)
                   for l in (-2,0,2) for r in (-2,0,2) for q in (5,10,20)]
    print(json.dumps(dict(source=URL,sha256=PDF,figure=8,
        interpretation='Single illustrated ground reaction. Area includes support, with gravity subtracted separately by body dynamics. The unknown split between both legs is modelled equally. The transmission estimate is conditional on isometric female force, and not measured joint leverage.',
        ticks={'x0ms':87,'x40ms':355,'y0uN':ORIGIN,'yMinus90uN':990},
        massMG=MASS_MG,peakMs=T_PEAK_MS,peakIsometricUN=ISOMETRIC_UN,
        primary=primary,sensitivity=sensitivity),indent=2))
if __name__ == '__main__':
    main(sys.argv[1])
