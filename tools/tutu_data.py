"""Recalculate event counts and latency summaries from Schretter et al.'s public sheets."""
from pathlib import Path
import openpyxl, hashlib, json, os, sys, urllib.request
from statistics import median

root = Path(__file__).resolve().parents[1]
cache = Path(os.environ.get("CYBER_MORPH", "/tmp/agg/morph"))
cache.mkdir(exist_ok=True, parents=True)
source = {}


def table(n, digest):
    url = f"https://pmc-oa-opendata.s3.amazonaws.com/PMC11735400.1/41586_2024_8255_MOESM{n}_ESM.xlsx"
    file = cache / f"t{n}.xlsx"
    if not file.exists():
        with urllib.request.urlopen(url, timeout=45) as r:
            file.write_bytes(r.read())
    assert hashlib.sha256(file.read_bytes()).hexdigest() == digest
    book = openpyxl.load_workbook(file, data_only=True, read_only=True)
    sheet = book.active
    values = list(sheet.values)
    source[sheet.title] = dict(url=url, sha256=digest)
    book.close()
    return values


a = table(12, "2527541bc7fe6d379b3fd8c94b738282d89413762212e38b22c9662eeb476d06")
b = table(10, "8f55a4affb0c856ab219a813cc4227b662b8a73abffc265faf69b4a7824b63ac")


def data(sheet, col):
    return [x[col] for x in sheet if type(x[col]) in (int, float)]


assert a[0][0] == "Firing Frequency (ms)"
sets = {}
for col in range(4):
    key = a[1][col - (col % 2)] + "_" + a[2][col]
    x = data(a, col)
    peaks = data(a, col + 5)
    sets[key] = dict(
        events=len(x),
        cells=len(peaks),
        densityHz=len(x) / (60 * len(peaks)),
        amplitudeMedian=median(peaks),
        interpretationHz=len(x) / sum(1 / z for z in x),
        reportedMedian=median(x),
    )
assert [v["events"] for v in sets.values()] == [1536, 1965, 1198, 1185]
assert [v["cells"] for v in sets.values()] == [9, 4, 8, 4]
latencies = {
    k.replace("\n", " "): dict(n=len(data(b, i)), ms=median(data(b, i)))
    for i, k in enumerate(b[0])
}
dest = root / "results/unified/identity/physiology.json"
report = dict(sheets=source, label=a[0][0], frequency=sets, latency=latencies)
if "--check" in sys.argv:
    assert report == json.loads(dest.read_text())
else:
    dest.write_text(json.dumps(report, indent=2) + "\n")
print(sets)
