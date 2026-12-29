"""Fit optical response shapes using only Ppk28 physiology, no simulated trajectory."""

import argparse
import hashlib
import io
import json
import math
from pathlib import Path
from statistics import mean

import numpy as np
from dew_data import fetched
from dew_taste import assets
from openpyxl import load_workbook
from scipy.optimize import minimize_scalar

root = Path(__file__).resolve().parents[1]
ref = json.loads((root / "thirst_circuit/water_state.json").read_text())
electric = json.loads((root / "thirst_circuit/water_tail.json").read_text())
profile = np.array(electric["observationsHz"])
chosen = electric["models"][electric["chosen"]]["model"]
step = electric["binSeconds"]
dt = 1.2
substeps = round(dt / step)
assert len(profile) == 10 and abs(substeps * step - dt) < 1e-12
gains = {
    "control": 1.0,
    "high": ref["high"] / ref["regular"],
    "fed": 1.0,
    "dry": ref["dryControlRatio"],
}


def read():
    pmc, key, sha = assets[1]
    assert pmc == "9292995" and ref["sha256"] == sha
    raw = fetched(key, ref["source"], sha)
    assert hashlib.sha256(raw).hexdigest() == sha
    with io.BytesIO(raw) as data:
        b = load_workbook(data, data_only=True, read_only=True)
        control = list(b["ppk28_Psuedodessicated"].values)
        fed = list(b["ppk28_Dessicated"].values)
        b.close()
    ids = {
        "control": [f"Fly{i}_1hrregAHL_water" for i in range(1, 11)],
        "high": [f"Fly{i}_pseudodess_water" for i in range(1, 11)],
        "fed": [f"Fly{i}_fed_water" for i in range(1, 9)],
        "dry": [f"Fly{i}_2hrdess_water" for i in range(1, 6)],
    }
    ids["dry"][2] = "Fly3_2hrdesss_water"
    curves = {}
    for k, grp in ids.items():
        tab = control if k in ("control", "high") else fed
        values = np.array(
            [[r[tab[1].index(label)] for r in tab[2:]] for label in grp], dtype=float
        )
        assert (
            values.shape == (len(grp), 55)
            and np.all(np.isfinite(values))
            and len(set(grp)) == len(grp)
        )
        assert all(tab[1].count(label) == 1 for label in grp)
        assert [r[0] for r in tab[2:] if r[2] == 1] == list(range(20, 26))
        assert all(abs(i * dt - r[1]) < 1e-8 for i, r in enumerate(tab[2:]))
        curves[k] = values - values[:, 10:20].mean(axis=1)[:, None]
    for k in ("control", "high"):
        assert (
            abs(
                curves[k][:, 20:26].mean()
                - ref["regular" if k == "control" else "high"]
            )
            < 1e-10
        )
    return ids, curves


def tail(t):
    return chosen["floor"] + sum(
        p["A"] * math.exp(-t / p["tau"]) for p in chosen["terms"]
    )


def electrode(i):
    if i < len(profile):
        return profile[i]
    return profile[-1] * tail((i + 0.5) * step) / tail(len(profile) * step)


def opt(loss):
    res = minimize_scalar(
        loss, bounds=(0.0, 1.0), method="bounded", options={"xatol": 1e-11}
    )
    assert res.success
    return min((0.0, float(res.x), 1.0), key=loss)


def fall(series, start, end):
    # One common decay coefficient, estimated only on the poststimulus
    # fall. Anchor at the first sample so there is no fitted baseline.
    y = series[start : end + 1]
    x = np.arange(len(y))
    value = opt(lambda z: np.sum((y - y[0] * z**x) ** 2))
    assert 0 < value < 1
    return float(-dt / math.log(value))


def terminal(x, u):
    # r/(K+r) with u=mean/(K+mean). Scale cancels out in the
    # physiological regression. Keep both linear and saturated limits.
    return x / (1 - u + u * x / profile.mean())


def kernel(timescale, count):
    # Remainder of the prior frame plus 6 integrated 200ms electrical bins.
    a = math.exp(-step / timescale)
    v = np.array([electrode(i) for i in range(count * substeps)]).reshape(
        count, substeps
    )
    weights = (1 - a) * a ** np.arange(substeps - 1, -1, -1)
    return a**substeps, v, weights


def predict(u, op):
    fade, hz, k = op
    q = terminal(hz, u) @ k
    # A fresh control patch exposed to water for 2s has unchanged crude
    # input dose in all alternatives. Electrode samples remain unaltered.
    q *= profile.mean() / terminal(profile, u).mean()
    for j in range(1, len(q)):
        q[j] += fade * q[j - 1]
    return q


def compare(control, others, start=25, end=31, count=5):
    y = control.mean(axis=0)
    tau = fall(y, start, end)
    op = kernel(tau, count)
    decay = op[0] ** np.arange(1, count + 1)

    def measure(u, detail=False):
        scale = predict(u, op)
        target = y[20 : 20 + count] - y[19] * decay
        factor = max(0, float(np.dot(target, scale) / np.dot(scale, scale)))
        pred = factor * scale
        if not detail:
            return float(np.mean((pred - target) ** 2))
        result = {}
        for key, vs in {"control": control, **others}.items():
            expected = vs[:, 19:20] * decay + pred[None, :] * gains[key]
            delta = vs[:, 20 : 20 + count] - expected
            result[key] = {
                "rmseMean": float(np.sqrt(np.mean(delta.mean(axis=0) ** 2))),
                "rmseFly": float(np.sqrt(np.mean(delta**2))),
                "trace": vs[:, 19:32].mean(axis=0).tolist(),
                "prediction": expected.mean(axis=0).tolist(),
            }
        return {"opticalScale": factor, "scores": result}

    u = opt(measure)
    r = terminal(profile, u)
    r = r * profile.mean() / r.mean()
    return {
        "tauEffective": tau,
        "fallWindow": [start, end],
        "steps": count,
        "fraction": u,
        "halfFrequencyHz": float(profile.mean() * (1 - u) / u) if u else None,
        "fixedDoseHz": r.tolist(),
        "linear": measure(0.0, True),
        "fitted": measure(u, True),
        "constant": measure(1.0, True),
    }


def reproduce():
    ids, values = read()
    ctrl = values["control"]
    other = {k: x for k, x in values.items() if k != "control"}
    main = compare(ctrl, other)
    leave = []
    for j in range(len(ctrl)):
        q = compare(np.delete(ctrl, j, axis=0), {"control": ctrl[j : j + 1]})
        leave.append(
            [q["fraction"], q["tauEffective"]]
            + [
                q[k]["scores"]["control"]["rmseFly"]
                for k in ("linear", "fitted", "constant")
            ]
        )
    assert abs(mean(main["fixedDoseHz"]) - profile.mean()) < 1e-10
    # The alternative treats the boundary sample as part of the rise,
    # estimating the time scale after that sample. No overlap in fitting.
    contrasts = [
        compare(ctrl, other, start, end, n)
        for start, end, n in [(26, 31, 5), (25, 29, 5), (25, 33, 5), (26, 32, 6)]
    ]
    return {
        "source": ref["source"],
        "sha256": ref["sha256"],
        "reference": electric["article"],
        "electrodeHz": profile.tolist(),
        "scope": "Fit only regular AHL. High and dry amplitude ratios come from prior work. Post-water decay includes the unknown duration of continued neuronal calcium. Optical saturation and terminal transfer cannot be separated from these data.",
        "sampleSeconds": dt,
        "names": ids,
        "baseline": [10, 19],
        "major": main,
        "boundary": contrasts,
        "leaveOneOutColumns": [
            "fitFraction",
            "tauS",
            "linearError",
            "saturationError",
            "constantError",
        ],
        "leaveOneOut": leave,
    }


def rounded(d):
    if isinstance(d, dict):
        return {k: rounded(v) for k, v in d.items()}
    if isinstance(d, list):
        return [rounded(v) for v in d]
    if type(d) in (float, np.float64):
        return round(float(d), 8)
    return d


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    data = rounded(reproduce())
    out = root / "audit/ppk_terminal_time.json"
    text = json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    if args.check:
        assert out.read_text() == text
    else:
        out.write_text(text)
    z = data["major"]
    # Only the independent frequency estimate and its uncertainty alternative
    # belong in the animal. No optical traces or clocked behavior are read.
    refit = root / "thirst_circuit/ppk_transfer.json"
    tiny = {
        "paper": ref["doi"],
        "input": electric["article"],
        "sourceSHA256": ref["sha256"],
        "halfFrequencyHz": z["halfFrequencyHz"],
        "edgeHz": data["boundary"][-1]["halfFrequencyHz"],
    }
    compact = json.dumps(tiny, indent=2, allow_nan=False) + "\n"
    if args.check:
        assert refit.read_text() == compact
    else:
        refit.write_text(compact)
    for y in [z] + data["boundary"]:
        print(
            y["fallWindow"],
            y["steps"],
            y["tauEffective"],
            y["fraction"],
            y["halfFrequencyHz"],
        )
    print(z["fixedDoseHz"])
    for k in gains:
        print(
            k,
            *[z[v]["scores"][k]["rmseMean"] for v in ("linear", "fitted", "constant")],
        )
    print("leave one out", np.mean(data["leaveOneOut"], axis=0))
