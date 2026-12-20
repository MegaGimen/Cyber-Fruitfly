"""Independent streaming read of the three author-published CSV files.

Reproduce fly-level means for Fig. 3K and Fig. 4B. Only the selected
columns are resident, one recording at a time. The source is CC0.
"""
from pathlib import Path
import gzip, math, json, hashlib, sys
from array import array
from collections import Counter, defaultdict
from bisect import bisect_left
from argparse import ArgumentParser
from statistics import fmean

root = Path(__file__).resolve().parents[1]
digest = {}
ap = ArgumentParser()
ap.add_argument("input", type=Path)
ap.add_argument("--only", choices=["motion", "removal"])
ap.add_argument("--check", action="store_true")
args = ap.parse_args()


def trimmed(x):
    return round(x, 9)


def number(x):
    return float(x) if x else math.nan


def series(file, keys, numeric):
    path = args.input / (file + ".csv.gz")
    by = hashlib.sha256()
    # Numeric CSV with no quoted body fields. A discontinuity in timestamp
    # starts a separate local time series even if the fly identity repeats.
    t = None
    seen = set()
    n = 0
    with gzip.open(path) as stream:
        h = next(stream)
        by.update(h)
        cols = h.decode().strip().split(",")
        key = [cols.index(k) for k in keys]
        use = [cols.index(k) for k in numeric]
        fly = cols.index("flying_bool") if file == "ablation" else -1
        variant = cols.index("trial_type") if fly != -1 else -1
        discarded = Counter()
        for line in stream:
            by.update(line)
            row = line.rstrip(b"\r\n").split(b",")
            assert len(row) == len(cols)
            n += 1
            if variant != -1 and row[variant] == b"upRT":
                discarded["upRT"] += 1
                continue
            k = tuple(row[j].decode("ascii") for j in key)
            if t != k:
                if t is not None:
                    yield t, b
                if k in seen:
                    raise ValueError(f"Noncontiguous key {k}")
                seen.add(k)
                t = k
                b = [array("d") for _ in use]
            for i, j in enumerate(use):
                if j == fly:
                    assert row[j] in (b"True", b"False")
                    v = int(row[j] == b"True")
                else:
                    v = number(row[j])
                b[i].append(v)
        if t is not None:
            yield t, b
    digest[file] = dict(
        sha256=by.hexdigest(), rows=n, recordings=len(seen), ignored=discarded
    )


def windows(ts, pattern, key, width):
    t = None
    lo, hi = key - width, key + width
    for i, v in enumerate(pattern):
        if lo <= v < hi:
            if t is None:
                t = i
        elif t is not None:
            if i - t >= 2:
                yield ts[t], ts[i - 1]
            t = None
    if t is not None and len(ts) - t >= 2:
        yield ts[t], ts[-1]


def mean(x):
    v = [y for y in x if math.isfinite(y)]
    if not v:
        raise ValueError("empty mean")
    return fmean(v)


def interp(ts, vals, lo, hi, a, b, count):
    # The authors resample at evenly spaced points including both endpoints
    # and leave out-of-domain points missing.
    lower = bisect_left(ts, lo)
    past = bisect_left(ts, hi)
    q = [(ts[j] - lo, vals[j]) for j in range(lower, past) if math.isfinite(vals[j])]
    tx = [z[0] for z in q]
    y = [z[1] for z in q]
    assert len(tx) >= 2 and all(u <= v for u, v in zip(tx, tx[1:]))
    result = []
    for i in range(count):
        t = a + i * (b - a) / (count - 1) - lo
        j = bisect_left(tx, t)
        if j == len(tx):
            v = math.nan
        elif t == tx[j]:
            v = y[j]
        elif not j:
            v = math.nan
        else:
            v = y[j - 1] + (t - tx[j - 1]) * (y[j] - y[j - 1]) / (tx[j] - tx[j - 1])
        result.append(v)
    return result


def tuning():
    calcium = {}
    rates = Counter()
    for key, (ts, signal, hz) in series(
        "fluorescence", ["fly_id", "trial_num"], ["frameTimes", "dFF", "imRateHz"]
    ):
        calcium[key] = (ts, signal)
        rates.update(hz)
        assert all(u <= v for u, v in zip(ts, ts[1:]))
    target = sum(rates.values()) // 2
    rate = next(
        hz
        for hz, count in sorted(rates.items())
        if sum(n for r, n in rates.items() if r <= hz) > target
    )
    count0, count1, late = int(0.5 * rate), int(3 * rate), int(rate)
    by = defaultdict(lambda: defaultdict(list))
    outcomes = []
    # Stimulus voltages and signed display values in fig3/params.yaml.
    conditions = {
        -5.5: 112.5,
        -4.0: 75,
        -3.0: 37.5,
        -2.0: 25,
        -1.0: 12.5,
        6.0: 0,
        1.0: -12.5,
        2.0: -25,
        3.0: -37.5,
        4.0: -75,
        5.5: -112.5,
    }
    seen = set()
    for key, (ts, volts, tracking, puff, wing) in series(
        "movements",
        ["fly_id", "trial_num"],
        ["timeVec", "AuxPhidgAO1", "aux_kinefly_filt", "air_puff", "L+R_filt"],
    ):
        if key not in calcium:
            raise ValueError("unmatched wing signals")
        seen.add(key)
        x, v = calcium[key]
        assert all(a <= b for a, b in zip(ts, ts[1:]))
        for code, speed in conditions.items():
            for start, end in windows(ts, volts, code, 0.2):
                lo, hi = start - 0.5, end + 1
                insufficient = bisect_left(x, start) - bisect_left(x, lo) <= 1
                lost = any(
                    v < 0.14
                    for v in tracking[bisect_left(ts, lo) : bisect_left(ts, hi)]
                )
                air = any(
                    v > 2 for v in puff[bisect_left(ts, lo - 1) : bisect_left(ts, hi)]
                )
                row = dict(
                    fly=key[0],
                    trial=key[1],
                    code=code,
                    speed=speed,
                    start=start,
                    end=end,
                    excluded=dict(short=insufficient, stopped=lost, puff=air),
                )
                if not (insufficient or lost or air):
                    a = interp(x, v, lo, end, lo, end, count0 + count1)
                    b = interp(ts, wing, lo, end, lo, end, count0 + count1)
                    q = (
                        mean(a[-late:]) - mean(a[:count0]),
                        mean(b[-late:]) - mean(b[:count0]),
                    )
                    by[code][key[0]].append(q)
                    row.update(calcium=trimmed(q[0]), stroke=trimmed(q[1]))
                outcomes.append(row)
    assert seen == calcium.keys()
    table = []
    for code, speed in conditions.items():
        values = [
            dict(
                fly=key,
                count=len(rows),
                calcium=trimmed(mean(q[0] for q in rows)),
                stroke=trimmed(mean(q[1] for q in rows)),
            )
            for key, rows in sorted(by[code].items())
        ]
        keep = sum(q["count"] for q in values)
        total = sum(q["code"] == code for q in outcomes)
        q = dict(
            code=code,
            speed=speed,
            n=len(values),
            total=total,
            kept=keep,
            calcium=trimmed(mean(y["calcium"] for y in values)),
            stroke=trimmed(mean(y["stroke"] for y in values)),
            flies=values,
        )
        table.append(q)
        print(speed, len(values), keep, total, q["calcium"], q["stroke"], flush=True)
    return dict(
        rate=rate, pre=count0, stim=count1, late=late, table=table, events=outcomes
    )


def ablation():
    outcomes = []
    measurements = defaultdict(lambda: defaultdict(lambda: defaultdict(list)))
    for key, (ts, pat, stopped, l, r) in series(
        "ablation",
        ["driver", "fly_id", "trial_num", "trial_type"],
        ["timeVec", "patV", "flying_bool", "LWF", "RWF"],
    ):
        group, fly, trial, arm = key
        assert all(a <= b for a, b in zip(ts, ts[1:]))
        for start, end in windows(ts, pat, 5.5, 0.25):
            row = dict(group=group, fly=fly, trial=trial, arm=arm, start=start, end=end)
            for label, before, after in [
                ("baseline", 2.0, 1.0),
                ("response", 0.5, 0.5),
            ]:
                lo = start - before
                if any(stopped[bisect_left(ts, lo) : bisect_left(ts, end + 1.0)]):
                    continue
                n = int((before + after + 3) * 100)
                t0 = int(before * 100)
                a, b = (
                    interp(ts, x, lo, end + after, lo, start + 3 + after, n)
                    for x in (l, r)
                )
                rest = mean(a[:t0]) + mean(b[:t0])
                during = mean(i + j for i, j in zip(a[t0 : t0 + 300], b[t0 : t0 + 300]))
                value = rest if label == "baseline" else during - rest
                row[label] = trimmed(value)
                measurements[group][label][fly].append(value)
            outcomes.append(row)
    groups = []
    for label in ["baseline", "response"]:
        scores = {}
        for group in ["S000", "S442"]:
            animals = [
                dict(fly=i, count=len(data), value=trimmed(mean(data)))
                for i, data in sorted(measurements[group][label].items())
            ]
            scores[group] = dict(
                n=len(animals),
                total=sum(q["group"] == group for q in outcomes),
                kept=sum(q["count"] for q in animals),
                value=trimmed(mean(q["value"] for q in animals)),
                flies=animals,
            )
        change = scores["S442"]["value"] / scores["S000"]["value"] - 1
        print(
            label,
            [(v["n"], v["kept"], v["value"]) for v in scores.values()],
            change,
            flush=True,
        )
        groups.append(dict(method=label, arms=scores, relative=trimmed(change)))
    return dict(analysis=groups, events=outcomes)


if __name__ == "__main__":
    for name, fn in [("motion", tuning), ("removal", ablation)]:
        if args.only and name != args.only:
            continue
        digest.clear()
        d = fn()
        destination = root / "results/night" / ("measurement-" + name + ".json")
        raw = (
            json.dumps(
                dict(dataset="10.22002/j5ncb-76c22", files=digest, **d),
                indent=2,
                allow_nan=False,
            )
            + "\n"
        )
        if args.check:
            assert destination.read_text() == raw
        else:
            destination.write_text(raw)
        print(digest, flush=True)
