"""Visual paths in the adult male traced CSR. Bound memory via batched reductions."""
from pathlib import Path
import json, csv, hashlib, collections
import numpy as np
import pyarrow as pa
import pyarrow.ipc as ipc

here = Path(__file__).resolve().parent
root = here.parent
graph = root / "native_fly/graph"
ptr, to, w = [
    np.load(graph / (s + ".npy"), mmap_mode="r") for s in ("ptr", "post", "counts")
]
data = root / "fly-brain/public/data"
nt = np.memmap(data / "ntsign.bin", mode="r", dtype="<f4")
side = np.memmap(
    data / "neurons.bin",
    mode="r",
    dtype="u1",
    offset=8 + len(nt) * 32,
    shape=(len(nt),),
)
names = []
ids = []
central = []
with (graph / "nodes.csv").open() as f:
    for i, n in enumerate(csv.DictReader(f)):
        ids.append(int(n["bodyId"]))
        names.append(n["type"])
        central.append(n["superclass"] == "cb_intrinsic")


def pool(*k):
    return [i for i, t in enumerate(names) if t in k]


groups = {
    "motion": pool("T4b", "T5b"),
    "spot": pool("T2", "T3"),
    "integrator": pool("LPLC1"),
    "slow": pool("PLP219"),
    "approach": pool("LC16"),
    "backward": pool("MDN"),
    "pause": pool("GNG458"),
}
ref = json.load(open(root / "motor/projections.json"))
groups["backward"] = ref["groups"]["mdn"]
assert all(names[k] == "MDN" for k in groups["backward"])


def outgoing(idx):
    return set(int(k) for i in idx for k in to[ptr[i] : ptr[i + 1]])


def connecting(a, b):
    ends = set(groups[b])
    return sorted(
        i
        for i in outgoing(groups[a])
        if central[i] and not ends.isdisjoint(to[ptr[i] : ptr[i + 1]])
    )


groups["bridge"] = connecting("approach", "backward")
groups["haltIN"] = connecting("slow", "pause")
for name in ["bridge", "haltIN"]:
    print(name, collections.Counter(names[i] for i in groups[name]).most_common(9))
print({k: len(g) for k, g in groups.items()})


def edges(a, b):
    target = {x: i for i, x in enumerate(groups[b])}
    tr = []
    for pre, cell in enumerate(groups[a]):
        for j in range(ptr[cell], ptr[cell + 1]):
            if (dst := target.get(to[j])) is not None:
                tr.extend([dst, pre, int(w[j])])
    print(a, b, len(tr) // 3, sum(tr[2::3]))
    return tr


# Retain every direct contact. Input opportunities without contacts are
# not a sensory population. The proprioceptive side comes from bodymap.
def retain(src, dst):
    target = set(groups[dst])
    groups[src] = [
        i for i in groups[src] if not target.isdisjoint(to[ptr[i] : ptr[i + 1]])
    ]


retain("motion", "integrator")
retain("spot", "integrator")
paths = [
    "motion>integrator",
    "spot>integrator",
    "integrator>slow",
    "slow>pause",
    "slow>haltIN",
    "haltIN>pause",
    "approach>backward",
    "approach>bridge",
    "bridge>backward",
]
wiring = {p: edges(*p.split(">")) for p in paths}
source = ipc.open_file(
    pa.memory_map(
        str(root / "doomfly/connectome_data/malecns_v1/annotations.feather"), "r"
    )
)
xy = np.full((len(ids), 2), np.nan)
index = {v: i for i, v in enumerate(ids)}
for j in range(source.num_record_batches):
    b = source.get_batch(j)
    for k, x, y in zip(
        *(
            b.column(b.schema.get_field_index(name)).to_pylist()
            for name in ["bodyId", "assignedOlHex1", "assignedOlHex2"]
        )
    ):
        if k in index and x is not None and y is not None:
            xy[index[k]] = [x, y]
del index
raw = np.isfinite(xy).all(axis=1)
assert raw.sum() == 23720
selected = set(i for group in groups.values() for i in group)
optic = set(
    i for name in ["spot", "motion", "integrator", "approach"] for i in groups[name]
)


def infer(known, want):
    # Exact weighted mean in the assigned presynaptic column space. No
    # downstream function or behavior is used as a spatial label.
    sw = np.zeros(len(ids))
    sumxy = np.zeros_like(xy)
    mask = np.zeros(len(ids), dtype=bool)
    mask[want] = True
    for start in range(0, len(ids), 256):
        stop = min(start + 256, len(ids))
        sl = slice(ptr[start], ptr[stop])
        post = to[sl]
        take = np.flatnonzero(mask[post])
        if len(take) == 0:
            continue
        pre = (
            np.searchsorted(ptr[start : stop + 1], ptr[start] + take, side="right")
            + start
            - 1
        )
        keep = known[pre]
        pre = pre[keep]
        take = take[keep]
        post = post[take]
        article = w[sl][take]
        np.add.at(sw, post, article)
        np.add.at(sumxy, post, xy[pre] * article[:, None])
    return sumxy / np.maximum(1, sw[:, None]), sw


target = [
    i
    for i, n in enumerate(names)
    if not raw[i] and n.startswith(("Tm", "Mi", "T4", "T2", "T3", "T5", "L1", "L2"))
]
coords, mass = infer(raw, target)
xy[mass >= 25] = coords[mass >= 25]
known = np.isfinite(xy).all(1)
coords, vote = infer(known, list(optic))
xy[(~known) & (vote > 0)] = coords[(~known) & (vote > 0)]
loc = np.isfinite(xy).all(1)
if any(not loc[i] for i in optic):
    coords, coverage = infer(loc, list(optic))
    xy[(~loc) & (coverage > 0)] = coords[(~loc) & (coverage > 0)]


def site(i):
    if i not in optic or not np.isfinite(xy[i]).all():
        return None
    q, p = xy[i] - [18, 19]
    return [
        round(float((75 + 5 * (p - q)) * (1 if side[i] == 1 else -1)), 4),
        round(float((p + q) * 2.5), 4),
    ]


cells = {
    i: [ids[i], names[i], int(side[i]), float(nt[i]), site(i)] for i in sorted(selected)
}
for group in groups:
    print(
        group,
        "mapped",
        sum(site(i) != None for i in groups[group]),
        len(groups[group]),
        "nt",
        collections.Counter(round(nt[i]) for i in groups[group]),
    )
for group in ["bridge", "haltIN"]:
    print([(names[i], round(float(nt[i]), 2)) for i in groups[group]])
payload = dict(
    source="MaleCNS Traced v1",
    nodesSHA=hashlib.sha256((graph / "nodes.csv").read_bytes()).hexdigest(),
    groups=groups,
    cells=cells,
    edges=wiring,
)
path = here / "contacts.json"
import sys

compiled = json.dumps(payload, separators=(",", ":")) + "\n"
if "--check" in sys.argv:
    assert path.read_text() == compiled
else:
    path.write_text(compiled)
