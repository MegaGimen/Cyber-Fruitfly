"""Matched perturbations and local ablations. No control parameters are fitted here."""
import argparse, csv, json, struct, gzip
import numpy as np
from righting import Flight, assess, OUT, ROOT, POSE_DT, SIGNALS, PERIOD, separation, moving

# These new seeds, phases and pulse sizes do not occur in the posture or wing
# calibration. Each starting state has a sham and both signs on both axes.
NEW = [
    (264770, 572.25),
    (830051, 588.5),
    (707156, 591.75),
    (622921, 607.25),
    (390416, 583.75),
    (990031, 611.5),
    (563029, 620.0),
    (137230, 576.5),
]
CONTROLS = [(42, 600.0), (137, 586.75), (471, 612.5)]
HELD = [
    ("pitch", -16.0),
    ("pitch", -5.0),
    ("pitch", 5.0),
    ("pitch", 16.0),
    ("roll", -19.0),
    ("roll", -8.0),
    ("roll", 8.0),
    ("roll", 19.0),
]
PAIRS = [("roll", 10.0), ("roll", -22.0), ("pitch", 13.5), ("pitch", -18.0)]
SHARED = ["intact", "haltere", "wingCS", "sky", "slow", "shuffled", "CL3", "b1", "b2"]
ROLL = ["noFeather", "uncoupled", "CL1", "b3", "i1", "i2", "i1+i2", "b3+i1+i2"]
PITCH = ["tp1", "uncoupled"]
MOVIES = {
    ("roll", 10.0, "intact"): "roll",
    ("roll", 10.0, "haltere"): "roll-haltere",
    ("roll", 10.0, "wingCS"): "roll-wingCS",
    ("roll", 10.0, "slow"): "roll-slow",
    ("roll", -22.0, "intact"): "roll-large",
    ("roll", -22.0, "noFeather"): "roll-noFeather",
    ("pitch", 13.5, "intact"): "pitch",
    ("pitch", 13.5, "haltere"): "pitch-haltere",
    ("pitch", 13.5, "b1"): "pitch-b1",
    ("pitch", 13.5, "b2"): "pitch-b2",
    ("pitch", -18.0, "intact"): "pitch-dive",
}


def movie(name, metrics, branch, sham):
    trace, contact, images = branch
    pose = np.asarray(images, dtype="<f4")
    raw = separation(trace, sham[0])
    data = np.column_stack((trace, raw, moving(raw)))
    # Pose every 0.5 ms, sensory response every 0.25 ms. Last sample precedes
    # the final pose by one neural step.
    info = dict(
        result=dict(scene="balance", **metrics),
        dt=POSE_DT,
        nq=pose.shape[1],
        nframes=len(images),
        signalDt=PERIOD,
        columns=[*SIGNALS, "rawError", "tiltError"],
        signals=data.round(7).tolist(),
        startMs=round(float(trace[0, 0]), 4),
        contact=contact.tolist(),
        reference=sham[0][:, 1:4].round(9).tolist(),
    )
    head = json.dumps(info, separators=(",", ":"), allow_nan=False).encode()
    head += b" " * (-len(head) % 4)
    raw = struct.pack("<I", len(head)) + head + pose.tobytes()
    (ROOT / "docs/recordings" / (name + ".bin")).write_bytes(gzip.compress(raw, compresslevel=7, mtime=0))


def baseline(ref, seed, ms):
    from balance import FRAME
    from kinematics import summarize

    a = ref[0]
    x = a[(a[:, 0] >= ms - 10 - 1e-6) & (a[:, 0] < ms - 1e-6)]
    assert len(x) == 40
    # FlyBody joint angles and the body-long-axis proxy do not share the
    # same origin as the experimental reconstruction. Use excursion, not
    # absolute fore-aft stroke angles, to compare across conventions.
    amp, peak = summarize(np.degrees(x[:, [27, 28]]), 132.5 - np.degrees(FRAME + x[:, [29, 30]]))
    return dict(
        seed=seed,
        pulseMs=ms,
        bodyAxis=float(np.median(x[:, 33])),
        thorax=float(np.degrees(np.median(np.arcsin(x[:, 1])))),
        amplitude=float(amp),
        peakProxy=float(peak),
        wingbeat=float(x[:, 25].mean()),
        contacts=int(ref[1][:, 0].sum()),
        haltereExcursion=float(np.ptp(np.degrees(x[:, 4]))),
    )


def conditions(fresh):
    if fresh:
        for ax, nm in HELD:
            yield "heldout", ax, nm, "intact", {}
        for ax, nm in [("roll", 8.0), ("pitch", -5.0)]:
            yield "heldout", ax, nm, "haltere", {}
        return
    for ax, nm in PAIRS:
        for cut in SHARED + (ROLL if ax == "roll" else PITCH):
            yield "paired", ax, nm, cut, {}
    # No impulse, same cut. Quantify whether the preparation is already
    # unstable following an intervention alone.
    for cut in [
        "haltere",
        "wingCS",
        "sky",
        "slow",
        "shuffled",
        "b1",
        "b2",
        "CL1",
        "CL3",
        "noFeather",
        "uncoupled",
    ]:
        yield "zero", "roll", 0.0, cut, {}
    # Teoh et al. 7 ms pitch-up pulse, 45 ms local suppression beginning 10 ms
    # earlier. Absolute pulse strengths here are specific to this simulation.
    for nm in [1.8, 8.0, 10.0]:
        for cut in ["intact", "tp1"]:
            yield "timing", "pitch", nm, cut, dict(width=7, lead=10, stop=35)
    # Deliberately exceed design loads. Publish even the overturned cases.
    for ax, nm in [("roll", -38.0), ("roll", 38.0), ("pitch", -38.0), ("pitch", 38.0)]:
        yield "stress", ax, nm, "intact", {}


def run(seed, ms):
    fresh = seed in dict(NEW)
    flight = Flight(seed)
    ref = flight.branch("roll", 0.0, ms=ms)
    rows = []
    for part, axis, nm, cut, options in conditions(fresh):
        target = MOVIES.get((axis, nm, cut)) if seed == 42 and part == "paired" else None
        stats, branch, _ = assess(flight, axis, nm, ms, cut, film=bool(target), sham=ref, **options)
        if target:
            movie(target, stats, branch, ref)
        rows.append(dict(part=part, **stats))
        print(
            seed,
            part,
            axis,
            nm,
            cut,
            round(stats["peakDeg"], 2),
            stats["settleMs"],
            round(stats["minUp"], 2),
            stats["recovered"],
            flush=True,
        )
    return dict(baseline=baseline(ref, seed, ms), rows=rows)


def write_csv(path, rows):
    with path.open("w") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def main():
    output = OUT / "batches"
    output.mkdir(exist_ok=True, parents=True)
    parser = argparse.ArgumentParser(description=__doc__)
    arg = parser.add_mutually_exclusive_group()
    arg.add_argument("--seed", type=int, choices=list(dict(NEW + CONTROLS)))
    arg.add_argument("--merge", action="store_true", help="Assemble independently run batches")
    opt = parser.parse_args()
    if not opt.merge:
        for seed, ms in CONTROLS + NEW:
            if opt.seed is None or seed == opt.seed:
                (output / f"{seed}.json").write_text(json.dumps(run(seed, ms), allow_nan=False) + "\n")
    if opt.seed is None:
        batches = [json.loads((output / f"{seed}.json").read_text()) for seed, ms in CONTROLS + NEW]
        write_csv(OUT / "posture.csv", [x["baseline"] for x in batches])
        write_csv(OUT / "righting.csv", [r for x in batches for r in x["rows"]])


if __name__ == "__main__":
    main()
