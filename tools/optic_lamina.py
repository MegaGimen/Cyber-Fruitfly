"""Reproduce flash and natural-stimulus voltage dynamics without ML training.
Pang et al., Current Biology 10.1016/j.cub.2024.11.064, Fig 3B, 6 and S4.
"""
import json, hashlib, sys
import numpy as np
from scipy.io import loadmat
from optic_source import cache, write
from malecns_sites import fetch

base = "https://raw.githubusercontent.com/ClandininLab/L1L2-recurrent-feedback/7fa5829e37d566e02beaaa87efd6a0f1de4e48c0/computational-model/data/"
files = {
    "L1_highLum.mat": "bbc8c90dbc57fba0c4d2afdebe29797e06360448a9dfb0b9018cd32583da6746",
    "L1_lowLum.mat": "8b539a2b34c39e8fec11e6576f3f7badd1fc80815e93319093a4cf41ea03d33a",
    "L2_highLum.mat": "1c9266f5c387a217013f8715a49f6351f78e9a9de9894a5ac2892b2a06cf6e36",
    "L2_lowLum.mat": "49c0e5587618f9d11e0dea12a218b6eecd511e563d8d42ad986e9c410c6d012c",
    "L2_2s_natstim_corrected_fixedtiming.mat": "1160cf372b1e98999c3cddc4874a9496776b787641551354da441fd0326231ed",
    "L2_2s_natstim.fig": "a1d21c36e0aae1976b3ff1834660ad464b3357e2b71e00590ac0ee0974280bf7",
}
# Time constants, feedback gain and sign asymmetry from the published
# methods, not estimated from the behaviour of the observation room.
units = {"L1": (0.0127, 0.165, 8, 0.0277), "L2": (0.0131, 0.561, 12.7, 0.169)}


def load(name):
    p = cache / "responses" / name
    p.parent.mkdir(exist_ok=True)
    data = fetch(p, base + name)
    assert hashlib.sha256(data).hexdigest() == files[name]
    return loadmat(p, simplify_cells=True)


def voltage(x, dt, k, gains=(1.0, 1.0), feedback=True):
    tv, ty, w, g = units[k]
    v = y = 0.0
    r = []
    for c in x:
        current = c * gains[int(c > 0)]
        # Simultaneous forward Euler as in their analysis. v is depolarization,
        # y collects unresolved recurrent and cell-intrinsic feedback.
        v, y = v - dt / tv * (
            v + (w * y if feedback else 0.0) + current
        ), y + dt / ty * (-y + v * (1 - g if v > 0 else g))
        r.append(v)
    return np.array(r)


def r2(x, y):
    return round(float(1 - ((x - y) ** 2).sum() / ((x - x.mean()) ** 2).sum()), 6)


def fit_amplitude(target, raw):
    # Homogeneous in positive gain separately for a single flash of each
    # polarity. Estimate the two scales and only one shared fluorescence zero
    # analytically. No natural images, social data or motor output enter here.
    A = np.zeros((raw.size, 3))
    for j, q in enumerate(raw):
        A[j * q.size : (j + 1) * q.size, j] = q
    A[:, -1] = 1
    coef = np.linalg.lstsq(A, target.ravel(), rcond=None)[0]
    assert min(coef[:2]) > 0
    return coef


def flash(k):
    data = load(k + "_highLum.mat")
    # The records are fluorescence changes. ASAP2f has the opposite sign to
    # voltage. The authors' notebook maps dark to row 0 and bright to row 1.
    target = -data["meanResp"]
    lo = -load(k + "_lowLum.mat")["meanResp"]
    dt = float(data["t"][1] - data["t"][0])
    assert target.shape == lo.shape == (2, 63) and abs(dt * 120 - 1) < 1e-9
    x = np.zeros(63)
    # Explicitly distinguish the article's nominal 20 ms from the notebook
    # representation at 120 Hz (samples 2 through 4 inclusive).
    x[2:5] = 1.0
    raw = np.stack([voltage(x * v, dt, k) for v in (-1, 1)])
    gains = fit_amplitude(target, raw)
    pred = gains[:2, None] * raw + gains[2]
    no = np.stack([voltage(x * v, dt, k, gains, False) for v in (-1, 1)]) + gains[2]
    rel = gains[:2] / gains[:2].mean()
    results = dict(
        tauV=units[k][0],
        tauY=units[k][1],
        w=units[k][2],
        g=units[k][3],
        dark=round(float(rel[0]), 10),
        bright=round(float(rel[1]), 10),
        reporterGains=gains.round(10).tolist(),
        pulseOrder=["dark", "bright"],
        highR2=[r2(d, v) for d, v in zip(target, pred)],
        feedbackOffR2=[r2(d, v) for d, v in zip(target, no)],
        lowR2=[r2(d, v) for d, v in zip(lo, pred)],
        lowPearson=[round(float(np.corrcoef(d, v)[0, 1]), 6) for d, v in zip(lo, pred)],
        peakMs=np.round(
            data["t"][[target[0].argmax(), target[1].argmin()]] * 1000, 4
        ).tolist(),
        rebound=[
            round(float(target[0, 5:].min()), 7),
            round(float(target[1, 5:].max()), 7),
        ],
    )
    return results


def scores(v, t, cells):
    # r^2 after aligning the mean and scale only, as in Fig. 6. Interpreted
    # as a shape comparison, not an absolute prediction of membrane voltage.
    corr = float(np.corrcoef(v, t)[0, 1])
    bycell = np.array([np.corrcoef(v, x)[0, 1] for x in cells])
    assert np.isfinite(bycell).all()
    return dict(
        r=round(corr, 6),
        r2=round(corr * corr, 6),
        medianROI=round(float(np.median(bycell)), 6),
        positiveROI=int((bycell > 0).sum()),
    )


def natural(layer):
    q = load("L2_2s_natstim_corrected_fixedtiming.mat")
    s = load("L2_2s_natstim.fig")["hgS_070000"]["children"][1]["children"][0][
        "properties"
    ]
    response = -q["meanResp_fixed"]
    cells = -q["indivResp_fixed"]
    t = q["t_fixed"]
    dt = float(t[1] - t[0])
    assert response.shape == t.shape == (708,) and cells.shape == (52, 708)
    current = np.interp(t, s["XData"], s["YData"]) * 2 - 1
    gains = (layer["dark"], layer["bright"])
    off = voltage(current, dt, "L2", gains, False)
    full = voltage(current, dt, "L2", gains)
    out = {}
    # Published delay, plus a check at the authors' notebook offset.
    for shift in [int(round(0.0167 / dt)), 5]:
        out[shift] = dict(ms=round(dt * shift * 1000, 6))
        for name, arr in [
            ("feedback", full),
            ("noFeedback", off),
            ("intensity", -current),
        ]:
            out[shift][name] = scores(arr[:-shift], response[shift:], cells[:, shift:])
    return dict(n=len(t), detectors=len(cells), samples=out)


def build():
    r = {k: flash(k) for k in units}
    data = dict(
        source=base,
        hashes=files,
        transductionDelay=0.0167,
        coefficientSource="Pang et al. Fig. 3B",
        cells=r,
        natural=natural(r["L2"]),
    )
    write("lamina.json", data)
    print(r, data["natural"])


if __name__ == "__main__":
    build()
