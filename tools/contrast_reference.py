"""Measure the decay of the mean L2 calcium trace in Ketkar et al., Fig. 2A.

The published vector plot is used as a secondary measurement, not as raw
imaging data. Values never use any simulated fly trajectory. Requires
PyMuPDF for reading the fixed, publicly available paper and no image edits.
"""

import argparse
import hashlib
import json
import math
from pathlib import Path
from statistics import median
from urllib.request import urlopen

root = Path(__file__).resolve().parents[1]
target = root / "results/world/contrast-reference.json"
pdf_url = "https://pmc-oa-opendata.s3.amazonaws.com/PMC8967382.1/PMC8967382.1.pdf"
pdf_sha = "d90720e4acbac936ae30373eb0cc1ed046d8b52f987f734eecabf229e4243414"
code = "https://github.com/silieslab/Ketkar-Gur-MolinaObando-etal2022/tree/392160a9f7e1336be1cb375cac53055f07620ddf"


def curves(items):
    # A filled, outlined stroke consists of lines and cubic Bezier arcs.
    for kind, start, *pts in items:
        if kind == "l":
            yield start, pts[0]
            continue
        assert kind == "c"
        p, q, r = pts
        a = start
        for j in range(1, 9):
            t = j / 8
            b = tuple(
                (1 - t) ** 3 * x + 3 * (1 - t) ** 2 * t * i + 3 * (1 - t) * t * t * u + t**3 * v
                for x, i, u, v in zip(start, p, q, r, strict=True)
            )
            yield a, b
            a = b


def height(path, x):
    # In the PDF the vertical axis runs down. Correct the orientation and
    # take the centre of the ink at this abscissa in PDF points.
    y = [a + (b - a) * (x - v) / (w - v) for (v, a), (w, b) in path if v <= x < w or w <= x < v]
    assert y
    return -(max(y) + min(y)) / 2


def reduction(trace, stimulus):
    # Each 10 s stimulus transition appears twice, one side of the stroke
    # on either side of its centre. Use its measured, local time scale.
    edges = sorted((a[0] + b[0]) / 2 for kind, a, b in stimulus if abs(a[1] - b[1]) > 4)
    assert len(edges) == 16
    onset = [(a + b) / 2 for a, b in zip(edges[::2], edges[1::2], strict=True)]
    scale = median(b - a for a, b in zip(onset[:-1], onset[1:], strict=True)) / 10
    assert 1.48 < scale < 1.51
    path = list(curves(trace))
    trials = []
    for x0 in onset[4:]:
        # 10 Hz interpolation in the authors' staircase analysis. The
        # baseline precedes the transition to avoid the thick rising edge.
        t = range(-15, 96)
        samples = {i: height(path, x0 + i / 10 * scale) for i in t}
        baseline = median(samples[i] for i in range(-15, -3))
        peak = max(range(31), key=samples.get)
        amplitude = samples[peak] - baseline
        assert amplitude > 0
        y = {i: (h - baseline) / amplitude for i, h in samples.items()}

        def crossing(q, peak=peak, y=y):
            return next((i - peak) / 10 for i in range(peak, 96) if y[i] <= q)

        trials.append(
            {
                "timeOfPeakAfterStepS": peak / 10,
                "peakToHalfS": crossing(0.5),
                "peakToInverseES": crossing(1 / math.e),
                "relativeTail8To9_5S": round(median(y[i] for i in range(80, 96)), 3),
            }
        )
    return {
        "source": "https://doi.org/10.7554/eLife.74937",
        "pdf": pdf_url,
        "pdfSHA256": pdf_sha,
        "analysis": code,
        "figure": "2A, purple mean L2 calcium response, four consecutive 10 s OFF steps",
        "method": "Read the centre of the vector stroke at 0.1 s intervals. Subtract the preceding -1.5 to -0.4 s median, then time the fall from the local 0 to 3 s peak.",
        "units": "seconds or fractions of peak minus baseline",
        "steps": trials,
        "medianHalfLifeS": median(r["peakToHalfS"] for r in trials),
        "medianTimeToInverseES": round(median(r["peakToInverseES"] for r in trials), 3),
        "caution": "Digitized from a calcium indicator mean. Neither membrane time constant nor evidence for a particular flight-decision pathway.",
    }


def measure(cache):
    import pymupdf

    path = cache / "elife-74937.pdf"
    if not path.exists():
        with urlopen(pdf_url, timeout=90) as f:
            pdf = f.read()
        assert hashlib.sha256(pdf).hexdigest() == pdf_sha
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_bytes(pdf)
    assert hashlib.sha256(path.read_bytes()).hexdigest() == pdf_sha
    with pymupdf.open(path) as pdf:
        drawings = pdf[4].get_cdrawings()
    # Only the vector paths for the central L2 series and its staircase.
    trace, stimulus = drawings[17:19]
    assert len(trace["items"]) == 4217 and len(stimulus["items"]) == 36
    assert 254 < trace["rect"][0] < 255 and 389 < trace["rect"][2] < 390
    return reduction(trace["items"], stimulus["items"])


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--check", action="store_true")
    p.add_argument("--cache", type=Path, default=root / "node_modules/.cache/cyber-fruitfly/papers")
    args = p.parse_args()
    res = measure(args.cache)
    if args.check:
        assert json.loads(target.read_text()) == res
    else:
        target.write_text(json.dumps(res, indent=2) + "\n")
    print("L2 Fig. 2A", res["steps"], "median peak to half", res["medianHalfLifeS"])
