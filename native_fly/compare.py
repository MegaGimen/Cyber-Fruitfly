"""Paired CPU transfer tests, 0.05 ms MuJoCo stepping, 10 ms neural feedback.
No trace file is ever loaded by the live arena or co-simulation.
"""

import argparse, csv, json, gzip, math, struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "results/motor"

cases = [
    ("loom", "", 1.0),
    ("loom", "noAir", 1.0),
    ("loom", "ifm", 1.0),
    ("loom", "escape", 1.0),
    ("loom", "attitude", 1.0),
    ("blank", "", 1.0),
    ("blank", "E2", 1.0),
    ("point", "", 1.0),
    ("point", "blind", 1.0),
    ("odor", "", 3.8),
    ("odor", "MN11", 3.8),
    ("odor", "crouch", 3.8),
]
seeds = [42, 137, 471, 117, 602, 95]


def cohort(seed):
    from closed_loop import simulate

    rows = []
    for scene, cut, duration in cases:
        filename = scene + ("-" + cut if cut else "")
        r = simulate(
            scene, seed, [cut] if cut else [], duration=duration, record=filename if seed == 42 else None
        )
        rows.append(r)
        print(
            filename,
            seed,
            "up",
            round(r["minUp"], 3),
            "wing contact",
            r["wingHits"],
            "free ms",
            r["longestMs"],
            "ingested",
            round(r["intake"], 3),
            flush=True,
        )
    return rows


def validate(rows):
    # Verify every stage irrespective of which condition worked.
    expected = [(seed, s, c or "intact", d) for seed in seeds for s, c, d in cases]
    assert [(r["seed"], r["scene"], r["cut"], r["duration"]) for r in rows] == expected
    assert all(abs(r["strokeGain"] - 1.06) < 1e-12 for r in rows)
    for r in rows[: len(cases)]:
        stem = r["scene"] + ("-" + r["cut"] if r["cut"] != "intact" else "")
        data = gzip.decompress((ROOT / "docs" / "recordings" / (stem + ".bin")).read_bytes())
        n = struct.unpack("<I", data[:4])[0]
        meta = json.loads(data[4 : n + 4])
        assert meta["result"] == r and meta["dt"] == 0.0005
        assert len(data) - n - 4 == 4 * meta["nframes"] * meta["nq"]
        assert len(meta["signals"]) * 20 + 1 == meta["nframes"]
        # Recompute the outcomes from the saved 10 ms observations, independently
        # of the header and the published summary. Signal values have 7 decimals.
        samples = meta["signals"]
        assert len(samples) == round(100 * r["duration"])
        longest = tail = 0
        for k, s in enumerate(samples, start=1):
            assert len(s) == 27 and all(map(math.isfinite, s)) and s[0] == k / 100
            tail = tail + 10 if s[6] == 0 else 0
            longest = max(longest, tail)
        assert longest == r["longestMs"] and tail == r["tailMs"]
        assert sum(s[7] for s in samples) == r["wingHits"]
        assert abs(min(s[4] for s in samples) - r["minUp"]) <= 1e-7
        assert abs(samples[-1][21] - r["intake"]) <= 1e-7
        assert abs(max(s[10] for s in samples) - r["jump"]) <= 1e-7
        assert abs(max(s[11] for s in samples) - r["peakPower"]) <= 1e-7

    def select(scene, cut="intact"):
        return [s for s in rows if s["scene"] == scene and s["cut"] == cut]

    clean = lambda row: row["longestMs"] >= 100 and row["minUp"] > 0 and row["wingHits"] == 0
    # Report all failures, including wing strikes and overturns.
    print("Clean sustained flights", sum(map(clean, select("loom"))))
    assert not any(map(clean, select("loom", "ifm") + select("loom", "noAir")))
    assert all(r["intake"] == 0 for r in select("odor", "MN11"))
    assert all(r["x"] > 4 and r["minUp"] > 0.5 for r in select("blank"))
    assert all(abs(r["x"]) < 1 for r in select("blank", "E2"))
    assert all(r["jump"] > 0.5 for r in select("loom"))
    assert not any(r["jump"] for r in select("loom", "escape"))
    assert all(map(clean, select("loom")))
    assert all(r["intake"] > 0.05 for r in select("odor"))
    assert all(r["intake"] == 0 for r in select("odor", "crouch"))
    assert all(map(clean, select("point")))
    assert not any(t["wingHits"] for t in rows if t["cut"] != "attitude")
    assert not any(map(clean, select("point", "blind") + select("loom", "attitude")))


def validate_additional():
    def table(name):
        with (OUT / name).open(newline="") as f:
            return list(csv.DictReader(f))

    training = table("stroke-calibration.csv")
    extra = table("physical-extra.csv")
    before = {int(r["seed"]) for r in training}
    after = {int(r["seed"]) for r in extra}
    assert len(before) == 9 and set(seeds) <= before and len(after) == 6
    assert before.isdisjoint(after)
    assert len(training) == 27 and len(extra) == 12
    assert {(int(r["seed"]), float(r["gain"])) for r in training} == {
        (s, gain) for s in before for gain in (1.02, 1.04, 1.06)
    }
    assert {(int(r["seed"]), r["scene"]) for r in extra} == {
        (s, condition) for s in after for condition in ("point", "loom")
    }
    assert all(float(r["gain"]) == 1.06 for r in extra)
    for condition in ("point", "loom"):
        cohort = [r for r in extra if r["scene"] == condition]
        clean = [int(r["longestMs"]) for r in cohort if float(r["minUp"]) > 0 and int(r["wingHits"]) == 0]
        assert len(clean) == 6 and min(clean) >= 100
        print("Held out", condition, len(clean), "flights,", min(clean), "to", max(clean), "ms")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--seed", type=int, choices=seeds, help="Run one batch")
    mode.add_argument("--check", action="store_true", help="Validate and join the batches")
    mode.add_argument("--recorded", action="store_true", help="Verify published results without MuJoCo")
    args = parser.parse_args()
    summary = OUT / "physical.json"
    if args.recorded:
        validate(json.loads(summary.read_text()))
        validate_additional()
        print("Verified published summary and all", len(cases), "recordings")
        raise SystemExit(0)
    path = OUT / "physical"
    path.mkdir(parents=True, exist_ok=True)
    if not args.check:
        for seed in seeds if args.seed is None else [args.seed]:
            (path / f"{seed}.json").write_text(json.dumps(cohort(seed), indent=2) + "\n")
    if args.check or args.seed is None:
        rows = [r for seed in seeds for r in json.loads((path / f"{seed}.json").read_text())]
        validate(rows)
        summary.write_text(json.dumps(rows, indent=2) + "\n")
