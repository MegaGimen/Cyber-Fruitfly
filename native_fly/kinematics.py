"""Independent, fixed-window analysis of DANDI 001851 v0.260521.0237.
Only open kinematic records are read. No movies and no trajectory fitting.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import csv
import hashlib
from pathlib import Path
import urllib.request
import numpy as np

HERE = Path(__file__).resolve().parent
FILES = HERE / "righting_data"
OUT = HERE.parent / "results/balance"
TABLE = HERE.parent / "tools/flight_data.csv"


def fetch(row):
    dest = FILES / (row["asset_id"] + ".nwb")
    if not dest.exists():
        blob = row["blob"]
        urls = [
            f"https://dandiarchive.s3.amazonaws.com/blobs/{blob[:3]}/{blob[3:6]}/{blob}",
            f"https://api.dandiarchive.org/api/assets/{row['asset_id']}/download/",
        ]
        for url in urls:
            try:
                with urllib.request.urlopen(url, timeout=30) as response:
                    data = response.read()
            except OSError:
                continue
            if hashlib.sha256(data).hexdigest() == row["sha256"]:
                dest.write_bytes(data)
                break
    if not dest.exists() or hashlib.sha256(dest.read_bytes()).hexdigest() != row["sha256"]:
        raise ValueError("Missing or unverified " + str(dest))
    return dest


def summarize(stroke, pitch):
    # The files mix signed and unsigned conventions for left stroke. Take a
    # continuous excursion within each wing separately, then average the wings.
    stroke = np.rad2deg(np.unwrap(np.deg2rad(stroke), axis=0))
    extent = np.percentile(stroke, [5, 95], axis=0)
    return np.mean(extent[1] - extent[0]), np.mean(np.percentile(pitch, 95, axis=0))


def read(p):
    import h5py

    with h5py.File(p, "r") as f:
        genotype = f["general/subject/genotype"][()].decode()

        def load(k):
            g = f["acquisition/" + k]
            assert g["data"].attrs["unit"] == "degrees"
            return g["timestamps"][:], g["data"][:]

        t, pose = load("BodyOrientation/SpatialSeriesBodyPitch")
        wing = []
        for v in ["Stroke", "Pitch"]:
            pair = []
            for sd in ["Left", "Right"]:
                tt, u = load("WingAngles/SpatialSeries" + sd + "Wing" + v)
                assert np.array_equal(tt, t)
                pair.append(u)
            wing.append(np.stack(pair, axis=-1))
    # The recording time base in seconds gives a sample every 125 microseconds.
    ticks = np.rint(t * 8000).astype(int)
    assert np.allclose(t, ticks / 8000.0, atol=1e-8)
    row = dict(asset=p.stem, line=genotype, length=len(t))
    for tag, sel in [("pre", (ticks >= -80) & (ticks < 0)), ("post", (ticks >= 240) & (ticks < 320))]:
        row[tag + "N"] = int(np.sum(sel))
        if row[tag + "N"] < 72 or not all(np.isfinite(w[sel]).all() for w in [pose, *wing]):
            continue
        a, b = summarize(*(v[sel] for v in wing))
        row[tag + "Amp"] = round(a, 5)
        row[tag + "Peak"] = round(b, 5)
        row[tag + "Body"] = round(float(np.median(pose[sel])), 5)
    if "preAmp" in row and "postAmp" in row:
        for k in ["Amp", "Peak", "Body"]:
            row["delta" + k] = round(row["post" + k] - row["pre" + k], 5)
    return row


def report(rows):
    print("assets", len(rows), "both intervals", sum("deltaAmp" in r for r in rows))
    print("line, n kept / total, pre (stroke, pitch, body), median change")
    for label in sorted(set(r["line"] for r in rows)):
        a = [r for r in rows if r["line"] == label]
        t = [r for r in a if "deltaAmp" in r]
        print(
            label,
            len(t),
            len(a),
            *[
                round(float(np.median([r[w + k] for r in t])), 2)
                for w in ["pre", "delta"]
                for k in ["Amp", "Peak", "Body"]
            ],
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--download", action="store_true", help="Download and check the 866 NWB files (268 MB)"
    )
    args = parser.parse_args()
    with TABLE.open() as f:
        entries = list(csv.DictReader(f))
    assert len(entries) == len(set(r["asset_id"] for r in entries)) == 866
    FILES.mkdir(exist_ok=True)
    if not args.download and not all((FILES / (x["asset_id"] + ".nwb")).exists() for x in entries):
        raise SystemExit("Run with --download for the initial retrieval.")
    with ThreadPoolExecutor(5) as pool:
        paths = list(pool.map(fetch, entries))
    rows = [read(p) for p in paths]
    OUT.mkdir(exist_ok=True, parents=True)
    with (OUT / "kinematics.csv").open("w") as f:
        tab = csv.DictWriter(
            f, fieldnames=list(dict.fromkeys(k for r in rows for k in r)), lineterminator="\n"
        )
        tab.writeheader()
        tab.writerows(rows)
    report(rows)
