"""Reduce the common experimental AMMC-B1 tuning trace in Baker et al.

This script does not read simulated outcomes or the MODEL_RESPONSE columns.
The same measured curve occurs on multiple reconstructed cells. It counts
once. No FAFB cell ID is assigned to a BANC neuron.
"""

import argparse
import csv
import hashlib
import io
import json
import urllib.request
from collections import Counter
from pathlib import Path

root = Path(__file__).resolve().parents[1]
p = argparse.ArgumentParser()
p.add_argument("--file", type=Path)
p.add_argument("--check", action="store_true")
args = p.parse_args()
rev = "55043df906be08cefe212753b7a991b2e2c99f3d"
url = f"https://raw.githubusercontent.com/rkp8000/7UN3_1N_DR0P_0U7/{rev}/plots/cb_ms/cell_tuning_model_table.csv"
if args.file:
    data = args.file.read_bytes()
else:
    with urllib.request.urlopen(url, timeout=90) as res:
        data = res.read(1000000)
sha = hashlib.sha256(data).hexdigest()
assert sha == "74fb55e990e24c539154d4a96859ead8eb51766f844b316a662bcb8268ff3314"
table = list(csv.DictReader(io.StringIO(data.decode("utf-8-sig"))))
assert len(table) == 306
classes = {"B1-1", "B1-2", "B1-3"}
b1 = [r for r in table if r["CELL_NAME"].split("_")[0] in classes]
copies = Counter(r["CELL_NAME"].split("_")[0] for r in b1)
assert len(b1) == 36 and set(copies) == classes


def curve(variable, unit):
    names = [
        k
        for k in table[0]
        if k.startswith("DATA_RESPONSE_" + variable + "_") and k.endswith("_" + unit)
    ]
    assert len(names) == 5
    rows = {tuple(float(r[name]) for name in names) for r in b1}
    assert len(rows) == 1
    return {
        "values": [int(k.split("_")[-2]) for k in names],
        "observed": list(rows.pop()),
    }


result = {
    "publication": "https://doi.org/10.1016/j.cub.2022.06.019",
    "source": url,
    "sha256": sha,
    "rows": len(table),
    "B1_repeated_rows": dict(sorted(copies.items())),
    "independent_curves": 1,
    "ipi_ms": curve("IPI", "MS"),
    "tone_hz": curve("FREQ", "HZ"),
    "note": "The exported column is 76 ms. The article methods say 79 ms. Report the sensitivity to that discrepancy. Integrated calcium responses are not spike counts.",
}
out = root / "audit/b1_observations.json"
content = json.dumps(result, ensure_ascii=False, allow_nan=False, indent=2) + "\n"
if args.check:
    assert out.read_text() == content
else:
    out.write_text(content)
print(copies, result["ipi_ms"]["values"], result["tone_hz"]["values"])
