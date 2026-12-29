"""Audit measured wingbeat amplitudes against concurrent muscle recordings.

This is a descriptive calibration check, not a fit to any simulated action.
Estimate within-session effects with equal session weight. Retain the
paired wing as a control. The coefficients are in degrees / measured unit.
"""

import argparse
import json
from pathlib import Path

import numpy as np
from hinge_sample import get_digest, home, muscles, url

path = Path(__file__).resolve().parents[1] / "results/audit/hinge_motion.json"
columns = muscles + ["frequencyHz"]
targets = ["leftDeg", "rightDeg", "differenceDeg"]
ax = ["iii1", "iii3"]
ix = [columns.index(s) for s in ax]


def amplitude(signal, limits):
    return np.array(
        [
            np.degrees(np.ptp(signal[a:b])) if (0 <= a < b <= len(signal)) else np.nan
            for a, b in limits
        ]
    )


def quantiles(v):
    return np.quantile(v, [0, 0.05, 0.5, 0.95, 1]).tolist()


def inspect(row, selection, nonoverlap, audit=False):
    assert get_digest(row) == selection["sha256"]
    freq = row["freq"]
    segments = row["s1_s2"]
    period = row["T"]
    time = row["t_wbs"]
    x = np.column_stack([row[k + "_wbs"] for k in muscles] + [freq])
    n = len(x)
    assert segments.shape == (n, 2) and n == selection["count"]
    exact = np.all(np.isfinite(segments), axis=1) & np.all(
        np.round(segments) == segments, axis=1
    )
    seg = np.nan_to_num(segments, nan=-1.0).astype(int)
    left = amplitude(row["phi_wing_L"], seg)
    right = amplitude(row["phi_wing_R"], seg)
    y = np.column_stack([left, right, left - right])
    valid = (
        exact
        & np.all(np.isfinite(x), axis=1)
        & np.all(np.isfinite(y), axis=1)
        & np.isfinite(time)
        & (period > 0)
        & (freq > 0)
    )
    repetitions = np.zeros(n, dtype=bool)
    previous = -1
    for i, (a, b) in enumerate(seg):
        if not valid[i]:
            continue
        if a < previous:
            repetitions[i] = True
        else:
            previous = b
    if nonoverlap:
        valid &= ~repetitions
    if audit:
        # Exploratory audit after finding angle wraparounds and zero
        # periods. Use the published frequency range in thesis section
        # 4.1 and exclude adjacent samples that cross the angle branch.
        # Neither this reanalysis nor any observations enter the controller.
        valid &= (freq >= 150) & (freq <= 250)
        for name in ("phi_wing_L", "phi_wing_R"):
            phi = row[name]
            for k in np.flatnonzero(valid):
                a, b = seg[k]
                if np.any(np.abs(np.diff(phi[a:b])) > np.pi):
                    valid[k] = False
        if not np.any(valid):
            return {
                **selection,
                "analyzed": 0,
                "issue": "no intervals after exploratory quality check",
            }, None
    assert np.any(valid)
    duration = seg[:, 1] - seg[:, 0]
    details = {
        **selection,
        "analyzed": int(valid.sum()),
        "overlap": int(repetitions.sum()),
        "frequencyHz": quantiles(freq[valid]),
        "frameRateHz": quantiles(duration[valid] / period[valid]),
        "periodError": float(np.max(np.abs((period * freq)[valid] - 1.0))),
        "leftDeg": quantiles(left[valid]),
        "rightDeg": quantiles(right[valid]),
        "leftUnder5": int((left[valid] < 5).sum()),
        "rightUnder5": int((right[valid] < 5).sum()),
        "iii1LowVariance": bool(np.std(x[valid, ix[0]]) < 0.01),
    }
    x = x[valid]
    y = y[valid]
    x = x - np.mean(x, axis=0)
    y = y - np.mean(y, axis=0)

    def cor(a, b):
        s = np.linalg.norm(a) * np.linalg.norm(b)
        return float(np.dot(a, b) / s) if s > 0 else None

    details["association"] = {
        m: {q: cor(x[:, i], y[:, j]) for j, q in enumerate(targets)}
        for m, i in zip(ax, ix, strict=True)
    }
    return details, (x, y)


def fit(rows, selected):
    xx = []
    yy = []
    for x, y in rows:
        xx.append(x[:, selected] / np.sqrt(len(x)))
        yy.append(y / np.sqrt(len(y)))
    return np.linalg.lstsq(np.vstack(xx), np.vstack(yy), rcond=None)[0]


def score(fitrows, evalrows, selected, ref):
    c = fit(fitrows, selected)
    clean = np.array(
        [np.mean((y - x[:, selected] @ c) ** 2, axis=0) for x, y in evalrows]
    )
    per = np.mean(clean, axis=0)
    data = {
        "rSquared": dict(zip(targets, 1 - per / ref, strict=True)),
        "rmseDeg": dict(zip(targets, np.sqrt(per), strict=True)),
        "coefficients": {
            columns[i]: dict(zip(targets, c[j], strict=True))
            for j, i in enumerate(selected)
        },
    }
    return data, clean


def table(assignments, nonoverlap, audit=False):
    detail = []
    train = []
    test = []
    for label, meta in assignments.items():
        if "missing" in meta:
            detail.append(meta)
            continue
        assert meta["held"] == (meta["index"] % 4 == 3)
        with np.load(home / "segments" / f"{label}.npz", allow_pickle=False) as row:
            d, xy = inspect(row, meta, nonoverlap, audit)
        detail.append(d)
        if xy is not None:
            (test if meta["held"] else train).append(xy)
    valid = [q for q in detail if q.get("analyzed")]
    ref = np.mean([np.mean(y * y, axis=0) for _, y in test], axis=0)
    summary = {
        "trainSessions": len(train),
        "heldSessions": len(test),
        "wbs": sum(q["count"] for q in valid),
        "usable": sum(q["analyzed"] for q in valid),
        "overlap": sum(q["overlap"] for q in valid),
        "quietIII1": sum(q["iii1LowVariance"] for q in valid),
        "leftUnder5": sum(q["leftUnder5"] for q in valid),
        "rightUnder5": sum(q["rightUnder5"] for q in valid),
        "minMaxHz": [
            min(v["frequencyHz"][0] for v in valid),
            max(v["frequencyHz"][-1] for v in valid),
        ],
        "minMaxLeftDeg": [
            min(v["leftDeg"][0] for v in valid),
            max(v["leftDeg"][-1] for v in valid),
        ],
    }
    full = list(range(len(columns)))
    base = [i for i in full if i not in ix]
    factors = {
        "all": full,
        "withoutPair": base,
        "withoutThree": [i for i in full if "iii" not in columns[i]],
        "frequencyOnly": [full[-1]],
        "pairAndFrequency": [*ix, full[-1]],
    }
    check = {}
    for name, features in factors.items():
        summary[name], check[name] = score(train, test, features, ref)
    diff = check["withoutPair"] - check["all"]
    summary["lowerSquaredErrorWithPair"] = dict(
        zip(targets, np.sum(diff > 0, axis=0).tolist(), strict=True)
    )
    summary["meanSquaredErrorReductionDeg2"] = dict(
        zip(targets, np.mean(diff, axis=0).tolist(), strict=True)
    )
    # Resample whole sessions, never individual strokes. The interval is
    # descriptive because sessions may be from the same animal.
    rng = np.random.default_rng(249200)
    draws = rng.integers(len(test), size=(2000, len(test)))
    q = np.quantile(diff[draws].mean(axis=1), [0.025, 0.975], axis=0)
    summary["resampledSessionIntervalDeg2"] = dict(
        zip(targets, q.T.tolist(), strict=True)
    )
    summary["leaveOutFitSession"] = {}
    approx = np.array(
        [fit(train[:j] + train[j + 1 :], full) for j in range(len(train))]
    )
    for m, i in zip(ax, ix, strict=True):
        summary["leaveOutFitSession"][m] = {
            t: quantiles(approx[:, i, j]) for j, t in enumerate(targets)
        }
    return detail, summary


def natural(v):
    if isinstance(v, list):
        return [natural(x) for x in v]
    if isinstance(v, dict):
        return {k: natural(a) for k, a in v.items()}
    if isinstance(v, (np.floating, float)):
        return round(float(v), 8)
    return v


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    opts = parser.parse_args()
    manifest = json.loads((home / "index.json").read_bytes())
    assert sorted(v["index"] for v in manifest.values()) == list(range(74)), (
        "Acquisition is not complete"
    )
    sessions, primary = table(manifest, False)
    _, independent = table(manifest, True)
    exploratory, alt = table(manifest, True, True)
    alt["sessionCounts"] = [q.get("analyzed", 0) for q in exploratory]
    summary = natural(
        {
            "doi": "10.22002/aypcy-ck464",
            "source": url,
            "units": "Raw recorded muscle trace by wingbeat, frequency in Hz and wing excursion in degrees. Each session centered separately. This tests concurrent variation during flight only.",
            "protocol": "First numbered available movie per session. Every fourth HDF5 session in sorted key order is held out. s1_s2 bounds use zero-based half-open slices. Quantiles 0/5/50/95/100 percent. No behavioral control.",
            "primary": primary,
            "exploratory150to250NoAngleWrap": alt,
            "removeOverlappingWindows": independent,
            "sessions": sessions,
        }
    )
    text = json.dumps(summary, indent=2, allow_nan=False) + "\n"
    if opts.check:
        assert text == path.read_text()
    else:
        path.write_text(text)
    for key in ["primary", "removeOverlappingWindows"]:
        o = summary[key]
        print(
            key,
            o["usable"],
            o["heldSessions"],
            o["minMaxHz"],
            o["minMaxLeftDeg"],
            o["leftUnder5"],
        )
        for k in (
            "all",
            "withoutPair",
            "withoutThree",
            "frequencyOnly",
            "pairAndFrequency",
        ):
            print(k, o[k]["rSquared"])
        for k in ax:
            print(k, o["all"]["coefficients"][k])
        print(o["resampledSessionIntervalDeg2"])
