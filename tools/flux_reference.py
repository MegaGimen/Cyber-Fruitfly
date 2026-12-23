"""Reproduce group medians and D. melanogaster gas measurements from the source publications."""
from pathlib import Path
import csv, os, sys, re, json, hashlib, requests, subprocess, fitz
import xml.etree.ElementTree as xml

root = Path(__file__).resolve().parents[1]
tmp = Path(os.environ.get("CYBER_FLUX", "/tmp/cyber-water-physiology"))
tmp.mkdir(parents=True, exist_ok=True)
sources = {}


def obtain(name, url, sha):
    path = tmp / name
    sources[name] = dict(url=url, sha=sha)
    if not path.exists():
        r = requests.get(url, timeout=65)
        r.raise_for_status()
        assert hashlib.sha256(r.content).hexdigest() == sha
        path.write_bytes(r.content)
    assert hashlib.sha256(path.read_bytes()).hexdigest() == sha
    return path


def lines(page, match, spans):
    tick = [q["rect"] for q in page.get_drawings() if match(q["rect"])]
    result = []
    for v in sorted(tick, key=lambda x: x.x0):
        a = [
            r["rect"]
            for r in page.get_drawings()
            if len(r["items"]) == 1
            and v.y0 <= r["rect"].y0
            and r["rect"].y1 <= v.y1
            and spans[0] < r["rect"].width < spans[1]
            and r["rect"].height < 1.2
            and r["rect"].x0 > v.x1
            and r["rect"].x1 < v.x1 + spans[2]
        ]
        bars = []
        for r in sorted(a, key=lambda u: u.x0):
            y = (r.y0 + r.y1) / 2
            val = 0.6 * (v.y1 - y) / v.height
            bars.append(dict(x=round(r.x0, 4), y=round(y, 4), median=round(val, 5)))
        result.append(
            dict(
                axis=[round(y, 4) for y in v], perPt=round(0.6 / v.height, 6), bars=bars
            )
        )
    return result


def plume():
    pdf = obtain(
        "Plume.pdf",
        "https://pmc-oa-opendata.s3.amazonaws.com/PMC10005904.1/PMC10005904.1.pdf",
        "80e1c682b8b384d29c1052c3e4f28e4cd30586f50057bfd05573cf8cb53985e5",
    )
    f = fitz.open(pdf)
    # Upper tick is 0.6 on all three families of probability axes.
    wild = lines(
        f[4],
        lambda r: 367 < r.y0 < 371 and 0.8 < r.width < 1.3 and 57.4 < r.height < 58,
        (5.95, 6.3, 23),
    )
    antenna = lines(
        f[7],
        lambda r: 360 < r.y0 < 363 and 1 < r.width < 2 and 99 < r.height < 100,
        (7.6, 10.7, 138),
    )
    sens = lines(
        f[8],
        lambda r: 568 < r.y0 < 570 and r.width < 1 and 99 < r.height < 100,
        (7.5, 8.2, 140),
    )
    assert [len(r["bars"]) for r in wild] == [2, 2, 2]
    assert [len(r["bars"]) for r in antenna] == [8, 8]
    assert [len(r["bars"]) for r in sens] == [8]
    for k, t in enumerate(wild):
        for j, p in enumerate(t["bars"]):
            p["group"] = "WT"
            p["stimulus"] = ["water", "ACV"][j]
            p["nutrition"] = ["FH", "SD", "SH"][k]
    for k, t in enumerate(antenna):
        for j, p in enumerate(t["bars"]):
            p["group"] = ["WT", "Orco", "Orco filter", "antenna covered"][j // 2]
            p["stimulus"] = ["water", "ACV"][k]
            p["nutrition"] = ["FH", "SD"][j % 2]
    for j, p in enumerate(sens[0]["bars"]):
        p["group"] = ["Ir68a Kir", "Empty Kir"][(j % 4) // 2]
        p["stimulus"] = ["water", "ACV"][j // 4]
        p["nutrition"] = ["FH", "SD"][j % 2]
    return dict(figure2=wild, figure4=antenna, figure5=sens)


def gas():
    pdf = obtain(
        "L.pdf",
        "https://authors.library.caltech.edu/13628/1/LEHjeb00.pdf",
        "3b28466639b2ecb21467ac91e02b71aff658d8163eed35e3ca6699bca2b1388c",
    )
    raw = subprocess.check_output(["pdftotext", "-raw", str(pdf), "-"]).decode()
    block = [
        x
        for x in raw.splitlines()
        if re.match(r"^D\. melanogaster (10 27 |25 1\.06)", x)
    ]
    assert len(block) == 4
    records = []

    def val(x):
        return [float(z) for z in x.split("±")]

    for j, row in enumerate(block):
        k = row.replace("D. melanogaster ", "").replace("Hover flight", "Hover").split()
        if not j:
            h2o, co2, n = int(k[0]), int(k[1]), val(k[2])
            assert h2o == 10 and co2 == 27
            records.append(
                dict(
                    trial="rest",
                    massMG=n,
                    waterN=h2o,
                    carbonN=co2,
                    waterNLh=val(k[5]),
                    co2ULh=val(k[3]),
                )
            )
        else:
            assert k[2] in ["Minimum", "Hover", "Maximum"] and int(k[0]) == 25
            records.append(
                dict(
                    trial=k[2],
                    massMG=val(k[1]),
                    waterN=25,
                    carbonN=25,
                    waterNLh=val(k[7]),
                    co2ULh=val(k[5]),
                    forceToWeight=val(k[9]),
                    flightOverRest=float(k[4]),
                )
            )
    assert "21.4 Jml" in raw and "0.56mgH2Omg" in raw and "1.19mgglycogenml" in raw
    for z in records:
        # 1 microlitre CO2 -> 0.001 mL -> 1.19 micrograms of glycogen
        z["glycogenEquivalentNLh"] = round(z["co2ULh"][0] * 1.19 * 0.56, 5)
        z["powerUW"] = round(z["co2ULh"][0] * 21.4 / 3.6, 5)
        if z["trial"] != "rest":
            z["netIncrementNLh"] = round(
                z["waterNLh"][0] - z["glycogenEquivalentNLh"], 5
            )
    # The rest sample was inferred by mass change. Table 3 explicitly
    # subtracts pre-flight gas exchange. It cannot replace total water loss.
    assert records[2]["waterNLh"] == [104, 23.4]
    return records


def store(dest, d):
    text = json.dumps(d, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    if "--check" in sys.argv:
        assert dest.read_text() == text
    else:
        dest.write_text(text)


def main():
    p = plume()
    for k, g in p.items():
        print(k, [[a["median"] for a in t["bars"]] for t in g])
    h = gas()
    print("water", [(a["trial"], a.get("netIncrementNLh"), a["powerUW"]) for a in h])
    store(
        root / "results/unified/flux/measurements.json",
        dict(sources=sources, plume=p, gas=h),
    )


if __name__ == "__main__":
    main()
