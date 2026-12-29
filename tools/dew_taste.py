"""Independent anatomy, sensory imaging, response counts, and published simulation curves.

These tables provide tests, never instructions to the chamber. Keep the original
cell IDs as decimal strings until conversion into simulation indices.
"""
import csv, re, json, ast, os, hashlib, zipfile, sys, statistics
from xml.etree import ElementTree as ET
from pathlib import Path
from dew_data import fetched, base, out, write

assets = [
    (
        "9292995",
        "elife-79887-fig3-data1.xlsx",
        "8258ac1e7bd49ff9dae01dca796d85dadbb595940a9a030abf20fe7d11ccc987",
    ),
    (
        "9292995",
        "elife-79887-fig3-figsupp1-data1.xlsx",
        "6070a93d2b56ff9ebc0c474dbae6d8e2095b25ec4ed63f38ebc48940b2ed4084",
    ),
    (
        "11446845",
        "41586_2024_7763_MOESM2_ESM.xlsx",
        "6922e16825aa0c92a28e2a634b073dcad7641e9c9283c4b9d8ee1e34e6d9b8d9",
    ),
]


class Excel:
    def __init__(self, asset):
        pmc, key, sha = assets[asset]
        url = f"https://pmc-oa-opendata.s3.amazonaws.com/PMC{pmc}.1/" + key
        import io

        z = self.z = zipfile.ZipFile(
            io.BytesIO(fetched(key if asset < 2 else "shiu.xlsx", url, sha))
        )
        self.sheets = [
            p.get("name")
            for p in ET.fromstring(z.read("xl/workbook.xml")).findall(".//{*}sheet")
        ]
        self.strings = [
            "".join(p.itertext()) for p in ET.fromstring(z.read("xl/sharedStrings.xml"))
        ]

    def sheet(self, pattern):
        (i,) = [j + 1 for j, k in enumerate(self.sheets) if pattern in k]
        matrix = []
        with self.z.open(f"xl/worksheets/sheet{i}.xml") as stream:
            for _, row in ET.iterparse(stream, events=["end"]):
                if not row.tag.endswith("}row"):
                    continue
                data = {}
                for c in row.findall("{*}c"):
                    v = c.findtext("{*}v")
                    if not v:
                        continue
                    label = re.match("^([A-Z]+)", c.get("r")).group(1)
                    data[label] = self.strings[int(v)] if c.get("t") == "s" else v
                k = int(row.get("r"))
                while len(matrix) < k - 1:
                    matrix.append({})
                matrix.append(data)
                row.clear()
        return matrix


def water_group(sheet, title):
    # The two regular-AHL groups have different sample counts, so column N
    # is a control in one sheet but a treatment in the other. Match exactly
    # the labels used by the authors, including the 2hrdesss spelling.
    match = re.fullmatch(r"Fly[0-9]+_(fed|2hrdesss?|1hrregAHL|pseudodess)_water", title)
    if not match:
        raise ValueError("Unknown water recording: " + title)
    conditions = {
        "ppk28_P": {"1hrregAHL": "fed", "pseudodess": "osmotic"},
        "ppk28_D": {"fed": "fed", "2hrdess": "dry", "2hrdesss": "dry"},
    }
    return conditions[sheet][match[1]]


def imaging():
    result = {}
    for which, cases in [
        (0, ["Usnea", "Phantom"]),
        (1, ["ppk28_D", "ppk28_P", "Usnea"]),
    ]:
        w = Excel(which)
        for obj in cases:
            a = w.sheet(obj)
            vals = a[2:57]
            dt = [float(r["B"]) for r in vals]
            assert len(vals) == 55 and all(
                abs(v - 1.2 * j) < 1e-5 for j, v in enumerate(dt)
            )
            on = [j for j, q in enumerate(vals) if int(q["C"]) > 0]
            assert min(on) == 20
            key = ("main-" if which == 0 else "supp-") + obj
            sample = []
            for k, title in a[1].items():
                if not re.search("fly", title, re.I):
                    continue
                if obj.startswith("ppk28"):
                    kind = water_group(obj, title)
                else:
                    kind = title.split("_")[-1].lower()
                traces = [float(r[k]) if k in r else None for r in vals]

                def average(numbers):
                    present = [traces[j] for j in numbers if traces[j] is not None]
                    return statistics.mean(present) if present else None

                pre = average(range(10, 20))
                mean = average(on)
                sample.append(
                    {
                        "column": k,
                        "name": title,
                        "condition": kind,
                        "missing": traces.count(None),
                        "pre": pre,
                        "during": mean,
                        "difference": None
                        if mean is None or pre is None
                        else mean - pre,
                    }
                )
            assert sample
            summary = {}
            for kind in sorted(set(v["condition"] for v in sample)):
                x = [
                    v["difference"]
                    for v in sample
                    if v["condition"] == kind and v["difference"] is not None
                ]
                summary[kind] = {
                    "n": len(x),
                    "mean": statistics.mean(x),
                    "median": statistics.median(x),
                    "above": sum(v > 0 for v in x),
                }
            result[key] = {
                "title": a[0]["A"],
                "source": which,
                "interval": 1.2,
                "on": on,
                "sample": sample,
                "summary": summary,
            }
            print(
                key,
                on[0],
                on[-1],
                [
                    (k, v["n"], round(v["mean"], 4), v["above"])
                    for k, v in summary.items()
                ],
            )
    return result


def published():
    w = Excel(2)
    count = w.sheet("9B Water")
    behavior = []
    for i in range(2, 46, 4):
        names, num, n = count[i - 1 : i + 2]
        if not num:
            continue
        row = {"line": names["A"], "entry": i, "pairs": []}
        for off, on in [("B", "C"), ("D", "E"), ("F", "G")]:
            pair = [int(num[off]), int(n[off]), int(num[on]), int(n[on])]
            assert pair[0] <= pair[1] and pair[2] <= pair[3]
            row["pairs"].append({"names": [names[off], names[on]], "counts": pair})
        behavior.append(row)
    us = next(x for x in behavior if "Usnea" in x["line"])
    assert us["pairs"][2]["counts"] == [31, 40, 4, 40]
    print(
        "independent response counts",
        len(behavior),
        us["line"],
        [t["counts"] for t in us["pairs"]],
    )
    phys = w.sheet("Table 5 Water")
    measured = [
        q
        for q in phys[1:]
        if q.get("A")
        in (
            "Usnea",
            "Phantom",
            "Rattle",
            "G2N-1",
            "Fdg",
            "Roundup",
            "Zorro",
            "Clavicle",
            "Fudog",
        )
    ]
    repo = Path(os.environ.get("CYBER_SHIU", base.parent / "Drosophila_brain_model"))
    cache = Path(os.environ.get("CYBER_PALATE", "/tmp/cyber-palate"))

    def local(file, digest):
        p = repo / file if (repo / file).is_file() else cache / file
        assert hashlib.sha256(p.read_bytes()).hexdigest() == digest
        return p

    nb = local(
        "figures.ipynb",
        "33cd73c0b4b4a291c51b7bab639c4fa28978e49e111ff0d6adbca5687addb84c",
    )
    op = local(
        "2023_03_23_completeness_630_final.csv",
        "e6b71e17671a9bdb05f55e4bc6774640a1418cb7a05125e0fc994ad40f9bfdfb",
    )
    content = "\n".join(
        "".join(x["source"])
        for x in json.loads(nb.read_text())["cells"]
        if x["cell_type"] == "code"
    )
    water = [
        str(k)
        for k in ast.literal_eval(
            re.search(r"\bneu_water\s*=\s*(\[[^\]]+\])", content).group(1)
        )
    ]
    sugar = [
        str(k)
        for k in ast.literal_eval(
            re.search(r"\bneu_sugar\s*=\s*(\[[^\]]+\])", content).group(1)
        )
    ]
    assert (
        len(set(water)) == 18 and len(set(sugar)) == 21 and not set(sugar) & set(water)
    )
    table = w.sheet("6A Water Firing")
    doses = list(range(20, 261, 20))
    columns = "CDEFGHIJKLMNO"
    assert [table[0][k] for k in columns] == [f"waterR_{j}Hz" for j in doses]
    byname = json.loads((base / "results/unified/sap/names.json").read_text())["byName"]
    payload = {"water": water, "sugar": sugar, "MN9": ["720575940660219265"]}
    for k in ["usnea", "phantom", "G2N_1", "roundup", "rattle"]:
        if k in byname:
            payload[k] = [v for v, _ in byname[k]["female"]]
    ids = set(sum(payload.values(), []))
    with op.open() as h:
        pos = {k: i for i, (k, _) in enumerate(list(csv.reader(h))[1:]) if k in ids}
    assert set(pos) == ids, ids - set(pos)
    annot = {}
    with (base / "results/neural/female.tsv").open() as h:
        for row in csv.DictReader(h, delimiter="\t"):
            k = row["root_id"]
            if k in ids:
                annot[k] = [
                    row[q]
                    for q in (
                        "cell_type",
                        "side",
                        "top_nt",
                        "top_nt_conf",
                        "known_nt",
                        "known_nt_source",
                    )
                ]
    records = {
        q["A"]: {"name": q.get("B"), "hz": [float(q[k]) for k in columns]}
        for q in table[1:]
        if q.get("A") in ids
    }
    assert all(
        i in records
        for group in ["water", "MN9", "usnea", "phantom"]
        for i in payload[group]
    )
    print(
        "curves",
        len(records),
        [
            (records[i]["name"], records[i]["hz"][7])
            for i in payload["MN9"] + payload["usnea"]
        ],
    )
    groups = {k: [pos[i] for i in v] for k, v in payload.items()}
    assert (
        groups["MN9"][0]
        == json.loads((base / "results/unified/palate/ref630.json").read_text())[
            "target"
        ]["index"]
    )
    return {
        "behavior": behavior,
        "responses": [phys[0], *measured],
        "groups": groups,
        "ids": payload,
        "aliases": annot,
        "doses": doses,
        "curves": records,
    }


def main():
    out.mkdir(parents=True, exist_ok=True)
    panels = imaging()
    curves = published()
    write(out / "comparison.json", {"source": assets, "calcium": panels, **curves})


if __name__ == "__main__":
    main()
