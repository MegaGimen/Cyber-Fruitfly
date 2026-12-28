"""Extract the independent Dsk and receptor measurements in Guo et al. (2021).

Original Excel source is PLOS Genetics S7, CC BY. This is an experimental
reference; its columns are not parameters fitted to simulation outcomes.
"""
import argparse
import hashlib
import json
import re
import statistics as st
import xml.etree.ElementTree as et
from pathlib import Path
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
source = "https://journals.plos.org/plosgenetics/article/file?type=supplementary&id=10.1371/journal.pgen.1009724.s017"
sha = "582c72734aa7d42185a340bee46d2d3803ddc5c7f8893f72250f65b6017f9b82"


def extract(file):
    assert hashlib.sha256(file.read_bytes()).hexdigest() == sha
    with ZipFile(file) as book:
        names = [i.get("name") for i in et.fromstring(book.read("xl/workbook.xml")).findall(".//{*}sheet")]
        strings = ["".join(q.itertext()) for q in et.fromstring(book.read("xl/sharedStrings.xml"))]

        def sheet(num, cols):
            table = {}
            idx = names.index("Figure " + str(num)) + 1
            with book.open(f"xl/worksheets/sheet{idx}.xml") as f:
                for _, row in et.iterparse(f):
                    if not row.tag.endswith("}row"):
                        continue
                    for cell in row.findall("{*}c"):
                        pos = cell.attrib["r"]
                        col = re.fullmatch(r"([A-Z]+)\d+", pos).group(1)
                        v = cell.findtext("{*}v")
                        if col in cols and v:
                            table[pos] = strings[int(v)] if cell.get("t") == "s" else float(v)
                    row.clear()
            return table

        raw = {5: sheet(5, ["B", "C", "E", "F", "K", "L", "BI", "BJ"]),
               7: sheet(7, ["P", "Q", "R"]), 9: sheet(9, ["B", "C", "E", "F"])}

    def col(num, c, r, n=None):
        table = raw[num]
        cells = [(k, v) for k, v in table.items() if re.fullmatch(c + r"\d+", k) and int(k[len(c):]) > r]
        x = [v for k, v in cells]
        assert len(x) >= 2 and (n is None or n == len(x))
        assert all(isinstance(v, float) for v in x)
        return {"header": table[c + str(r)], "range": f"{cells[0][0]}:{cells[-1][0]}",
                "n": len(x), "values": x, "mean": st.mean(x), "sd": st.stdev(x)}

    measures = {}
    for lab, fig, cols in [
        ("headDskExpression", "5A", ["B", "C"]), ("DSKIntensity", "5C", ["E", "F"]),
        ("arcLightSD", "5E", ["K", "L"]), ("CaLexA", "5H", ["BI", "BJ"]),
        ("labellar17D3Transcript", "9A", ["B", "C"]), ("proleg17D3Transcript", "9B", ["E", "F"]),
    ]:
        groups = [col(int(fig[0]), c, 2 if fig[0] == '5' else 3) for c in cols]
        measures[lab] = {"panel": fig, "groups": groups}
    refed, fasted, light = [col(7, c, 3, n) for c, n in zip(["P", "Q", "R"], [9, 13, 17])]
    assert refed["header"] == "Refed" and fasted["header"] == "Starved"
    assert light["header"].startswith("Starved with light")
    return {
        "doi": "10.1371/journal.pgen.1009724", "source": source, "sha256": sha,
        "otherReadouts": measures,
        "panel7G": {"units": "spikes/s",
                    "scope": "Female adult, 7-10 days, labellar L sensillum, 100 mM sucrose. 24 h starvation, 90 min refeeding or 30 min optical Dsk-cell activation. No male or tarsal firing rate was measured in 7G.",
                    "refed": refed, "starved": fasted, "stimulated": light,
                    "lightOverStarved": light["mean"] / fasted["mean"],
                    "refedOverStarved": refed["mean"] / fasted["mean"]}
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help=source)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    dest = root / "audit/dsk_measurement.json"
    values = extract(args.source)
    text = json.dumps(values, indent=2, ensure_ascii=False) + "\n"
    if args.check:
        if dest.read_text() != text:
            raise SystemExit("DSK measurements differ from source")
    else:
        dest.write_text(text)
    print("7G", values["panel7G"]["lightOverStarved"], values["panel7G"]["refedOverStarved"])
