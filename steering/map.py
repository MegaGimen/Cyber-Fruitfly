"""Measure visual inputs of the left and right steering neurons, with no motor data."""
from pathlib import Path
from collections import Counter
import sys, csv, mmap, json
import numpy as np
import pyarrow as pa
import pyarrow.feather as feather

root = Path(__file__).resolve().parents[1]
d = root / "native_fly/graph"
aux = root / "fly-brain/public/data"
ptr, to, syn = [
    np.load(d / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
]
n = len(ptr) - 1
marker = np.memmap(
    aux / "neurons.bin", mode="r", offset=8 + 30 * n, dtype="u1", shape=n
)
side = np.memmap(aux / "neurons.bin", mode="r", offset=8 + 32 * n, dtype="u1", shape=n)
nt = np.memmap(aux / "ntsign.bin", mode="r", dtype="<f4")
body = np.memmap(aux / "neurons.bin", mode="r", offset=8, dtype="<i8", shape=n)
visual = np.zeros(n, dtype=bool)
labels = []
with (d / "nodes.csv").open() as f:
    for i, x in enumerate(csv.DictReader(f)):
        assert int(body[i]) == int(x["bodyId"])
        labels.append(x["type"])
        visual[i] = x["superclass"] == "visual_projection"


def pool(tags):
    return [i for i, t in enumerate(labels) if t in tags]


def incoming(wanted):
    mask = np.zeros(n, dtype=bool)
    mask[wanted] = True
    for start in range(0, n, 600):
        stop = min(n, start + 600)
        p = ptr[start]
        q = ptr[stop]
        idx = np.flatnonzero(mask[to[p:q]]) + p
        if len(idx):
            prev = np.searchsorted(ptr[start : stop + 1], idx, side="right") + start - 1
            yield prev, to[idx], syn[idx].astype("f8")
        for a in (to, syn):
            a._mmap.madvise(mmap.MADV_DONTNEED)


def contacts(pair):
    c = Counter()
    for pre, post, w in incoming(pair):
        for i, s in zip(pre, w):
            if visual[i]:
                c[labels[i]] += int(s)
    return dict(sorted(c.items(), key=lambda row: (-row[1], row[0])))


# Keep all types supplying >=10 percent of the direct visual contacts
# onto any of the four bilateral pairs, measured over both hemispheres.
target = ("DNa01", "DNa02", "DNa03", "LAL010")
candidates = {k: contacts(pool([k])) for k in target}
large = sorted(
    {
        k
        for row in candidates.values()
        for k, v in row.items()
        if 10 * v >= sum(row.values())
    }
)
print("Projection populations", large, flush=True)
groups = dict(projection=pool(large), relay=pool(target[2:]), steer=pool(target[:2]))
# Spatial calibration uses only assigned incoming columns. It follows the
# same first pass as motion/extract.py and does not query downstream sides.
ann = root / "doomfly/connectome_data/malecns_v1/annotations.feather"
fields = ["bodyId", "assignedOlHex1", "assignedOlHex2"]
table = feather.read_table(ann, columns=fields, use_threads=False, memory_map=True)
xy = np.full((n, 2), np.nan)
order = np.argsort(body)
for batch in table.to_batches(max_chunksize=2048):
    keys, x, y = (batch.column(i).to_numpy(zero_copy_only=False) for i in range(3))
    loc = np.searchsorted(body[order], keys)
    ok = loc < n
    loc[~ok] = 0
    ok &= body[order[loc]] == keys
    eq = order[loc[ok]]
    xy[eq, 0] = x[ok]
    xy[eq, 1] = y[ok]
raw = np.isfinite(xy).all(1)
assert raw.sum() == 23720


def infer(old, wanted):
    totals = np.zeros(n)
    sumxy = np.zeros_like(xy)
    for pre, post, w in incoming(wanted):
        keep = old[pre]
        np.add.at(totals, post[keep], w[keep])
        np.add.at(sumxy, post[keep], xy[pre[keep]] * w[keep, None])
    return sumxy / np.maximum(1, totals[:, None]), totals


want = [
    i
    for i, k in enumerate(labels)
    if not raw[i] and k.startswith(("Tm", "Mi", "T4", "T2", "T3", "T5", "L1", "L2"))
]
coords, mass = infer(raw, want)
xy[mass >= 25] = coords[mass >= 25]
loc = np.isfinite(xy).all(1)
print("Columns", int(raw.sum()), int(loc.sum()), flush=True)
# Keep individual contributing cell indices, coordinates and counts.
# Separate T4a/T5a channels for the front-to-back LLPC1 response.
connections = {}
for pre, post, w in incoming(groups["projection"]):
    for i, j, v in zip(pre.tolist(), post.tolist(), w.tolist()):
        if loc[i] and (labels[j] != "LLPC1" or labels[i] in ("T4a", "T5a")):
            connections.setdefault(i, []).append((j, int(v)))
groups["columns"] = sorted(connections)
keys = {i for group in groups.values() for i in group}


def cell(i):
    a = [int(body[i]), labels[i], int(side[i]), float(nt[i]), int(marker[i])]
    if i in connections:
        u, v = xy[i] - [18, 19]
        a.extend(
            [
                round(float((75 + 5 * (v - u)) * (1 if side[i] == 1 else -1)), 4),
                round(float((v + u) * 2.5), 4),
                int(raw[i]),
            ]
        )
    return a


cells = {i: cell(i) for i in sorted(keys)}
assert all(
    1 <= cells[i][2] <= 2
    for i in groups["steer"] + groups["relay"] + groups["projection"]
)


def link(k):
    a, b = k.split(">")
    dst = {i: j for j, i in enumerate(groups[b])}
    z = []
    for j, i in enumerate(groups[a]):
        if a == "columns":
            for it, w in connections[i]:
                z.extend([dst[it], j, w])
        else:
            for t in range(ptr[i], ptr[i + 1]):
                if to[t] in dst:
                    z.extend([dst[to[t]], j, int(syn[t])])
    print(k, len(z) // 3, sum(z[2::3]), flush=True)
    return z


# Recurrent paths are retained separately for the feedback control.
edges = {
    k: link(k)
    for k in [
        "columns>projection",
        "projection>relay",
        "projection>steer",
        "relay>steer",
        "projection>projection",
        "relay>relay",
        "steer>relay",
        "steer>steer",
        "relay>projection",
        "steer>projection",
    ]
}
print({k: len(v) for k, v in groups.items()})
record = dict(candidates=candidates, groups=groups, cells=cells, edges=edges)
f = Path(__file__).with_name("inputs.json")
s = json.dumps(record, separators=(",", ":")) + "\n"
if "--check" in sys.argv:
    assert s == f.read_text()
else:
    f.write_text(s)
