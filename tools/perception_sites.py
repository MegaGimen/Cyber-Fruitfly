"""Localize contacts on the observed sensory feedback paths. The relative
roles of dendritic and local axonal inputs are not assigned by the graph."""
from malecns_sites import bundle, decode, skeleton, info
from collections import defaultdict, Counter
from pathlib import Path
from io import BytesIO
import numpy as np, csv, hashlib, json, sys
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

root = Path(__file__).resolve().parents[1]
out = root / "results/unified/perception"
atlas = info["properties"][6]["enum_labels"]
assert atlas[1:3] == ["AL(L)", "AL(R)"]
um = info["dimensions"]["x"][0] * 1e6
data = root / "native_fly/graph"
ptr, post, count = [
    np.load(data / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
]
tags = [
    "WG1",
    "LgLG2",
    "AN05B102d",
    "LHAV4a4",
    "LHAV4c1",
    "LH007m",
    "LH008m",
    "DA1_vPN",
    "DA1_lPN",
    "ORN_DA1",
    "ORN_VA1v",
    "v2LN36",
    "AL-AST1",
    "VA1v_adPN",
    "ANXXX151",
]
lookup = {}
groups = defaultdict(list)
types = {}
for j, q in enumerate(csv.DictReader(open(data / "nodes.csv"))):
    if q["type"] in tags:
        body = int(q["bodyId"])
        lookup[body] = j
        groups[q["type"]].append(body)
        types[body] = q["type"]
for tag in tags:
    assert groups[tag]
sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", "<f4")
checks = {}


def raw(k, body):
    b = bundle(k, body)
    checks[str(body) + k] = hashlib.sha256(b).hexdigest()
    return decode(k, body, b)


def qtile(u):
    if not len(u):
        return None
    return np.percentile(u, [0, 25, 50, 75, 100]).round(5).tolist()


def tree(b):
    swc = skeleton(b)
    checks[str(b) + "swc"] = hashlib.sha256(swc).hexdigest()
    z = np.loadtxt(BytesIO(swc))
    assert np.array_equal(z[:, 0], np.arange(1, len(z) + 1))
    p = z[:, 2:5]
    j = np.flatnonzero(z[:, 6] > 0)
    k = z[j, 6].astype(int) - 1
    length = np.linalg.norm(p[j] - p[k], axis=1) * um
    layer = coo_matrix((length, (j, k)), shape=(len(p), len(p))).tocsr()
    return cKDTree(p), layer


pairs = []
compact = {}
inputs = defaultdict(Counter)
for tag in [
    "AN05B102d",
    "LHAV4a4",
    "LHAV4c1",
    "DA1_vPN",
    "DA1_lPN",
    "v2LN36",
    "AL-AST1",
    "VA1v_adPN",
]:
    for b in groups[tag]:
        cls = lookup[b]
        q = raw("post", b)
        x, y, roi = q["pre"], q["xyz"][:, 1], q["roi"]
        targets = {i for i in np.unique(x) if i in types}
        if tag in ["DA1_lPN", "VA1v_adPN", "DA1_vPN"]:
            pre = raw("pre", b)
            output = pre["roi"]
            refs = {
                "orn": y[
                    np.isin(x, groups["ORN_VA1v" if tag == "VA1v_adPN" else "ORN_DA1"])
                ],
                "local": pre["xyz"][np.isin(output, [1, 2]), 0],
                "LH": pre["xyz"][np.isin(output, [41, 42]), 0],
            }
            sw, graph = tree(b)
            tract = {}
            for desc, anchor in refs.items():
                if not len(anchor):
                    continue
                nodes = np.unique(sw.query(anchor)[1])
                dist = dijkstra(graph, directed=False, indices=nodes, min_only=True)
                tract[desc] = (dist, cKDTree(anchor))
            compact[b] = dict(
                type=tag,
                pre=Counter(atlas[r] for r in output),
                post=Counter(atlas[r] for r in roi),
                references={k: len(v) for k, v in refs.items()},
            )
        for i in sorted(targets):
            g = types[i]
            j = lookup[i]
            sl = slice(ptr[j], ptr[j + 1])
            use = x == i
            measured = int(count[sl][post[sl] == cls].sum())
            assert int(use.sum()) == measured
            hits = Counter(atlas[v] for v in roi[use])
            inputs[g + ">" + tag].update(hits)
            rec = dict(
                pre=int(i),
                post=b,
                a=g,
                b=tag,
                n=measured,
                sign=round(float(sign[j]), 6),
                where=hits,
            )
            if tag in ["DA1_lPN", "DA1_vPN", "VA1v_adPN"] and g not in [
                "ORN_DA1",
                "ORN_VA1v",
            ]:
                z = y[use]
                error, nodes = sw.query(z)
                rec["projection"] = qtile(um * error)
                rec["paths"] = {}
                for name, (dist, target) in tract.items():
                    v = dist[nodes]
                    eu = um * target.query(z)[0]
                    rec["paths"][name] = [
                        int(np.isfinite(v).sum()),
                        qtile(v[np.isfinite(v)]),
                        qtile(eu),
                    ]
            pairs.append(rec)
    print(tag, len(pairs), flush=True)

for k in [
    "WG1>AN05B102d",
    "AN05B102d>LHAV4a4",
    "AN05B102d>LHAV4c1",
    "LHAV4a4>DA1_lPN",
    "LHAV4c1>DA1_lPN",
    "DA1_lPN>v2LN36",
    "DA1_lPN>AL-AST1",
    "v2LN36>VA1v_adPN",
    "AL-AST1>VA1v_adPN",
    "DA1_vPN>VA1v_adPN",
]:
    print(k, inputs[k].total(), inputs[k].most_common(6))
for a, b in [(54258, 12122), (521581, 13198), (13209, 14510), (10629, 13379)]:
    v = next(r for r in pairs if r["pre"] == a and r["post"] == b)
    print(a, b, v["where"], v.get("paths"))
s = (
    json.dumps(
        dict(hashes=checks, region=inputs, projections=compact, contact=pairs),
        ensure_ascii=False,
        separators=(",", ":"),
        allow_nan=False,
    )
    + "\n"
)
p = out / "sites.json"
if "--check" in sys.argv:
    assert s == p.read_text()
else:
    p.write_text(s)
