"""Recompute *sample statistics*, never labels supplied to the simulator.
Input is the original source data archive of Nature 2025, Fig. 1.
Usage: python tools/gf_observations.py /path/to/archive.zip [--check]
"""

import argparse
import hashlib
import io
import json
import statistics
from collections import defaultdict
from pathlib import Path
from zipfile import ZipFile

import openpyxl

src = "https://pmc-oa-opendata.s3.amazonaws.com/PMC12350164.1/41586_2025_9037_MOESM4_ESM.zip"
expected = "252406a8b7b3f8f3c7811651739c895102d9816f56976cc0949b76c1c31424ca"
p = argparse.ArgumentParser()
p.add_argument("source", type=Path)
p.add_argument("--check", action="store_true")
args = p.parse_args()
target = Path(__file__).resolve().parents[1] / "audit/gf_observations.json"
raw = args.source.read_bytes()
assert hashlib.sha256(raw).hexdigest() == expected
name = "2024-09-18368B-f1.xlsx"
with ZipFile(io.BytesIO(raw), "r") as z:
    data = z.read(name)
book = openpyxl.load_workbook(io.BytesIO(data), data_only=True, read_only=True)
volts = list(book["Fig. 1f"].values)
assert [*volts[1][1:]] == [-25, 0, 25] and volts[1] == volts[9]


def summary(x):
    return {
        "mean": statistics.mean(x),
        "sd": statistics.stdev(x),
        "median": statistics.median(x),
    }


recordings = []
for i, angle in enumerate(volts[1][1:], start=1):
    peaks = [r[i] for r in volts[2:7]]
    integrals = [r[i] for r in volts[10:15]]
    assert len(peaks) == len(integrals) == 5 and min(peaks + integrals) > 0
    recordings.append(
        {
            "elevation": angle,
            "n": len(peaks),
            "peakMV": summary(peaks),
            "integralMVMS": summary(integrals),
        }
    )
trials = list(book["Fig. 1e"].values)
assert trials[0][0:3] == trials[0][4:7]
data = defaultdict(list)
for row in trials[1:]:
    for off in (0, 4):
        duration, az, el = row[off : off + 3]
        if duration is not None:
            assert duration >= 0
            data[az, el].append(duration)
numbers = []
for az, first in [(0, 2), (90, 10)]:
    for i, el in enumerate([-30, 0, 23, 45, 77]):
        elev, n, total, pct = trials[first + i][8:12]
        runs = data.pop((az, el))
        valid = [ms for ms in runs if ms <= 50]
        assert elev == el and n == len(valid) and abs(pct - 100 * n / total) < 1e-6
        numbers.append(
            {
                "azimuth": az,
                "elevation": el,
                "n": n,
                "trials": total,
                "over50ms": len(runs) - n,
                "shortAtMost7MS": sum(ms <= 7 for ms in valid),
                "exact7MS": valid.count(7),
                "shortFractionOfTakeoffs": sum(ms <= 7 for ms in valid) / n,
                "takeoffFractionOfTrials": n / total,
            }
        )
other = [
    {
        "azimuth": az,
        "elevation": el,
        "rawDurations": len(r),
        "within50MS": sum(x <= 50 for x in r),
    }
    for (az, el), r in data.items()
]
result = {
    "doi": "10.1038/s41586-025-09037-4",
    "download": src,
    "sha256": expected,
    "workbook": name,
    "electrophysiology": {
        "sheet": "Fig. 1f",
        "speedDegSec": 500,
        "maximumDiameterDeg": 30,
        "windowMS": 150,
        "baselineMS": 2000,
        "trialsPerFly": 5,
        "data": recordings,
    },
    "behaviour": {
        "sheet": "Fig. 1e",
        "radiusOverVelocityMS": 40,
        "durationMS": "Methods: at most 7 short, longer than 50 excluded. Durations are wing rise to last contact of T2, not stimulus to flight.",
        "data": numbers,
        "unmatchedSummaryRows": other,
    },
}
txt = json.dumps(result, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
if args.check:
    assert txt == target.read_text()
else:
    target.write_text(txt)
print(
    len(numbers), sum(r["n"] for r in numbers), sum(r["trials"] for r in numbers), other
)
