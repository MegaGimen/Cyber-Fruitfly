"""LC10a sensory field calibration, no animal positions or action traces.
Fit only the 100 degree/s visual calcium data. The other speed is a transfer
test; both source tables have been seen during previous model development.
"""

import argparse
import csv
import hashlib
import json
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares
from scipy.special import ndtr
from scipy.stats import spearmanr

root = Path(__file__).resolve().parents[1]
ap = argparse.ArgumentParser()
ap.add_argument("--check", action="store_true")
opt = ap.parse_args()
sources = root / "results/unified/optic"
with (sources / "fields.csv").open() as f:
    records = {int(r["index"]): r for r in csv.DictReader(f)}
anatomy = json.loads((root / "motor/projections.json").read_bytes())
ids = anatomy["groups"]["lc"]
assert len(ids) == len(records) == 275 and set(ids) == set(records)
fields = []
for i in ids:
    r = records[i]
    identity = anatomy["cells"][str(i)]
    assert int(r["bodyId"]) == identity[0] and identity[1] == "LC10a"
    fields.append(
        [
            i,
            int(r["bodyId"]),
            identity[2],
            *[float(r[c]) for c in ("az", "el", "brightH", "brightV", "dimH", "dimV")],
        ]
    )
fwhm_to_sd = np.sqrt(8 * np.log(2))
axes = np.asarray(fields)
data = json.loads((sources / "tuning.json").read_bytes())
tau = 0.120


def widths(side, dim=False):
    k = 7 if dim else 5
    return (axes[axes[:, 2] == side, k : k + 2] / fwhm_to_sd).T


def motion(sx, sy, protocol):
    # A dark rectangle is translated through the centre of each receptive
    # field. A first-order luminance trace at each ray supplies an unsigned
    # change signal. Integrate the resulting two edge responses over each
    # Gaussian on the local tangent plane. This is a continuous calibration
    # preparation; independently check the discrete ray implementation.
    speeds = protocol["speed"]
    sizes = np.array(protocol["degrees"])
    x = np.arange(-55, 55 + speeds * 0.005, 0.01 * speeds)
    v = tau * speeds
    width = sizes[:, None, None]
    leading = x + width / 2
    trailing = x - width / 2
    u = sx[None, :, None]

    def edge_integral(front, back):
        # For large positive arguments, use the CDF of the negative tail.
        a = (front - u * u / v) / u
        b = (back - u * u / v) / u
        difference = np.where(a + b > 0, ndtr(-b) - ndtr(-a), ndtr(a) - ndtr(b))
        return np.exp(np.clip(-front / v + u * u / (2 * v * v), -700, 700)) * difference

    off = edge_integral(leading, trailing)
    on = (
        (1 - np.exp(-width / v))
        * np.exp(np.clip(-trailing / v + u * u / (2 * v * v), -700, 700))
        * ndtr((trailing - u * u / v) / u)
    )
    vertical = ndtr(sizes[:, None] / (2 * sy[None, :])) * 2 - 1
    return vertical[:, None, :, None] * (off + on)[None, :, :, :]


def prediction(protocol, W):
    sx, sy = W
    c = motion(sx, sy, protocol)

    def predicted(parameters):
        ry, rx, g = parameters
        v = motion(sx * rx, sy * ry, protocol)
        c_peak = np.maximum((c - v * g).max(-1), 0).mean(-1)
        return c_peak

    return predicted


ref = data["fast"]
train = prediction(ref, widths(2))


def difference(parameters):
    m = train(parameters)
    return (m / max(m.max(), 1e-13) - np.array(ref["normalized"])).ravel()


# Length ratios stay above one so the surround is spatially broader than
# the excitatory field. A uniform change of illumination must not excite it.
fit = least_squares(
    difference, [2.5, 2.5, 2.5], bounds=([1.05, 1.05, 1], [5, 5, 8]), max_nfev=40
)
if not fit.success:
    raise RuntimeError(fit.message)
coeff = np.round(fit.x, 5)
amplitude = round(float(train(coeff).max()), 7)
assert amplitude > 0


def stats(protocol, which, dim=False):
    v = prediction(protocol, widths(which, dim))(coeff)
    a = v / v.max()
    t = np.array(protocol["normalized"])
    h, w = np.unravel_index(np.argmax(a), a.shape)
    vals = protocol["degrees"]
    return {
        "rho": round(float(spearmanr(a.ravel(), t.ravel()).statistic), 6),
        "rmse": round(float(np.mean((a - t) ** 2) ** 0.5), 6),
        "peak": [vals[w], vals[h]],
        "curve": a.round(5).tolist(),
    }


summary = {}
for k in ["fast", "slow"]:
    for side in [2, 1]:
        for low in (False, True):
            spec = (
                f"{k}-" + ("R" if side == 2 else "L") + ("-dim" if low else "-bright")
            )
            row = summary[spec] = stats(data[k], side, low)
            print(spec, row["rho"], row["rmse"], row["peak"], flush=True)
source = {
    "fieldSource": "results/unified/optic/fields.csv",
    "reference": "10.1038/s41586-024-08255-6",
    "centerSurround": "10.1016/j.cell.2018.06.020",
    "sha256": {
        k: hashlib.sha256((sources / k).read_bytes()).hexdigest()
        for k in ("fields.csv", "tuning.json")
    },
    "fieldColumns": "index bodyId side azimuth elevation brightH brightV dimH dimV",
    "fields": fields,
}
source.update(
    {
        "timeConstant": tau,
        "horizontalRatio": coeff[1],
        "verticalRatio": coeff[0],
        "surroundGain": coeff[2],
        "amplitude": amplitude,
    }
)
report = {
    "scope": "Absolute change against an adapting luminance baseline, followed by elliptical centre-surround integration. Continuous tangent plane calibration. No action or mating response is used. Only fast-R-bright enters fitting. Slow reference seen in earlier work.",
    "source": {k: v for k, v in source.items() if k != "fields"},
    "comparisons": summary,
}
for dest, payload in [
    ("thirst_circuit/object_fields.json", source),
    ("results/audit/phase15s_field_fit.json", report),
]:
    text = json.dumps(payload, allow_nan=False, separators=(",", ":")) + "\n"
    file = root / dest
    if opt.check:
        assert text == file.read_text()
    else:
        file.write_text(text)
print(coeff, amplitude)
