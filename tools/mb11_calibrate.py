"""Independent current-clamp calibration and held-out checks. No attack counts in the estimator."""
from pathlib import Path
from statistics import mean, median
from mb11_source import out, root, save
import json, math, sys


def linear(x, y, target):
    for i, value in enumerate(x):
        if value == target:
            return y[i]
        if value > target:
            if not i:
                return None
            return y[i - 1] + (y[i] - y[i - 1]) * (target - x[i - 1]) / (
                value - x[i - 1]
            )
    return None


def fit(x, y):
    groups = {}
    for current, rate in zip(x, y):
        groups.setdefault(rate, []).append(current)
    doses = sorted(groups)
    amps = [mean(groups[k]) for k in doses]
    assert all(a < b for a, b in zip(amps, amps[1:]))
    return lambda target: linear(doses, amps, target)


def curves(d, exclude=-1):
    return {
        s: [mean(c) for j, c in enumerate(zip(*d[s]["rate"])) if j != exclude]
        for s in ("fed", "hungry")
    }


def estimate(x, Y):
    low = fit(x, Y["fed"])
    high = fit(x, Y["hungry"])
    pairs = []
    for hn in (15, 20, 25, 30):
        a, b = low(hn), high(hn)
        if a is None or b is None:
            continue
        pairs.append([hn, a, b, a / b])
    assert len(pairs) >= 2
    return median(q[-1] for q in pairs), pairs


def compute(d):
    current = d["pA"]
    means = curves(d)
    ratio, iso = estimate(current, means)
    # Drop both states at the same input to prevent reading through the paired mean.
    byAmplitude = []
    for j, inc in enumerate(current):
        levels = [a for i, a in enumerate(current) if i != j]
        vals = curves(d, j)
        k, pts = estimate(levels, vals)
        byAmplitude.append(
            dict(
                current=inc,
                observed=means["hungry"][j],
                fed=linear(levels, vals["fed"], inc),
                direct=linear(levels, vals["hungry"], inc),
                gain=linear(levels, vals["fed"], inc * k),
                alpha=k,
            )
        )
    errors = {}
    for p in ("fed", "direct", "gain"):
        subset = [r for r in byAmplitude if r[p] is not None]
        errors[p] = [len(subset), mean(abs(q["observed"] - q[p]) for q in subset)]
    common = [
        r
        for r in byAmplitude
        if all(r[k] is not None for k in ("fed", "direct", "gain"))
    ]
    overlap = {
        p: mean(abs(q["observed"] - q[p]) for q in common)
        for p in ("fed", "direct", "gain")
    }
    # Leave out all 14 observations of the same recorded row at once.
    byAnimal = []
    for s in ("fed", "hungry"):
        r = d[s]["rate"]
        for j, individual in enumerate(r):
            same = r[:j] + r[j + 1 :]
            both = same + d["fed" if s == "hungry" else "hungry"]["rate"]

            def diff(v):
                return mean(
                    abs(pred - mean(col)) for pred, col in zip(individual, zip(*v))
                )

            byAnimal.append(dict(group=s, row=j, pooled=diff(both), state=diff(same)))
    animal = {key: mean(i[key] for i in byAnimal) for key in ("pooled", "state")}
    # Conditional first latency. Missing when there was no evoked response.
    timing = {}
    for s in ("fed", "hungry"):
        assert not d[s]["reportedDifference"]
        lst = []
        for j, items in enumerate(zip(*d[s]["latencyS"])):
            vals = [x * 1000 for x in items if x is not None]
            assert len(vals) == sum(x[j] > 0 for x in d[s]["rate"])
            lst.append(dict(n=len(vals), ms=mean(vals), medianMS=median(vals)))
        timing[s] = lst
    return dict(
        iso=iso,
        ratio=ratio,
        amplitudes=byAmplitude,
        errors=errors,
        overlap=overlap,
        nShared=len(common),
        animals=byAnimal,
        mae=animal,
        latency=timing,
    )


def main():
    d = json.loads((out / "electrical.json").read_text())["iv"]
    value = compute(d)
    assert all(y > x for x, y in zip(curves(d)["fed"], curves(d)["hungry"]))
    print(
        "factor",
        value["ratio"],
        "common",
        value["nShared"],
        value["overlap"],
        "animals",
        value["mae"],
    )
    save(out / "heldout.json", value)
    save(root / "mushroom/gain.json", dict(ratio=value["ratio"]))


if __name__ == "__main__":
    main()
