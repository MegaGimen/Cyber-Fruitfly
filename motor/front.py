"""R1-R6 contacts onto L2 under the same frontal rays as Retina.sense.

Select photoreceptors by the supplied approximate eye map. A partial
cartridge is not extrapolated or filled by mirroring the opposite eye.
"""

import argparse
import csv
import json
import math
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parents[1]
folder = root / "native_fly/graph"
target = root / "motor/front.json"


def build():
    eyes = json.loads((root / "fly-brain/public/data/bodymap.json").read_text())["eyes"]
    labels = {}
    with (folder / "nodes.csv").open() as f:
        for i, r in enumerate(csv.DictReader(f)):
            if r["type"] in ("L2", "R1-R6"):
                labels[i] = (int(r["bodyId"]), r["type"])
    ptr, post, n = (np.load(folder / (name + ".npy"), mmap_mode="r") for name in ("ptr", "post", "counts"))
    fields = []
    dst = []
    weights = []
    selected = set()
    for e in eyes:
        for i, az, el in zip(e["idx"], e["az"], e["el"], strict=True):
            if i not in labels or labels[i][1] != "R1-R6" or abs(math.radians(az)) >= 0.47:
                continue
            assert i not in selected
            selected.add(i)
            connected = []
            for j in range(int(ptr[i]), int(ptr[i + 1])):
                k = int(post[j])
                if k in labels and labels[k][1] == "L2":
                    connected.append((k, int(n[j])))
            if not connected:
                continue
            for k, count in connected:
                if k not in dst:
                    dst.append(k)
                weights.append([len(fields), dst.index(k), count])
            fields.append([i, labels[i][0], e["side"], az, el])
    assert len(selected) == 170 and len(fields) == 163 and len(dst) == 93
    assert len(weights) == 170 and sum(e[-1] for e in weights) == 6202
    return {
        "frontalCandidates": len(selected),
        "fields": fields,
        "lamina": [[i, labels[i][0]] for i in dst],
        "links": weights,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    data = build()
    if args.check:
        assert json.loads(target.read_text()) == data
    else:
        target.write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print(
        len(data["fields"]),
        "R1-R6 cells,",
        len(data["lamina"]),
        "L2 cells,",
        sum(w for i, k, w in data["links"]),
        "contacts",
    )
