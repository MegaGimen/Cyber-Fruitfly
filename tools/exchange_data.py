"""Independent gas, tissue and survival measurements. No simulation trajectory needed."""
from pathlib import Path
import csv, hashlib, io, sys, json, os, statistics as st, math, zipfile, subprocess
from collections import Counter, defaultdict
from xml.etree import ElementTree as et
from urllib.request import urlopen

root = Path(__file__).resolve().parents[1]
out = root / "results/unified/exchange"
local = Path(os.environ.get("CYBER_FUELS", "/tmp/cyber-fuels"))
local.mkdir(parents=True, exist_ok=True)
base = "https://pmc-oa-opendata.s3.amazonaws.com/PMC6994176.1/"
data = {
    "pbio.3000595.s028.xlsx": "e70a24bea9ae8f3c373a8ec8ce29d0db9c2873dfdaf3fbf1f666017a8592e1df",
    "pbio.3000595.s029.csv": "34bfb4051dc59fb48cd071899a72d3c80a6c27826c0156c7576ec6b99d5450da",
    "pbio.3000595.s031.xlsx": "1422913f9fc5488181df24e563131149af3094c0b7a511ba1d90098fa29cea40",
    "dry.pdf": "6ab35e179109ddaa6b9be96ae68d2026187426fc9e87670d6b4c1aa003521347",
}
external = "https://labs.biology.ucsd.edu/markow/articles/Effects%20of%20starvation%20and%20desiccation.pdf"


def read_sources():
    sources = {}
    for k, v in data.items():
        p = local / k
        url = external if k == "dry.pdf" else base + k
        if not p.is_file():
            p.write_bytes(urlopen(url, timeout=60).read())
        assert hashlib.sha256(p.read_bytes()).hexdigest() == v
        sources[k] = dict(url=url, sha256=v)
    return sources


def save(p, t):
    s = json.dumps(t, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n"
    if "--check" in sys.argv:
        assert p.read_text() == s, p
    else:
        p.write_text(s)


def sheet(name, idx, heading):
    with zipfile.ZipFile(local / name) as z:
        book = et.fromstring(z.read("xl/workbook.xml"))
        assert book.findall(".//{*}sheet")[idx - 1].get("name") == heading
        ss = [
            "".join(k.itertext()) for k in et.fromstring(z.read("xl/sharedStrings.xml"))
        ]
        fields = []
        for row in et.fromstring(
            z.read("xl/worksheets/sheet" + str(idx) + ".xml")
        ).findall(".//{*}row"):
            q = {}
            for cell in row.findall("{*}c"):
                target = cell.find("{*}v")
                if target is None:
                    continue
                key = cell.get("r").rstrip("0123456789")
                q[key] = (
                    ss[int(target.text)] if cell.get("t") == "s" else float(target.text)
                )
            fields.append(q)
    return fields


def survival():
    by = {}
    for index, label in ((2, "Canton-S"), (3, "w^1118"), (7, "Oregon-R")):
        data = sheet("pbio.3000595.s031.xlsx", index, label + " STVresistance")
        assert data[0]["A"] == "genotype" and data[0]["B"] == "time"
        for sex in ["M", "F"]:
            raw = [r for r in data[1:] if r["A"] == sex]
            assert len(raw) > 100
            assert all(r["C"] == 1 and r["B"] % 12 == 0 for r in raw)
            hours = list(int(r["B"]) for r in raw)
            by[label + " " + sex] = dict(
                n=len(raw),
                deaths=[[k, v] for k, v in sorted(Counter(hours).items())],
                median=st.median(hours),
            )
    return by


def stores():
    name = "pbio.3000595.s028.xlsx"
    tests = [
        (1, "Canton-S % body fat", "ABC", "lipid", 1),
        (2, "w1118 % body fat", "IJK", "lipid", 1),
        (9, "w1118 - other metabolites", "EFG", "glucose", 2),
        (9, "w1118 - other metabolites", "IJK", "glycogen", 2),
    ]
    values = []
    for i, label, cols, source, skip in tests:
        table = sheet(name, i, label)
        assert table[skip - 1][cols[1]] == "time (hours post-starvation)"
        acc = defaultdict(list)
        for q in table[skip:]:
            if cols[2] not in q:
                continue
            acc[(q[cols[0]], int(q[cols[1]]))].append(q[cols[2]])
        for (s, h), d in sorted(acc.items()):
            assert s in "FM" and h % 12 == 0 and min(d) >= 0
            values.append(
                dict(
                    group=label.split()[0],
                    sex=s,
                    measured=source,
                    h=h,
                    n=len(d),
                    avg=round(st.mean(d), 8),
                    sem=round(st.stdev(d) / len(d) ** 0.5, 8),
                )
            )
    return values


def gas():
    raw = list(
        csv.reader(
            (local / "pbio.3000595.s029.csv").read_text(encoding="latin1").splitlines()
        )
    )
    assert raw[0][8:12] == ["o2 (µL/h)", "co2 (µL/h)", "RQ", "time (min)"]
    animals = {}
    days = {}
    for r in raw[1:]:
        sex, condition, identity = r[:3]
        visit = days.setdefault(r[5], len(days))
        info = (
            sex.upper(),
            "fed" if condition == "control" else "starved",
            visit,
            float(r[6]),
            float(r[7]),
        )
        assert condition in ("control", "starve")
        ref, readings = animals.setdefault(int(identity), (info, []))
        assert ref == info
        readings.append((int(r[11]), float(r[8]), float(r[9]), float(r[10])))
    assert len(raw) - 1 == 1760 and len(animals) == 80
    bins = [2, 4, 8, 12, 16, 20, 22]
    slices = list(zip(bins, bins[1:]))
    ans = []
    unit = 20.1 / 3.6
    for ident, (info, values) in sorted(animals.items()):
        sex, condition, day, start, end = info
        assert len(values) == 22
        assert all(b[0] - a[0] == 67 for a, b in zip(values, values[1:]))
        parts = [[v for v in values if lo * 60 <= v[0] < hi * 60] for lo, hi in slices]
        good = sum(parts, [])
        assert all(parts) and len(good) == len(
            [x for x in values if 120 <= x[0] < 1320]
        )

        def avg(a, k):
            return st.mean(t[k] for t in a)

        def power(a):
            return avg(a, 1) * unit

        covariates = [round(power(p), 7) for p in parts]
        by_duration = (
            sum((hi - lo) * power(p) for (lo, hi), p in zip(slices, parts)) / 20
        )
        ans.append(
            dict(
                id=ident,
                sex=sex,
                condition=condition,
                batch=day,
                mg=start,
                end=end,
                n=len(good),
                o2=round(avg(good, 1), 8),
                co2=round(avg(good, 2), 8),
                rq=round(avg(good, 3), 8),
                minimumRQ=min(v[3] for v in good),
                maximumRQ=max(v[3] for v in good),
                power=round(power(good), 7),
                byHour=round(by_duration, 7),
                all=round(power(values), 7),
                slices=covariates,
            )
        )
    assert len(days) > 10
    return dict(
        n=len(raw) - 1,
        batches=len(days),
        intervals=slices,
        oxygenJPerML=20.1,
        samples=ans,
    )


def check_table():
    # OCR-independent transcription in the D. melanogaster columns only.
    txt = subprocess.check_output(
        ["pdftotext", "-layout", str(local / "dry.pdf"), "-"]
    ).decode()
    lines = txt.split("Table 2\nRates of substrate use")[-1].split(
        "Table 3\nRates of energy production"
    )
    assert len(lines) == 2
    factors = [17.6, 39.3, 17.8]
    results = {}
    for sex, values, reported in [
        ("F", [0.562, 1.441, 0.414], [0.0099, 0.0667, 0.0074, 0.0840]),
        ("M", [0.625, 0.818, 0.294], [0.011, 0.0322, 0.0052, 0.0484]),
    ]:
        block = "A. Females" if sex == "F" else "B. Males"
        for text, listed, places in [(lines[0], values, 3), (lines[1], reported, 4)]:
            column = text.split(block, 1)[1].split("Desiccation:", 1)[0]
            for v in listed:
                assert any(f"{v:.{places}f}" in r[:56] for r in column.splitlines()), v
        raw = [round(x * y / 1000, 8) for x, y in zip(values, factors)]
        results[sex] = dict(
            rateMicrogramPerHour=values,
            energyJPerMg=factors,
            recomputedJHour=raw,
            printedJHour=reported,
            printedUW=round(reported[-1] / 0.0036, 7),
            computedUW=round(sum(raw) / 0.0036, 7),
        )
    return results


def fit(obs):
    # Hold out whole acquisition dates, across all chambers. Pooled group means
    # used in the emulator are computed separately after the comparisons.
    result = []
    models = ["prior", "pooled", "condition", "sex", "sexAndDiet", "perMass"]
    for p in obs:
        training = [q for q in obs if q["batch"] != p["batch"]]
        bysex = [q for q in training if q["sex"] == p["sex"]]
        same = [q for q in bysex if q["condition"] == p["condition"]]
        treatment = [q for q in training if q["condition"] == p["condition"]]
        avg = lambda cells: st.mean(q["power"] for q in cells)
        prediction = [
            38,
            avg(training),
            avg(treatment),
            avg(bysex),
            avg(same),
            p["mg"] * st.mean(q["power"] / q["mg"] for q in same),
        ]
        person = [round(x, 7) for x in prediction]
        result.append(dict(id=p["id"], day=p["batch"], n=len(same), estimate=person))
    scores = {
        k: round(
            st.mean(abs(r["estimate"][j] - p["power"]) for r, p in zip(result, obs)), 7
        )
        for j, k in enumerate(models)
    }
    summaries = []
    for sex in ["F", "M"]:
        for cond in ["fed", "starved"]:
            q = [o for o in obs if o["sex"] == sex and o["condition"] == cond]
            assert len(q) == 20
            avg = {
                k: round(st.mean(o[k] for o in q), 7)
                for k in ["power", "o2", "co2", "mg", "byHour", "all"]
            }
            sem = st.stdev(o["power"] for o in q) / len(q) ** 0.5
            summaries.append(
                dict(sex=sex, condition=cond, n=len(q), mean=avg, sem=round(sem, 7))
            )
    return dict(models=models, predictions=result, mae=scores, estimates=summaries)


def main():
    sources = read_sources()
    res = gas()
    history = survival()
    reserve = stores()
    table = check_table()
    check = fit(res["samples"])
    export = {
        sex: {
            r["condition"]: r["mean"]["power"]
            for r in check["estimates"]
            if r["sex"] == sex
        }
        for sex in ["F", "M"]
    }
    save(
        out / "measurements.json",
        dict(
            sources=sources,
            oxygen=res,
            history=history,
            tissue=reserve,
            independent=table,
            cross=check,
        ),
    )
    save(root / "exchange/power.json", export)
    print(export, check["mae"], sum(r["n"] for r in history.values()), len(reserve))


if __name__ == "__main__":
    main()
