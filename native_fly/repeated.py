"""Independent excursions, including the period after escape drive subsides."""
import argparse, json
import numpy as np
from closed_loop import simulate
from righting import OUT, PERIOD, torque_vector
from stability_study import write_csv

SEEDS = [50909, 1260, 63387, 5001, 88819, 292208]
# A series of external stimuli. Onset is independent of the animal's response.
TORQUES = [(0.550, "roll", 10.0), (0.660, "pitch", -16.0), (0.750, "roll", -10.0), (0.890, "pitch", 16.0)]


def run(seed, condition, passive=True):
    pulses = {round(t / PERIOD): torque_vector(axis, amp) for t, axis, amp in TORQUES}
    series = []

    def probe(b, hz, avg):
        d = b.d
        n = round(d.time / PERIOD)
        if condition == "four":
            if n in pulses:
                d.qfrc_applied[3:6] = pulses[n]
            if n - 12 in pulses:
                d.qfrc_applied[3:6] = 0
        series.append(
            [d.time, b.thorax.xmat[8], 10.0 * d.qpos[2], int(b.support), int(d.qfrc_applied.any()), avg]
        )

    def setup(b):
        b.probe = probe

    control = condition in ("intact", "four")
    cuts = [] if control else [condition]
    if not passive:
        cuts.append("recoil")
    result = simulate("loom", seed, cuts, 3.2 if control else 1.0, setup=setup)
    a = np.array(series)
    nStim = int(np.sum(a[:, 4]))
    assert nStim == (48 if condition == "four" else 0)
    return dict(
        seed=seed,
        condition=condition,
        duration=result["duration"],
        peakMm=result["height"],
        longestMs=result["longestMs"],
        touchAtEnd=bool(a[-1, 3]),
        minUp=float(a[:, 1].min()),
        wingHits=result["wingHits"],
        stimulusSteps=nStim,
        loadedPulseSteps=int(np.sum(a[:, 4] * a[:, 3])),
        lastHeight=result["z"],
        finalStroke=float(a[-1, 5]),
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, choices=SEEDS)
    parser.add_argument("--merge", action="store_true")
    parser.add_argument("--no-recoil", action="store_true", help="Historical passive damping control")
    args = parser.parse_args()
    prefix = "before-" if args.no_recoil else "repeat-"
    d = OUT / "batches"
    d.mkdir(exist_ok=True, parents=True)
    if not args.merge:
        for seed in SEEDS if args.seed is None else [args.seed]:
            trials = []
            for c in ["intact", "four", "haltere", "sky"]:
                result = run(seed, c, not args.no_recoil)
                print(
                    seed,
                    c,
                    result["longestMs"],
                    round(result["minUp"], 4),
                    result["wingHits"],
                    result["loadedPulseSteps"],
                    result["lastHeight"],
                    flush=True,
                )
                trials.append(result)
            (d / f"{prefix}{seed}.json").write_text(json.dumps(trials, allow_nan=False) + "\n")
    if args.seed is None:
        rows = [r for s in SEEDS for r in json.loads((d / f"{prefix}{s}.json").read_text())]
        write_csv(OUT / ("return-control.csv" if args.no_recoil else "repeated.csv"), rows)
