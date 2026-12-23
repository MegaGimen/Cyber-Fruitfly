"""Published cellular currents and independent behavior controls, with the two connectomes kept apart."""
from pathlib import Path
from collections import Counter
from xml.etree import ElementTree as ET
from urllib.request import urlopen
import json, hashlib, os, sys, zipfile, statistics as stats, math

base = "https://pmc-oa-opendata.s3.amazonaws.com/PMC13624267.1/"
sources = {
    "original.xlsx": (
        "41467_2026_76608_MOESM4_ESM.xlsx",
        "ba730b0dd46cb0e44dadef284076f7c85f52ead2d3c94086f5a294df328b0d38",
    ),
    "extra.pdf": (
        "41467_2026_76608_MOESM1_ESM.pdf",
        "d973a037f0a0b0f10ea64f966b58d9ba804ec0df9bb2c1b9a9fb02e8878191ae",
    ),
}
local = Path(os.environ.get("CYBER_MB11", "/tmp/cyber-mb11"))
root = Path(__file__).resolve().parents[1]
out = root / "results/unified/mushroom"


def save(dest, data):
    txt = (
        json.dumps(data, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
        + "\n"
    )
    if "--check" in sys.argv:
        assert txt == dest.read_text(), dest
    else:
        dest.write_text(txt)


def files():
    local.mkdir(exist_ok=True, parents=True)
    for k, (name, digest) in sources.items():
        p = local / k
        if not p.is_file():
            p.write_bytes(urlopen(base + name, timeout=90).read())
        with p.open("rb") as f:
            assert hashlib.file_digest(f, "sha256").hexdigest() == digest


def book():
    z = zipfile.ZipFile(local / "original.xlsx")
    names = [
        k.get("name")
        for k in ET.fromstring(z.read("xl/workbook.xml")).findall(".//{*}sheet")
    ]
    ss = ["".join(k.itertext()) for k in ET.fromstring(z.read("xl/sharedStrings.xml"))]

    def read(key):
        r = ET.fromstring(z.read("xl/worksheets/sheet%d.xml" % (names.index(key) + 1)))
        d = {}
        for a in r.findall(".//{*}c"):
            v = a.find("{*}v")
            if v is None:
                continue
            d[a.get("r")] = ss[int(v.text)] if a.get("t") == "s" else float(v.text)
        return d

    return read


def families(tab, k):
    r = tab(k)
    cols = []
    for key, title in r.items():
        if key.lstrip("ABCDEFGHIJKLMNOPQRSTUVWXYZ") != "1":
            continue
        col = key[:-1]
        v = {
            int(cell[len(col) :]): x
            for cell, x in r.items()
            if cell.rstrip("0123456789") == col and cell != key and type(x) == float
        }
        if not v:
            continue
        x = list(v.values())
        cols.append(
            dict(
                col=col,
                label=str(title).strip(),
                n=len(v),
                mean=round(stats.mean(x), 7),
                median=round(stats.median(x), 7),
                raw=v,
            )
        )
    return cols


def get_iv(tab):
    response = tab("Fig6o")
    latency = tab("Figs7j")
    cols = "BCDEFGHIJKLMNO"
    levels = list(range(40, 106, 5))
    d = {"pA": levels, "durationMs": 300}
    for key, n, row, t in [("Hungry", 8, 3, 3), ("Fed", 4, 14, 15)]:
        for db, i in [(response, row), (latency, t)]:
            assert (
                db["B" + str(i - 2)] == key
                and [db[j + str(i - 1)] for j in cols] == levels
            )
        rates = [[response[c + str(i)] for c in cols] for i in range(row, row + n)]
        times = [[latency.get(c + str(j)) for c in cols] for j in range(t, t + n)]
        assert all(
            x >= 0 and abs(round(x * 0.3) - x * 0.3) < 0.01 for v in rates for x in v
        )
        assert all(x is None or 0 < x <= 0.30 for v in times for x in v)
        mismatch = []
        for i, c in enumerate(levels):
            present = sum(q[i] > 0 for q in rates)
            measured = sum(q[i] is not None for q in times)
            if present != measured:
                mismatch.append([c, present, measured])
        d[key.lower()] = dict(rate=rates, latencyS=times, reportedDifference=mismatch)
        print(
            key,
            n,
            "dose",
            [
                (pa, round(stats.mean([q[i] for q in rates]), 1))
                for i, pa in enumerate(levels)
                if pa in [40, 60, 80, 100, 105]
            ],
            "missing",
            mismatch,
        )
    return d


def graph_table(w):
    result = []
    for i in range(2, 50):
        if not all(c + str(i) in w for c in "ABC"):
            continue
        result.append([w["A" + str(i)], w["B" + str(i)], int(w["C" + str(i)])])
    return result


def main():
    files()
    tab = book()
    iv = get_iv(tab)
    selected = "Fig1c Fig1d Fig1e Fig1f Fig2b Fig3e Fig4b Fig4d Fig4e Fig4g Fig6c Fig6i Fig6j Fig6k Fig7c Fig7g Fig7o Fig8c Fig8e Fig8g Fig8j Fig8m Figs5c Figs5d Figs5g Figs10m".split()
    controls = {k: families(tab, k) for k in selected}
    assert all(len(v) >= 2 for v in controls.values())
    curves = {}
    for stage in ["hungry", "fed"]:
        q = iv[stage]
        means = [round(stats.mean(v), 5) for v in zip(*q["rate"])]
        curves[stage] = means
        print(stage, means)
    anatomy = dict(
        hemibrain=graph_table(tab("Fig3b")),
        flywire=graph_table(tab("Figs3b")),
        maleCNS=[["MBON11", "CRE021", 34], ["CRE021", "Tk-FruM", 71]],
    )
    assert ["PPL101", "MBON11", 894] in anatomy["flywire"]
    out.mkdir(parents=True, exist_ok=True)
    save(
        out / "electrical.json",
        dict(
            sources={k: [base + v, h] for k, (v, h) in sources.items()},
            anatomy=anatomy,
            iv=iv,
        ),
    )
    save(out / "controls.json", controls)
    save(root / "mushroom/current.json", dict(pA=iv["pA"], hz=curves))
    print("anatomical references", *[len(v) for v in anatomy.values()])
    for k in ["Fig1d", "Fig1e", "Fig7c", "Fig7o", "Fig8c", "Fig8e", "Fig8g"]:
        print(k, [(v["n"], round(v["mean"], 4)) for v in controls[k]])


if __name__ == "__main__":
    main()
