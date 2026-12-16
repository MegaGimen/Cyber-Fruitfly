"""Look beyond the strict no-overturn endpoint. Keep all stress failures."""
import numpy as np
from righting import Flight, OUT, separation, moving, score
from stability_study import CONTROLS, write_csv


def run(seed, ms):
    flight = Flight(seed)
    ref = flight.branch("roll", 0.0, ms=ms, n=40)
    assert not ref[1].any()
    start = round((ms - 540) * 4)
    for axis in ("roll", "pitch"):
        for strength in (-38.0, 38.0):
            branch = flight.branch(axis, strength, ms=ms, n=40)
            m = score(branch, ref, ms)
            a = branch[0]
            err = moving(separation(a, ref[0]))[start:]
            ground = np.flatnonzero(branch[1][:, 0])
            # Availability of contacts is binned at 10 ms. Do not attribute
            # any part of a contact bin to uncontaminated self-righting.
            safe_end = (40 if not len(ground) else ground[0]) * 40 - start
            first_contact = float(safe_end) / 4 if len(ground) else None
            upside_down = np.flatnonzero(a[start:, 3] <= 0.0)
            t = None
            if len(upside_down) and safe_end >= 60:
                candidates = np.flatnonzero(
                    np.convolve((err[:safe_end] > 10).astype(int), np.ones(60), "valid") == 0
                )
                candidates = candidates[candidates > upside_down[-1]]
                if len(candidates):
                    t = float(candidates[0]) / 4
            yield dict(
                seed=seed,
                axis=axis,
                torqueNnm=strength,
                onset=ms,
                firstInvertedMs=float(upside_down[0]) / 4 if len(upside_down) else None,
                lastInvertedMs=float(upside_down[-1]) / 4 if len(upside_down) else None,
                contactBinMs=first_contact,
                nearUprightMs=t,
                peak=m["peakDeg"],
                minUp=m["minUp"],
                err100=m["err100"],
                err200=float(err[800]),
                contacts=m["contacts"],
            )


if __name__ == "__main__":
    rows = []
    for seed, onset in CONTROLS:
        for row in run(seed, onset):
            print(
                row["seed"],
                row["axis"],
                row["torqueNnm"],
                row["firstInvertedMs"],
                row["nearUprightMs"],
                row["contactBinMs"],
                round(row["err200"], 2),
                flush=True,
            )
            rows.append(row)
    write_csv(OUT / "overturn.csv", rows)
