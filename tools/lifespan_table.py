"""Rebuild the 25 °C death-count histograms from Mendeley Data csm8zkywy7 v1."""
import hashlib, json, sys, io, urllib.request
from pathlib import Path
import openpyxl

root = Path(__file__).resolve().parents[1]
files = {
    "F": (
        "female",
        "254745f8-cb5d-442c-aa0b-5d1057a6b9df",
        "6453071e27a9cd9819b3d45e7d3ddedba39c8201a5bd68642278322208fd3f39",
    ),
    "M": (
        "male",
        "2c03c2bd-47aa-439c-b404-6720d2509c82",
        "51a817287adbd39bac0fa8c3999dd3e8d62a2e4310a4cb25e2623163bd6fb171",
    ),
}
out = {}
for sex, (label, ident, sha) in files.items():
    raw = (
        (Path(sys.argv[1]) / f"lifespan_raw_{label}.xlsx").read_bytes()
        if len(sys.argv) > 1
        else urllib.request.urlopen(
            "https://data.mendeley.com/public-files/datasets/csm8zkywy7/files/"
            + ident
            + "/file_downloaded",
            timeout=40,
        ).read()
    )
    assert hashlib.sha256(raw).hexdigest() == sha
    rows = list(
        openpyxl.load_workbook(
            io.BytesIO(raw), read_only=True, data_only=True
        ).active.values
    )
    total = {}
    for row in rows[1:]:
        for day, counts in [(row[0], row[1:8]), (row[8], row[9:])]:
            if day is None:
                assert not any(counts)
                continue
            assert all(x is None or (isinstance(x, int) and x >= 0) for x in counts)
            total[day] = total.get(day, 0) + sum(x or 0 for x in counts)
    out[sex] = sorted([k, n] for k, n in total.items() if n)
    print(
        sex,
        sum(total.values()),
        sum(k * n for k, n in total.items()) / sum(total.values()),
    )
(root / "unified/longevity.json").write_text(
    json.dumps(out, separators=(",", ":")) + "\n"
)
