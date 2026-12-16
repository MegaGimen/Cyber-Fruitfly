"""Calibrate on the moving object, then assess held-out initial states."""

import argparse
import csv
from closed_loop import simulate, OUT


def evaluate(external):
    path = OUT / ("physical-extra.csv" if external else "stroke-calibration.csv")
    seeds = (
        [23897, 7024, 53036, 88061, 99038, 194517]
        if external
        else [95, 42, 137, 602, 471, 117, 2011, 8007, 8448]
    )
    rows = []
    for gain in [1.06] if external else [1.02, 1.04, 1.06]:
        for seed in seeds:
            for scene in ["point", "loom"] if external else ["point"]:
                r = simulate(scene, seed, duration=1.0 if external else 0.9, stroke_gain=gain)
                rows.append(
                    dict(
                        gain=gain,
                        seed=seed,
                        scene=scene,
                        longestMs=r["longestMs"],
                        wingHits=r["wingHits"],
                        minUp=round(r["minUp"], 3),
                        height=round(r["height"], 2),
                    )
                )
                print(rows[-1], flush=True)
    with path.open("w") as f:
        tab = csv.DictWriter(f, list(rows[0]), lineterminator="\n")
        tab.writeheader()
        tab.writerows(rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--new-seeds", action="store_true")
    evaluate(parser.parse_args().new_seeds)
