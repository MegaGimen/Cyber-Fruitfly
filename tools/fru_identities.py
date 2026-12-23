"""Trace Ruta's DC1/LC1 labels by exact MaleCNS aliases. Keep the wider
lineage aliases separate, even when historical descriptions group them."""
from pathlib import Path
from collections import Counter
import json, sys
import numpy as np
import pyarrow.feather as ft

root = Path(__file__).resolve().parents[1]
folder = root / "results/unified/central"
ann = root / "doomfly/connectome_data/malecns_v1/annotations.feather"
tbl = ft.read_table(
    ann,
    columns="bodyId type superclass somaSide fruDsx status synonyms".split(),
    use_threads=False,
)
tbl = tbl.filter(tbl["status"].to_numpy() == "Traced")
names = tbl["type"].to_numpy()
assert np.array_equal(
    tbl["bodyId"].to_numpy(),
    np.fromfile(
        root / "fly-brain/public/data/neurons.bin", "<i8", offset=8, count=165122
    ),
)
tags = [s or "" for s in tbl["synonyms"].to_pylist()]
out = {}
cells = {}
for label, tag in [
    ("DC1", "Ruta 2010: DC1"),
    ("LC1", "Ruta 2010: LC1"),
    ("aspF", "Cachero 2010: aSP-f"),
    ("aspK", "Cachero 2010: aSP-k"),
]:
    out[label] = [i for i, s in enumerate(tags) if tag in s.split("; ")]
assert out["DC1"] == out["aspF"]
for k in [
    "DA1_lPN",
    "VA1v_adPN",
    "VA1v_vPN",
    "pIP10",
    "AVLP718m",
    "DNp13",
    "AL-AST1",
    "AN01A089",
    "AN09B017g",
    "AN05B102d",
    "mAL_m1",
    "mAL_m5a",
    "mAL_m8",
    "LHPV4a1",
    "M_vPNml63",
]:
    out[k] = [int(i) for i in np.flatnonzero(names == k)]
    assert out[k], k
for key in ("DC1", "LC1", "aspK"):
    grp = Counter(names[i] for i in out[key])
    print(key, len(out[key]), grp)
    for t in grp:
        out[t] = [i for i in out[key] if names[i] == t]
        assert sorted(out[t]) == np.flatnonzero(names == t).tolist()
out["pC1_"] = [i for i, t in enumerate(names) if t and t.startswith("pC1_")]
out["P1local"] = json.loads((root / "endocrine/extra.json").read_text())["male"][
    "pheromone"
]["dst"]
assert len(out["P1local"]) == 11
data = root / "native_fly/graph"
ptr, post, w = [
    np.load(data / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
]
sgn = np.fromfile(root / "fly-brain/public/data/ntsign.bin", "<f4")
tags = {i for group in out.values() for i in group}
keep = np.zeros(len(names), bool)
keep[list(tags)] = True
edges = []
for i in sorted(tags):
    c = tbl.slice(i, 1).to_pylist()[0]
    cells[i] = [
        c["bodyId"],
        c["type"],
        c["somaSide"],
        c["fruDsx"],
        c["synonyms"],
        float(sgn[i]),
    ]
    sl = slice(ptr[i], ptr[i + 1])
    for ix in np.flatnonzero(keep[post[sl]]) + ptr[i]:
        edges.append([i, int(post[ix]), int(w[ix])])


def matches(x, y):
    return [(i, j, n) for i, j, n in edges if i in sets[x] and j in sets[y]]


sets = {k: set(v) for k, v in out.items()}
assert len(sets["LC1"] & sets["aspK"]) == 0
summaries = {}
for label in (
    "DC1",
    "LC1",
    "aspK",
    "DA1_lPN",
    "VA1v_vPN",
    "VA1v_adPN",
    "AL-AST1",
    "AN01A089",
    "AN09B017g",
    "AN05B102d",
    "LHPV4a1",
    "M_vPNml63",
):
    destinations = {}
    for dest in out:
        z = matches(label, dest)
        destinations[dest] = [
            len(z),
            sum(n for i, j, n in z),
            len({j for i, j, n in z}),
        ]
    summaries[label] = destinations
    print(
        label, [destinations[k][1] for k in ("DC1", "LC1", "pC1_", "P1local", "pIP10")]
    )
v = dict(indices=out, cells=cells, edges=edges, summary=summaries)
s = json.dumps(v, separators=(",", ":"), allow_nan=False) + "\n"
p = folder / "identities.json"
if "--check" in sys.argv:
    assert s == p.read_text()
else:
    p.write_text(s)
