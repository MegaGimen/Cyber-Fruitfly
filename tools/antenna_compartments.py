"""Assign the actual input and release sites of bilateral il3LN6 neurons to local arbors."""
from collections import Counter
from pathlib import Path
from io import BytesIO
import sys, hashlib, csv, json
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from malecns_sites import bundle, decode, skeleton, info

repo = Path(__file__).resolve().parents[1]
out = repo / "results/unified/antenna"


def save(p, data):
    if "--check" in sys.argv:
        assert json.loads(p.read_text()) == data, p
    else:
        p.write_text(json.dumps(data, separators=(",", ":")) + "\n")


cells = list(csv.DictReader((repo / "native_fly/graph/nodes.csv").open()))
index = {int(row["bodyId"]): i for i, row in enumerate(cells)}
names = {int(row["bodyId"]): row["type"] for row in cells}
parents = sorted(k for k, v in names.items() if v == "il3LN6")
assert parents == [10473, 523591]
assert info["properties"][6]["enum_labels"][1:3] == ["AL(L)", "AL(R)"]
modes = ["spatial", "skeleton", "hemisphere"]
all_sites = {}
report = {}
anatomy = json.loads((out / "anatomy.json").read_text())
projection = {
    i: j
    for j, k in enumerate(["DA1_lPN_L", "DA1_lPN_R"], 1)
    for i in json.loads((repo / "unified/antenna_ids.json").read_text())["ids"][k]
}


def tree_class(x, ref, lab, xy):
    raw = skeleton(x)
    swc = np.loadtxt(BytesIO(raw))
    assert np.array_equal(swc[:, 0], np.arange(1, 1 + len(swc)))
    pts = swc[:, 2:5]
    src = np.flatnonzero(swc[:, 6] > 0)
    parent = swc[src, 6].astype(int) - 1
    length = np.linalg.norm(pts[src] - pts[parent], axis=1)
    network = coo_matrix((length, (src, parent)), shape=(len(pts), len(pts))).tocsr()
    tree = cKDTree(pts)
    # Each SWC node receiving one or more ORN samples takes the type of
    # the closest such synapse. Propagate labels by shortest neurite path.
    seed = np.unique(tree.query(ref)[1])
    labels = np.zeros(len(pts), dtype=int)
    labels[seed] = lab[cKDTree(ref).query(pts[seed])[1]]
    dist, _, origin = dijkstra(
        network, directed=False, indices=seed, min_only=True, return_predecessors=True
    )
    error, nearest = tree.query(xy)
    good = origin[nearest] >= 0
    z = np.zeros(len(xy), dtype=int)
    z[good] = labels[origin[nearest[good]]]
    return z, dict(
        sha256=hashlib.sha256(raw).hexdigest(),
        nodes=len(pts),
        unreachable=int((~good).sum()),
        medianProjectionUM=round(float(np.median(error) * 0.008), 6),
        p99ProjectionUM=round(float(np.quantile(error, 0.99) * 0.008), 6),
    )


for x in parents:
    p = {}
    stats = report[str(x)] = {}
    for tag in ["post", "pre"]:
        buf = bundle(tag, x)
        stats[tag + "Hash"] = hashlib.sha256(buf).hexdigest()
        p[tag] = decode(tag, x, buf)
        stats[tag + "Total"] = len(p[tag]["id"])
    a, b = p["post"], p["pre"]
    targets = np.array([names.get(k, "") for k in a["pre"]])
    sensory = np.char.startswith(targets, "ORN_")
    valid = (a["roi"] == 1) | (a["roi"] == 2)
    mask = sensory & valid
    ref = a["xyz"][mask, 1]
    label = np.where(targets[mask] == "ORN_DA1", a["roi"][mask], 0)
    n = len(a["id"])
    xy = np.concatenate((a["xyz"][:, 1], b["xyz"][:, 0]))
    roi = np.concatenate((a["roi"], b["roi"]))
    nearest = cKDTree(ref).query(xy)[1]
    predictions = {"spatial": label[nearest]}
    predictions["skeleton"], stats["morphology"] = tree_class(x, ref, label, xy)
    predictions["hemisphere"] = np.where(roi == 0, a["roi"][mask][nearest], roi)
    stats["rawBySide"] = {}
    for side in (0, 1, 2):
        stats["rawBySide"][str(side)] = dict(
            Counter(
                anatomy["cells"][str(i)]["side"]
                for i in a["pre"][(targets == "ORN_DA1") & (a["roi"] == side)]
            )
        )
    stats["methods"] = {}
    truth = np.array([projection.get(i, 0) for i in b["post"]])
    ctrl = np.array(
        [names.get(i, "").endswith("_lPN") and i not in projection for i in b["post"]]
    )
    all_sites[x] = {}
    for key in modes:
        zone = predictions[key].astype(int)
        # Non-AL regions never enter DA1. At the unlabeled ROI boundary
        # assign by nearest sample. A typed direct ORN contact identifies
        # its own glomerulus without a numerical classifier.
        zone[roi > 2] = 0
        if key != "hemisphere":
            zone[np.flatnonzero(mask)] = label
        zone[zone > 2] = 0
        side = zone[n:]
        stats["methods"][key] = dict(
            lpnHit=int(np.sum((truth > 0) & (truth == side))),
            lpnTotal=int(np.sum(truth > 0)),
            otherLpn=int(np.sum(ctrl)),
            otherLpnDA1=int(np.sum(ctrl & (side > 0))),
        )
        all_sites[x][key] = [zone[:n], zone[n:]]
    all_sites[x]["target"] = p
    print(x, stats["morphology"], stats["rawBySide"], stats["methods"])
n = len(index)
for label in modes:
    diverted = Counter()
    original = Counter()
    total = 0
    counts = [[0, 0] for _ in range(4)]

    def new(i, c):
        return index[i] if not c else n + parents.index(i) * 2 + int(c) - 1

    # Match reciprocal/self edges to their correct local compartment on
    # both sides by annotation ID. Process each physical contact only once.
    self_pre = {}
    for x in parents:
        p = all_sites[x]["target"]["pre"]
        for j in np.where(np.isin(p["post"], parents))[0]:
            k = int(p["id"][j])
            assert k not in self_pre
            self_pre[k] = new(x, all_sites[x][label][1][j])
    for x in parents:
        for i, tag in enumerate(["post", "pre"]):
            p = all_sites[x]["target"][tag]
            for j, (src, dest) in enumerate(zip(p["pre"], p["post"])):
                if (
                    src not in index
                    or dest not in index
                    or (tag == "pre" and dest in parents)
                ):
                    continue
                h, t = index[src], index[dest]
                a, b = h, t
                if tag == "post":
                    b = new(x, all_sites[x][label][i][j])
                    if src in parents:
                        a = self_pre.pop(int(p["id"][j]))
                else:
                    a = new(x, all_sites[x][label][i][j])
                total += 1
                original[h, t] += 1
                if (a, b) != (h, t):
                    diverted[a, b] += 1
                if a >= n:
                    counts[a - n][1] += 1
                if b >= n:
                    counts[b - n][0] += 1
    assert not self_pre
    if label == "spatial":
        ptr, post, count = [
            np.load(repo / ("native_fly/graph/" + v + ".npy"), mmap_mode="r")
            for v in ["ptr", "post", "counts"]
        ]
        found = Counter()
        for x in parents:
            i = index[x]
            for e in range(ptr[i], ptr[i + 1]):
                found[i, int(post[e])] = int(count[e])
            for start in range(0, len(post), 512000):
                for e in np.flatnonzero(post[start : start + 512000] == i) + start:
                    found[int(np.searchsorted(ptr, e, side="right") - 1), i] = int(
                        count[e]
                    )
        assert found == original, (
            len(found),
            len(original),
            sum((found - original).values()),
            sum((original - found).values()),
        )
    data = dict(
        original=n,
        parents=[index[x] for x in parents],
        ids=parents,
        counts=counts,
        contacts=total,
        moved=sum(diverted.values()),
        entries=[
            [int(a), int(b), int(num)] for (a, b), num in sorted(diverted.items())
        ],
    )
    print(label, total, counts, len(diverted), data["moved"])
    save(
        repo / "unified/da1_sites.json"
        if label == "spatial"
        else out / (label + ".json"),
        data,
    )
save(out / "sites.json", report)
