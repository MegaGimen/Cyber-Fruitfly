"""Fit eye axes from an external microCT preparation. Never read behavior."""
from pathlib import Path
import argparse, json
from hashlib import sha256
import numpy as np
import rdata

source = "99d2a43123db636cedb55af9ff31a59657e7d17e"
checksum = "c3f63c69afdc3f381cdafabb1d376b8e25ec5a71bce67550ae42fcdd79cf618e"

ap = argparse.ArgumentParser()
ap.add_argument("file", type=Path)
ap.add_argument("--check", action="store_true")
args = ap.parse_args()
assert sha256(args.file.read_bytes()).hexdigest() == checksum
d = rdata.read_rda(args.file)
lookup = {int(i): (float(p), float(q)) for i, p, q in np.asarray(d["lens_ixy"])}
ids = np.asarray(d["eyemap"])[:, 1].astype(int)
# Right eye coordinates in the fly's visual field. Positive lateral
# component here means right, swapped back to left-positive by the sensor.
v = np.asarray(d["ucl_rot_sm"]) * [1, -1, 1]
pq = np.array([lookup[i] for i in ids])
assert v.shape == (778, 3) and len(set(ids)) == 778 and len(lookup) == 852
assert len(set(map(tuple, pq))) == 778
assert np.max(abs(np.linalg.norm(v, axis=1) - 1)) < 1e-7


def design(x, k):
    a, b = x.T / 18
    return np.column_stack(
        [a**i * b ** (j - i) for j in range(k + 1) for i in range(j + 1)]
    )


def err(y, x):
    unit = y / np.linalg.norm(y, axis=1)[:, None]
    return np.rad2deg(np.arccos(np.clip(np.einsum("ij,ij->i", unit, x), -1, 1)))


def quant(q):
    return np.round(np.quantile(q, [0.5, 0.90, 0.95, 1]), 5).tolist()


def old(x):
    az, el = np.deg2rad(np.array([75 + 5 * (x[:, 0] - x[:, 1]), 2.5 * x.sum(1)]))
    return np.column_stack(
        [np.cos(el) * np.cos(az), np.cos(el) * np.sin(az), np.sin(el)]
    )


def fit(pq, v, k):
    return np.linalg.lstsq(design(pq, k), v, rcond=None)[0]


def hull(x):
    # Monotone convex hull, in the same axial coordinates as the raw map.
    points = sorted(map(tuple, x))

    def chain(points):
        edge = []
        for p in points:
            while len(edge) >= 2:
                a, b = edge[-2:]
                if (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0:
                    break
                edge.pop()
            edge.append(p)
        return edge[:-1]

    return chain(points) + chain(points[::-1])


cv = {}
for k in range(2, 8):
    guess = np.zeros_like(v)
    for i in range(5):
        held = (pq[:, 0] + 2 * pq[:, 1]) % 5 == i
        guess[held] = design(pq[held], k) @ fit(pq[~held], v[~held], k)
    cv[k] = quant(err(guess, v))
# The smallest order with a sub-degree median and <1.5 degree 95th
# percentile in this comparison. Selection uses the geometry alone.
degree = next(k for k, y in cv.items() if y[0] < 1 and y[2] < 1.5)
coeff = fit(pq, v, degree)
center = np.array([[0.0, 0.0]])
x, y, z = (design(center, degree) @ coeff)[0]
coords = np.round(np.rad2deg([np.arctan2(y, x), np.arctan2(z, np.hypot(x, y))]), 5)
sensitivity = {}
for x, y in [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1)]:
    points = set(map(tuple, pq))
    match = np.array([tuple(q) in points for q in pq + [x, y]])
    sensitivity[f"{x},{y}"] = dict(
        n=int(match.sum()),
        delta=quant(err(design(pq[match] + [x, y], degree) @ coeff, v[match])),
    )
data = dict(
    repository="https://github.com/reiserlab/eyemap_T4",
    revision=source,
    file="data/eyemap.RData",
    sha256=checksum,
    matched=len(v),
    rightLenses=len(lookup),
    representation="unit sphere, positive right, p=hex2-19 q=hex1-18",
    old=quant(err(old(pq), v)),
    full=quant(err(design(pq, degree) @ coeff, v)),
    folds=cv,
    percentiles=[50, 90, 95, 100],
    shift=sensitivity,
    degree=degree,
    origin=coords.tolist(),
    hull=hull(pq),
    coeff=coeff.round(11).tolist(),
)
s = json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
dest = Path(__file__).with_name("geometry.json")
if args.check:
    assert s == dest.read_text()
else:
    dest.write_text(s)
print(degree, data["origin"], data["old"], cv[degree], sensitivity)
