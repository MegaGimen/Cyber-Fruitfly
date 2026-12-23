"""A geometry panel defined by compartment labels, independent of taste wiring."""
from npf_skeleton import prepare
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import csv, json, sys

root = Path(__file__).resolve().parents[1]
out = root / "results/unified/palate"


def write(name, data):
    path = out / name
    text = (
        json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        + "\n"
    )
    if "--check" in sys.argv:
        assert text == path.read_text(), path
    else:
        out.mkdir(parents=True, exist_ok=True)
        path.write_text(text)


def study():
    panel = []
    with open(root / "native_fly/graph/nodes.csv") as f:
        for i, r in enumerate(csv.DictReader(f)):
            if r["type"].startswith(("GNG", "DNg")):
                panel.append(dict(index=i, body=int(r["bodyId"]), name=r["type"]))
    assert len(panel) == len({q["body"] for q in panel}) == 2508
    with ThreadPoolExecutor(max_workers=2) as pool:
        for i, r in enumerate(pool.map(prepare, [q["body"] for q in panel])):
            panel[i].update(r)
            if i % 100 == 0:
                print(i, flush=True)
    print(len(panel), sum(bool(q["bins"]) for q in panel), flush=True)
    write("panel.json", panel)


if __name__ == "__main__":
    study()
