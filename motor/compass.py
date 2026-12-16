"""Extract a single-specimen central-complex hypothesis from the local MCNS."""

from pathlib import Path
import sys, numpy as np, pandas as pd, json, re

here = Path(__file__).resolve().parent
root = here.parent
sys.path.insert(0, str(root / "ecology"))
from map import group, project, nodes, side

a = pd.read_feather(
    root / "doomfly/connectome_data/malecns_v1/annotations.feather", columns=["bodyId", "instance"]
)
inst = a.set_index("bodyId").reindex([int(x["bodyId"]) for x in nodes]).instance
cohorts = {
    "epg": ["EPG"],
    "delta": ["Delta7"],
    "pen": ["PEN_a(PEN1)"],
    "peg": ["PEG"],
    "pen2": ["PEN_b(PEN2)"],
    "relay": ["hDeltaA", "hDeltaG", "hDeltaH", "hDeltaM"],
    "wind": ["LNOa"],
    "pfn": ["PFNa"],
    "odor": ["FB5AB"],
    "h": ["hDeltaC"],
    "goal": ["FC2A", "FC2B", "FC2C"],
    "steer": ["PFL3"],
    "speed": ["PFL2"],
    "dn": ["DNa03", "DNa02"],
}
ids = {
    k: np.concatenate([group(t)[np.argsort(side[group(t)], kind="stable")] for t in items])
    for k, items in cohorts.items()
}
data = {}
for s, targets in [
    ("epg", "epg delta pen peg pfn steer speed"),
    ("delta", "epg pen peg pfn steer speed"),
    ("peg", "pen2"),
    ("pen2", "epg"),
    ("pen", "epg"),
    ("wind", "pfn"),
    ("pfn", "h"),
    ("odor", "h goal"),
    ("h", "goal relay"),
    ("relay", "steer speed goal"),
    ("goal", "steer speed"),
    ("steer", "dn"),
    ("speed", "dn"),
]:
    for dest in targets.split():
        w = project(ids[s], ids[dest])
        i, j = np.nonzero(w)
        assert len(i)
        print(
            s,
            dest,
            w.shape,
            "n",
            len(i),
            "sum",
            round(w.sum()),
            "range",
            round(w.sum(1).min()),
            round(w.sum(1).max()),
        )
        data[s + ">" + dest] = [v for r, k in zip(i, j) for v in [int(r), int(k), round(float(w[r, k]), 6)]]
cells = {
    int(i): [int(nodes[i]["bodyId"]), inst.iloc[i], int(side[i])]
    for i in np.concatenate(list(ids.values()))
}


def glom(i):
    sd, idx = re.search(r"_([LR])(\d+)", inst.iloc[i]).groups()
    return (1 if sd == "L" else -1) * int(idx)


pb = [glom(i) for i in ids["epg"]]
fc = [int(re.search(r"_C(\d+)", inst.iloc[i]).group(1)) for i in ids["goal"]]
assert set(map(abs, pb)) == set(range(1, 9))
(here / "compass.json").write_text(
    json.dumps(
        dict(groups={k: v.tolist() for k, v in ids.items()}, cells=cells, edges=data, pb=pb, fc=fc),
        separators=(",", ":"),
    )
    + "\n"
)
