"""Potential Ir52 sensory inputs by anatomical leg/wing, never by donor."""
from pathlib import Path
from collections import Counter
import numpy as np, json, sys
import pyarrow.feather as ft

root = Path(__file__).resolve().parents[1]
folder = root / "results/unified/central"
ref = json.loads((folder / "identities.json").read_text())
data = root / "native_fly/graph"
t = ft.read_table(
    root / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns="bodyId type status rootSide entryNerve superclass receptorType subclass".split(),
    use_threads=False,
)
t = t.filter(t["status"].to_numpy() == "Traced")
a = {k: t[k].to_numpy() for k in t.column_names}
assert np.array_equal(
    a["bodyId"],
    np.fromfile(
        root / "fly-brain/public/data/neurons.bin", "<i8", count=165122, offset=8
    ),
)
types = a["type"]
regions = []
names = ["ProLN", "MesoLN", "MetaLN", "ADMN"]
groups = {}
allcells = []
for j, nerve in enumerate(names):
    for side in "LR":
        n = "WG1" if j == 3 else "LgLG2"
        pick = np.flatnonzero(
            (types == n) & (a["rootSide"] == side) & (a["entryNerve"] == nerve)
        )
        assert len(pick) > 0
        assert set(a["receptorType"][pick]) == {"putative_IR52b"}
        assert set(a["superclass"][pick]) == {"vnc_sensory"}
        label = ("wing" if j == 3 else "T" + str(j + 1)) + side
        allcells += pick.tolist()
        groups[label] = pick.tolist()
        regions.append(
            dict(
                organ=label,
                nerve=nerve,
                side=side,
                type=n,
                ids=a["bodyId"][pick].tolist(),
            )
        )
assert (
    len(allcells) == len(set(allcells)) == 226
    and np.sort(allcells).tolist()
    == np.flatnonzero(np.isin(types, ["WG1", "LgLG2"])).tolist()
)
for t0 in [
    "AN05B102d",
    "AN05B102a",
    "AN05B023a",
    "ANXXX151",
    "AN01A089",
    "AN09B017g",
    "LgLG2",
    "WG1",
    "AN05B023d",
    "pIP10",
    "LH007m",
    "LH008m",
    "GNG101",
    "SMP712m",
    "aIPg1",
    "AN05B096",
    "AN05B100",
    "AN09B018",
    "oviIN",
    "NPFL1-I",
    "SMP745",
    "pC1x_a",
]:
    groups[t0] = np.flatnonzero(types == t0).tolist()
    assert len(groups[t0]), t0
for t0 in ["LC1", "DC1", "aspK", "P1local", "pC1_", "DA1_lPN"]:
    groups[t0] = ref["indices"][t0]
for k in ["AIP", "Tk"]:
    groups[k] = json.loads((root / "unified/native_ids.json").read_text())["indices"][k]
ptr, post, w = [
    np.load(data / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
]
sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", "<f4")
cells = sorted(set(i for group in groups.values() for i in group))
ids = {i: [int(a["bodyId"][i]), types[i], float(sign[i])] for i in cells}
keep = np.zeros(len(sign), bool)
keep[cells] = True
edges = []
for i in cells:
    sl = slice(ptr[i], ptr[i + 1])
    for j in np.flatnonzero(keep[post[sl]]) + ptr[i]:
        edges.append([i, int(post[j]), int(w[j])])
rec = {}
for k in ["LgLG2", "WG1", "AN05B102d", "AN05B102a", "AN05B023a", "ANXXX151"]:
    to = set(groups[k])
    counts = Counter()
    for i, j, v in edges:
        if i in to:
            counts[j] += v
    dest = {t: sum(counts[j] for j in ls) for t, ls in groups.items()}
    rec[k] = {t: n for t, n in dest.items() if n > 0}
    print(k, rec[k])
assert rec["WG1"]["AN05B102d"] == 2327 and rec["LgLG2"]["AN05B102d"] == 2304
assert rec["AN05B102d"]["LC1"] == 1592


def save(path, v):
    s = json.dumps(v, separators=(",", ":")) + "\n"
    if "--check" in sys.argv:
        assert s == path.read_text()
    else:
        path.write_text(s)


save(folder / "ir52.json", dict(cells=ids, groups=groups, wiring=edges, inputs=rec))
save(
    root / "unified/ir52_ids.json",
    dict(regions=regions, indices=[groups[q["organ"]] for q in regions]),
)
