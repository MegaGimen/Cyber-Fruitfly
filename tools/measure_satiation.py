"""Extract González Segarra et al. source tables without assigning voltages to fluorescence.

Simulated cells are linked by type only. No measurement is used by the runtime.
Pass a directory of the four original supplementary files with --tables.
"""

import argparse
import csv
import hashlib
import json
import statistics as st
import xml.etree.ElementTree as et
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://pmc-oa-opendata.s3.amazonaws.com/PMC10513480.1/"
DIGESTS = {
    "supp1.docx": "71e4ee1069aa99604a10182efb98cf78c7a4bcd72d97dd39288e05d44f5e502d",
    "supp2.docx": "bfa82200cbf1753485c0c21cc5b6b7a022e668f0fb59100de7c5ca53191d31a2",
    "fig2-data1.xlsx": "9e408a914a4bdec76439c3646d06763988b9ec7ad932c28b2152e10d1788fe2b",
    "fig4-data1.xlsx": "ee131ca964ebcee0c282b6bb8fc40a138daba1a5d0df646857188ee2aa0ae1dd",
}
parser = argparse.ArgumentParser()
parser.add_argument("--tables", required=True, type=Path)
parser.add_argument("--check", action="store_true")
args = parser.parse_args()
artifacts = {}
for suffix, sha in DIGESTS.items():
    name = "elife-88143-" + suffix
    file = args.tables / name
    assert hashlib.sha256(file.read_bytes()).hexdigest() == sha, name
    artifacts[suffix] = {"src": BASE + name, "sha256": sha}


def read_document(key, cell):
    with ZipFile(args.tables / ("elife-88143-" + key)) as z:
        sheet = et.fromstring(z.read("word/document.xml"))
        result = {}
        for entry in sheet.findall(".//{*}tr"):
            row = [
                "".join(o.text or "" for o in c.findall(".//{*}t"))
                for c in entry.findall("{*}tc")
            ]
            if row[1] == cell:
                assert len(row[2]) == 18
                result[row[2]] = int(row[3])
        return result


def register():
    bit = read_document("supp1.docx", "BiT")
    ra = read_document("supp2.docx", "CCHa2R (RA)")
    assert len(bit) == 1 and len(ra) == 4 and sum(ra.values()) == 228
    with (ROOT / "results/neural/female.tsv").open() as f:
        annotations = {
            r["root_id"]: r["cell_type"]
            for r in csv.DictReader(f, delimiter="\t")
            if r["cell_type"] in {"CB0991", "CB4203"}
            or (r["root_id"] in bit or r["root_id"] in ra)
        }
    spec = json.loads((ROOT / "thirst_circuit/circuit.json").read_bytes())["unified"]
    groups = {}
    for label, exact, kind, male in [
        ("BiT", bit, "CB4203", "PRW004"),
        ("CCHa2R-RA", ra, "CB0991", "PRW075"),
    ]:
        registered = {i: annotations.get(i) for i in exact}
        known = [v for v in registered.values() if v]
        assert known and set(known) == {kind}
        cells = [v for v in spec["nodes"] if v["type"] == male]
        assert all(v["fw"] == kind for v in cells)
        members = sorted(k for k, v in annotations.items() if v == kind)
        assert len(cells) == len(members) == len(exact)
        groups[label] = {
            "publishedRootsAndContactCounts": exact,
            "matchesInV783": registered,
            "currentV783Type": kind,
            "currentRootsOfType": members,
            "maleType": male,
            "bodyIds": [v["bodyId"] for v in cells],
        }
    ids = spec["nodes"]
    counts = [
        n
        for i, j, n in spec["edges"]
        if ids[i]["type"] == "PRW004" and ids[j]["type"] == "PRW075"
    ]
    assert len(counts) == 4 and sum(counts) == 382
    return {"byType": groups, "maleContacts": sum(counts)}


def spreadsheet(figure):
    with ZipFile(args.tables / f"elife-88143-fig{figure}-data1.xlsx") as z:

        def xml(p):
            return et.fromstring(z.read("xl/" + p + ".xml"))

        rel = {
            item.attrib["Id"]: item.attrib["Target"]
            for item in et.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        }
        strings = ["".join(e.itertext()) for e in xml("sharedStrings")]
        for num, sheet in enumerate(xml("workbook").findall(".//{*}sheet"), 1):
            sheet_src = rel[
                sheet.attrib[
                    "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
                ]
            ]
            assert sheet_src == f"worksheets/sheet{num}.xml"
            rows = xml(sheet_src[:-4]).findall(".//{*}row")
            title = strings[int(rows[0].findtext("{*}c/{*}v"))]
            columns = [
                strings[int(c.findtext("{*}v"))] for c in rows[1].findall("{*}c")
            ]
            data = []
            for row in rows[2:]:
                values = [float(c.findtext("{*}v")) for c in row.findall("{*}c")]
                assert len(values) == len(columns)
                data.append(values)
            assert all(abs(v[0] - 0.667 * j) < 1e-5 for j, v in enumerate(data, 1))
            yield sheet.attrib["name"], title, data


def diff(data, t0, t1):
    def avg(a, b):
        points = [row[1:] for row in data if a <= row[0] < b]
        return [st.fmean(col) for col in zip(*points, strict=True)]

    on, pre = avg(t0, t1), avg(max(0, t0 - (t1 - t0)), t0)
    changes = [a - b for a, b in zip(on, pre, strict=True)]
    return {
        "average": st.fmean(changes),
        "sem": st.stdev(changes) / len(changes) ** 0.5,
        "byFly": changes,
    }


def frame_diff(data, onset, count):
    # Literal sample-count check against the methods. The 5-sample
    # window extends beyond a 2 s exposure at the exported spacing.
    start = next(j for j, row in enumerate(data) if row[0] >= onset)
    values = []
    for trace in zip(*(row[1:] for row in data), strict=True):
        values.append(
            st.fmean(trace[start : start + count])
            - st.fmean(trace[start - count : start])
        )
    return {
        "samples": count,
        "average": st.fmean(values),
        "median": st.median(values),
        "sem": st.stdev(values) / len(values) ** 0.5,
        "byFly": values,
    }


def measure():
    records = []
    for fig in (2, 4):
        for name, title, data in spreadsheet(fig):
            pulse = name.startswith("2s")
            assert len(data) == (125 if pulse else 165)
            windows = [(20, 22), (52, 54)] if pulse else [(20, 50)]
            target = "BiT" if fig == 2 else "CCHa2R-RA"
            source = (
                "LED"
                if "controls" in name
                else "BiT"
                if name.endswith("BiT")
                else "ISN"
            )
            assert "LED presentation" in title if source == "LED" else source in title
            records.append(
                {
                    "figure": fig,
                    "sheet": name,
                    "source": source,
                    "target": target,
                    "indicator": "ArcLight" if fig == 2 else "GCaMP6s",
                    "protocol": "2s" if pulse else "30s",
                    "n": len(data[0]) - 1,
                    "times": [row[0] for row in data],
                    "means": [st.fmean(row[1:]) for row in data],
                    "windows": windows,
                    "effects": [diff(data, *w) for w in windows],
                    "fixedSampleEffects": [
                        frame_diff(data, x, 5 if pulse else 28) for x, y in windows
                    ],
                }
            )
    return records


report = {
    "doi": "https://doi.org/10.7554/eLife.88143",
    "sources": artifacts,
    "scope": "Type-level correspondence across specimens. Unmatched old identifiers stay null. Equal-duration preceding baseline except for 30 s stimulation, which uses the full 20 s pre-period. Use the actual time column (0.667 s spacing), not a nominal frame count. ArcLight increases with hyperpolarization. Calcium is not a voltage readout. The paper reports no detectable calcium response of CCHa2R-RA to direct BiT activation.",
    "registration": register(),
    "records": measure(),
}
target = ROOT / "audit/bit_measurement.json"
payload = json.dumps(report, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
if args.check:
    assert target.read_text() == payload
else:
    target.write_text(payload)
for row in report["records"]:
    print(
        row["target"],
        row["source"],
        row["protocol"],
        row["n"],
        [round(d["average"], 3) for d in row["effects"]],
    )
