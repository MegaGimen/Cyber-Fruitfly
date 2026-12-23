"""Resolve side from the deposited anatomical sites. Examine all successive
connectome powers; these are linear path statistics, not synaptic currents."""
from collections import Counter
import sys, json, hashlib
import numpy as np
import pyarrow.feather as ft
from scipy.sparse import csr_matrix
from npf_network import froot
from npf_areas import root, info, decode, bundle

dest = root / "results/unified/moisture"
a = ft.read_table(
    froot / "annotations.feather",
    columns="status type bodyId rootSide somaSide".split(),
    use_threads=False,
)
a = a.filter(a["status"].to_numpy() == "Traced")
types = a["type"].to_numpy()
sides = a["somaSide"].to_numpy()
nerve = a["rootSide"].to_numpy()
ids = a["bodyId"].to_numpy()
n = len(ids)
assert np.array_equal(
    ids,
    np.fromfile(root / "fly-brain/public/data/neurons.bin", "<i8", offset=8, count=n),
)
t = ft.read_table(
    froot / "neurotransmitters.feather",
    columns=["body", "consensus_nt"],
    use_threads=False,
)
glu = np.isin(ids, t["body"].to_numpy()[t["consensus_nt"].to_numpy() == "glutamate"])
sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", "<f4").astype(float)
pre, post, w = [
    np.load(root / "native_fly/graph" / (k + ".npy"), mmap_mode="r")
    for k in ["ptr", "post", "counts"]
]
M = csr_matrix((w.astype(np.float32), post, pre), shape=(n, n))
total = np.zeros(n, np.int64)
for j in range(0, len(w), 300000):
    total += np.bincount(
        post[j : j + 300000], weights=w[j : j + 300000], minlength=n
    ).astype(int)
assert int(total.sum()) == 124025046
inv = 1 / np.maximum(1, total)
regions = info["properties"][6]["enum_labels"]
data = {}
probes = {}
for name in ["DNa02", "DNg13"]:
    target = []
    for s in "LR":
        i = np.flatnonzero((types == name) & (sides == s)).item()
        target.append(i)
        b = int(ids[i])
        sites = {}
        for tag in ["pre", "post"]:
            z = bundle(tag, b)
            q = decode(tag, b, z)
            v = Counter(regions[k] for k in q["roi"])
            legs = {h: sum(v[f"LegNp(T{t})({h})"] for t in [1, 2, 3]) for h in "LR"}
            sites[tag] = dict(sha=hashlib.sha256(z).hexdigest(), areas=v, legs=legs)
        print(name, s, b, sites["pre"]["legs"], flush=True)
        if name == "DNa02":
            assert sites["pre"]["legs"][s] == max(sites["pre"]["legs"].values())
        probes[b] = dict(type=name, side=s, sites=sites)
    data[name] = target
groups = ["HRN_VP4", "HRN_VP5", "ORN_DP1m", "TRN_VP2", "TRN_VP3a"]
sources = {
    name: {s: np.flatnonzero((types == name) & (nerve == s)).tolist() for s in "LR"}
    for name in groups
}
print({k: [len(q) for q in v.values()] for k, v in sources.items()}, flush=True)
targets = [k for pair in data.values() for k in pair]
rows = []
# Column j is influence on target j. Traverse in reverse to retain a
# separate value for every sensory neuron and every downstream hop.
for exp, weights in [
    ("native", sign),
    ("contacts", np.ones(n)),
    ("noGlu", np.where(glu, 0, sign)),
    ("posGlu", np.where(glu, 1, sign)),
]:
    z = np.zeros((n, len(targets)), np.float32)
    z[targets, np.arange(len(targets))] = 1
    for depth in range(1, 7):
        z = (M @ (z * inv[:, None]).astype(np.float32)) * weights[:, None]
        record = {}
        for tag, sig in sources.items():
            X = np.stack([z[sig[k]].sum(0) for k in "LR"])
            avg = X / np.array([len(q) for q in sig.values()])[:, None]
            record[tag] = {}
            for j, name in enumerate(data):
                contrast = np.array([1.0, -1.0])
                m = X[:, 2 * j : 2 * j + 2]
                v = float(contrast @ m @ contrast)
                a = float(contrast @ avg[:, 2 * j : 2 * j + 2] @ contrast)
                record[tag][name] = dict(response=m.tolist(), contrast=v, perCell=a)
        rows.append(dict(trial=exp, depth=depth, profile=record))
        print(
            exp,
            depth,
            [round(1e6 * record[k]["DNa02"]["contrast"], 3) for k in groups],
            flush=True,
        )
p = dest / "paths.json"
v = json.dumps(dict(probes=probes, sources=sources, sensitivity=rows), indent=2) + "\n"
if "--check" in sys.argv:
    assert p.read_text() == v
else:
    p.write_text(v)
