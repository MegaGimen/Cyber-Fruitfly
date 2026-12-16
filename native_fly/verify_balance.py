"""Independent, offline checks of the published rotation records (stdlib only)."""
from pathlib import Path
from statistics import median
import csv
import gzip
import json
import math
import struct

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "results/balance"


def table(key):
    with (OUT / (key + ".csv")).open() as f:
        return list(csv.DictReader(f))


def verify_maps():
    raw = json.loads((ROOT / "native_fly/balance.json").read_text())
    atlas = raw["fanc"]
    assert sum(atlas["n"]) == 151
    assert len(atlas["contacts"]) == 5 and all(len(r) == 12 for r in atlas["contacts"])
    assert sum(map(sum, atlas["contacts"])) == 2001
    assert [sum(c) for c in zip(*atlas["contacts"])][:5] == [277, 265, 432, 147, 37]
    tp = raw["tp1"]
    assert tp["mn"] == [802315, 802028]
    assert len(tp["contacts"]) == 43 and [
        sum(x[4] for x in tp["contacts"] if x[3] == i) for i in tp["mn"]
    ] == [132, 117]
    with (ROOT / "tools/flight_data.csv").open() as f:
        ids = list(csv.DictReader(f))
    k = table("kinematics")
    assert len(ids) == len(k) == len({r["asset_id"] for r in ids}) == 866
    assert [r["asset_id"] for r in ids] == [r["asset"] for r in k]
    both = [r for r in k if r["deltaAmp"]]
    assert len(both) == 792
    for row in both:
        assert min(int(row[x]) for x in ("preN", "postN")) >= 72
        assert abs(float(row["deltaAmp"]) - float(row["postAmp"]) + float(row["preAmp"])) < 1e-4
    for key in ["calibration", "before-fold"]:
        calib = table(key)
        train = [r for r in calib if r["test"] == "False"]
        held = [r for r in calib if r["test"] == "True"]
        assert len(train) == 18 and len(held) == 16 and len(calib) == 34
        for var in ["hz", "stroke", "asym"]:
            assert set(r[var] for r in train).isdisjoint({r[var] for r in held})
        for col, out in [("error", "remaining"), ("yaw", "yresid")]:
            assert sum(float(r[out]) ** 2 for r in held) < sum(float(r[col]) ** 2 for r in held)
    print("Sensory maps, wing calibration, 866 records and 792 complete window pairs checked")


def tilt(v, w):
    return math.degrees(math.acos(min(1, max(-1, sum(x * y for x, y in zip(v, w))))))


def verify_recording(name, rows):
    data = gzip.decompress((ROOT / "docs/recordings" / (name + ".bin")).read_bytes())
    n = struct.unpack_from("<I", data)[0]
    m = json.loads(data[4 : 4 + n])
    trial = m["result"]
    a = m["signals"]
    idx = m["columns"].index
    assert len(a) == len(m["reference"]) == 960 and m["nframes"] == 481 and m["nq"] == 109
    assert m["signalDt"] == 0.00025 and m["dt"] == 0.0005 and m["startMs"] == 540
    assert len(data) == 4 + n + 4 * m["nframes"] * m["nq"]
    assert all(len(row) == len(m["columns"]) and all(map(math.isfinite, row)) for row in a)
    assert [r[idx("t_ms")] for r in a] == [540 + 0.25 * i for i in range(960)]
    onset = (trial["pulseMs"] - m["startMs"]) * 4
    assert onset == 240
    assert all(r[idx("pulse")] == (trial["torqueNnm"] if 240 <= i < 252 else 0) for i, r in enumerate(a))
    assert max(r[idx("rawError")] for r in a[:240]) < 0.001
    # Derive the world vertical in body coordinates directly from the joint
    # data. In particular do not accept a replacement trace of a rigid fly.
    start = 4 + n
    for i in range(480):
        pose = struct.unpack_from("<109f", data, start + i * 436)
        assert all(map(math.isfinite, pose))
        w, x, y, z = pose[3:7]
        g = (2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y))
        r = a[2 * i]
        assert max(abs(g[k] - r[k + 1]) for k in range(3)) < 1e-5
        assert max(abs(pose[41 + k] - r[4 + k]) for k in range(2)) < 1e-5
        assert max(abs(pose[21 + 3 * k] - r[idx("wingL") + k]) for k in range(2)) < 1e-5
        err = tilt([v / math.hypot(*g) for v in g], m["reference"][i * 2])
        assert abs(err - r[idx("rawError")]) < 0.004
    raw = [r[idx("rawError")] for r in a]
    avg = [sum(raw[k - 9 : k + 10]) / 19 for k in range(240, 800)]
    assert max(abs(ang - a[240 + j][idx("tiltError")]) for j, ang in enumerate(avg)) < 1e-5
    peak = max(avg[:240])
    assert abs(peak - trial["peakDeg"]) < 1e-5
    outside = [j for j, err in enumerate(avg) if err > max(3, peak * 0.1)]
    settled = (outside[-1] + 1) / 4 if outside and outside[-1] < 500 else None
    assert settled == trial["settleMs"]
    assert sum(r[0] for r in m["contact"]) == trial["contacts"]
    assert sum(r[1] for r in m["contact"]) == trial["wingHits"]
    stable = min(r[3] for r in a) > 0 and not trial["contacts"]
    assert bool(stable and settled is not None and peak > 3) == trial["recovered"]
    matches = [
        r
        for r in rows
        if r["part"] == "paired"
        and r["seed"] == "42"
        and r["cut"] == trial["cut"]
        and r["axis"] == trial["axis"]
        and float(r["torqueNnm"]) == trial["torqueNnm"]
    ]
    assert len(matches) == 1
    for k in ("peakDeg", "minUp", "err40", "err100", "avgErr", "wingHits", "contacts"):
        assert abs(trial[k] - float(matches[0][k])) < 1e-7
    assert matches[0]["recovered"] == str(trial["recovered"])
    return {k: trial[k] for k in ["axis", "torqueNnm", "cut", "recovered", "settleMs"]}


def verify_outcomes():
    rows = table("righting")
    sections = {
        k: [r for r in rows if r["part"] == k] for k in ["paired", "heldout", "timing", "zero", "stress"]
    }
    assert [len(q) for q in sections.values()] == [168, 80, 18, 33, 12] and len(rows) == 311
    assert len({(r["part"], r["axis"], r["torqueNnm"], r["cut"], r["seed"]) for r in rows}) == 311
    paired = sections["paired"]
    fresh = sections["heldout"]
    seeds = {r["seed"] for r in fresh}
    assert len(seeds) == 8 and seeds.isdisjoint({r["seed"] for r in paired})
    assert not seeds.intersection(
        {"42", "137", "471", "117", "602", "95", "23897", "7024", "53036", "88061", "99038", "194517"}
    )
    for seed in seeds:
        a = [r for r in fresh if r["seed"] == seed]
        assert len({r["pulseMs"] for r in a}) == 1
        for axis, forces in [("roll", {-19, -8, 8, 19}), ("pitch", {-16, -5, 5, 16})]:
            assert {
                float(r["torqueNnm"]) for r in a if r["axis"] == axis and r["cut"] == "intact"
            } == forces
    for k in ["roll", "pitch"]:
        normal = [r for r in fresh if r["axis"] == k and r["cut"] == "intact"]
        muted = [r for r in fresh if r["axis"] == k and r["cut"] == "haltere"]
        assert len(normal) == 32 and len(muted) == 8
        assert all(
            r["recovered"] == "True" and float(r["minUp"]) > 0 and int(r["contacts"]) == 0 for r in normal
        )
        assert all(r["recovered"] == "False" for r in muted)
        assert all(float(r["responseMs"]) >= 2 for r in normal)
        t = [float(r["settleMs"]) for r in normal]
        print(k, len(t), "independent conditions, settle ms (min,median,max)", min(t), median(t), max(t))
    for r in rows:
        assert r["recovered"] == str(
            bool(
                r["settleMs"]
                and float(r["minUp"]) > 0
                and not int(r["contacts"])
                and float(r["peakDeg"]) > 3
            )
        )
    assert len(table("posture")) == 11
    assert all(float(r["contacts"]) == 0 for r in table("posture"))
    assert all(r["recovered"] == "True" for r in paired if r["cut"] == "intact")
    assert sum(r["recovered"] == "True" for r in sections["stress"]) == 0
    assert all(float(r["minUp"]) < 0 for r in sections["zero"] if r["cut"] == "haltere")
    names = [
        "roll",
        "roll-haltere",
        "roll-wingCS",
        "roll-slow",
        "roll-large",
        "roll-noFeather",
        "pitch",
        "pitch-haltere",
        "pitch-b1",
        "pitch-b2",
        "pitch-dive",
    ]
    verified = {k: verify_recording(k, rows) for k in names}
    assert len({str(x) for x in verified.values()}) == len(names)
    web = table("wasm")
    assert len(web) == len(names) and {r["key"] for r in web} == set(names)
    for r in web:
        expected = verified[r["key"]]
        assert (
            r["cut"] == expected["cut"]
            and r["stablePython"] == r["stableWeb"] == str(expected["recovered"]).lower()
        )
        assert float(r["earlyMax"]) < 0.001 and abs(float(r["peakPython"]) - float(r["peakWeb"])) < 0.001
    print("Verified 311 trials, including failures, and 11 paired recordings")


def verify_landings():
    repeated = table("repeated")
    old = table("return-control")
    assert len(repeated) == len(old) == 24
    assert len({r["seed"] for r in repeated}) == 6
    for row, control in zip(repeated, old):
        assert (row["seed"], row["condition"]) == (control["seed"], control["condition"])
        if row["condition"] == "four":
            assert int(row["stimulusSteps"]) == 48 and int(row["loadedPulseSteps"]) == 0
        else:
            assert int(row["stimulusSteps"]) == 0
        if row["condition"] in ("four", "intact"):
            assert float(row["minUp"]) > 0 and int(row["wingHits"]) == 0
            assert int(row["longestMs"]) > 900 and row["touchAtEnd"] == "True"
        if row["condition"] == "haltere":
            assert float(row["minUp"]) < 0
    assert sum(int(r["wingHits"]) > 0 for r in old if r["condition"] == "intact") == 2
    severe = table("overturn")
    assert len(severe) == 12 and sum(bool(r["firstInvertedMs"]) for r in severe) == 9
    assert sum(bool(r["nearUprightMs"]) for r in severe) == 5
    for row in severe:
        if row["nearUprightMs"]:
            assert float(row["nearUprightMs"]) > float(row["lastInvertedMs"])
            assert not row["contactBinMs"] or float(row["nearUprightMs"]) + 15 <= float(row["contactBinMs"])
    print("Repeated pulses, passive return control and extended stress tests verified")


if __name__ == "__main__":
    verify_maps()
    verify_outcomes()
    verify_landings()
