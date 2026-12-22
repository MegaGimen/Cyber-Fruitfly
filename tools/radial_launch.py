"""Export the missing direct projection using original row IDs, no fitting."""
import json, sys
from collections import Counter
from radial_voltage import Data
from radial_data import save, root
import numpy as np


def build():
    g = Data()
    a = g.layer("loom_launch")
    q = json.loads((root / "motor/projections.json").read_text())
    k = json.loads((root / "motor/initiation.json").read_text())
    assert list(g.d["loom"]) == q["groups"]["loom"]
    assert list(g.d["launch"]) == k["groups"]["drive"]
    assert not set(k["groups"]["drive"]) & set(q["groups"]["long"])
    assert all(q["cells"][str(i)][3] == 1 for i in g.d["loom"])
    sex = g.d["launchBody"]
    z = dict(
        pre=g.d["loom"].tolist(),
        post=g.d["launch"].tolist(),
        ptr=a.indptr.tolist(),
        cell=a.indices.tolist(),
        count=a.data.astype(int).tolist(),
    )
    raw = json.dumps(z, separators=(",", ":")) + "\n"
    path = root / "radial/launch.json"
    if "--check" in sys.argv:
        assert path.read_text() == raw
    else:
        path.write_text(raw)
    cells = {}
    total = Counter()
    for j, i in enumerate(z["post"]):
        groups = Counter()
        for p in range(z["ptr"][j], z["ptr"][j + 1]):
            name = str(g.d["loomType"][z["cell"][p]])
            w = z["count"][p]
            groups[name] += w
            total[name] += w
        cells[int(sex[j])] = dict(type=str(g.d["launchType"][j]), contacts=groups)
    save(
        "launch_map.json",
        dict(pairs=a.nnz, contacts=int(a.sum()), sources=total, cells=cells),
    )
    print(a.nnz, a.sum(), total)


if __name__ == "__main__":
    build()
