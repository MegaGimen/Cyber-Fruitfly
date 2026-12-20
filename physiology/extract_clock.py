"""MaleCNS ER5, ExR1 and EPG contacts. Preserve IDs across the compass project."""
from pathlib import Path
import json, sys
import numpy as np

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "ecology"))
from map import group, ptr, q, counts, nodes, typ, sign

epg = json.loads((root / "motor/compass.json").read_text())["groups"]["epg"]
assert set(epg) == set(group("EPG"))
groups = dict(er5=group("ER5").tolist(), exr=group("ExR1").tolist(), epg=epg)
cells = {
    i: [int(nodes[i]["bodyId"]), str(typ[i]), float(sign[i])]
    for ids in groups.values()
    for i in ids
}


def edges(src, dst):
    target = {i: j for j, i in enumerate(groups[dst])}
    out = []
    for k, i in enumerate(groups[src]):
        for a in range(ptr[i], ptr[i + 1]):
            if q[a] in target:
                out.extend([target[q[a]], k, int(counts[a])])
    return out


blocks = {
    name: edges(*name.split(">"))
    for name in ["er5>er5", "er5>exr", "exr>er5", "er5>epg", "exr>epg"]
}
for name, v in blocks.items():
    print(name, "edges", len(v) // 3, "contacts", sum(v[2::3]))
(root / "physiology/sleep.json").write_text(
    json.dumps(dict(cells=cells, groups=groups, edges=blocks), separators=(",", ":"))
    + "\n"
)
