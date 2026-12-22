"""Coverage, bilateral morphology and passive attenuation, independent of the spiking assay."""
import json, sys, csv, hashlib
from pathlib import Path
from io import BytesIO
from collections import Counter
import pyarrow.feather as ft
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import spsolve
from malecns_sites import decode, skeleton, bundle, info

root = Path(__file__).resolve().parents[1]
home = root / "results/unified/antenna"
anatomy = json.loads((home / "anatomy.json").read_text())
ids = anatomy["ids"]
cells = anatomy["cells"]
ann = ft.read_table(
    root / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns=["bodyId", "status", "type"],
).to_pandas()
status = dict(zip(ann.bodyId, ann.status.astype(object).fillna("missing")))
traced = set(
    int(x["bodyId"]) for x in csv.DictReader(open(root / "native_fly/graph/nodes.csv"))
)
rootSides = {i: cells[str(i)]["side"] for i in ids["ORN_DA1"]}
hashes = {}


def data(x, tag):
    if tag == "swc":
        buf = skeleton(x)
        q = np.loadtxt(BytesIO(buf))
    else:
        buf = bundle(tag, x)
        q = decode(tag, x, buf)
    hashes[str(x) + "-" + tag] = hashlib.sha256(buf).hexdigest()
    return q


# Use labelled ORN synapses on il3LN6 as anatomical landmarks. Never infer
# root side from which antennal lobe the neuron projects to.
coords = {1: [], 2: []}
for x in ids["il3LN6"]:
    q = data(x, "post")
    for s in coords:
        coords[s].append(
            q["xyz"][(q["roi"] == s) & np.isin(q["pre"], ids["ORN_DA1"]), 0]
        )
centers = {}
for s, v in coords.items():
    pts = np.concatenate(v)
    centroid = np.median(pts, axis=0)
    radius = np.quantile(np.linalg.norm(pts - centroid, axis=1), 0.95)
    centers[s] = (centroid, radius)
swcs = {}
for x, side in rootSides.items():
    q = data(x, "swc")
    pts = q[:, 2:5]
    bounds = {
        k: round(float(np.linalg.norm(pts - u, axis=1).min() / r), 5)
        for k, (u, r) in zip("LR", centers.values())
    }
    swcs[str(x)] = dict(
        root=side,
        n=len(q),
        distance=bounds,
        zones="".join(k for k, b in bounds.items() if b <= 1),
    )
print("skeleton", Counter((r["root"], r["zones"]) for r in swcs.values()))
assert info["properties"][6]["enum_labels"][41:43] == ["LH(L)", "LH(R)"]


def transfer(swc, inputs, outputs):
    # Homogeneous passive membrane, reciprocal impedance. Stimulate all LH
    # terminals equally in the linear model to obtain mean transfer from
    # each afferent site in one sparse solve per condition.
    assert (swc[:, 6] <= 0).sum() == 1
    ids = swc[:, 0]
    assert np.array_equal(ids, np.arange(len(swc)) + 1)
    points = swc[:, 2:5]
    tree = cKDTree(points)
    err, nodes = tree.query(inputs["xyz"][:, 1])
    outs = outputs["xyz"][np.isin(outputs["roi"], [41, 42]), 0]
    assert len(outs) > 0
    _, outtree = tree.query(outs)
    drive = np.bincount(outtree, minlength=len(points)) / len(outs)
    a = np.flatnonzero(swc[:, 6] > 0)
    b = swc[a, 6].astype(int) - 1
    cm = 8e-7
    length = np.linalg.norm(points[a] - points[b], axis=1) * cm
    assert length.min() > 0
    Rm = 20800
    Ri = 266.1
    Cm = 0.8e-6
    source = np.array([rootSides.get(i, "") for i in inputs["pre"]])
    result = []
    for factor in [1, 0.125, 0.5]:
        radius = (swc[a, 5] + swc[b, 5]) * 0.5 * cm * factor
        assert radius.min() > 0
        axial = np.pi * radius**2 / (Ri * length)
        surface = np.pi * radius * length
        area = np.bincount(np.r_[a, b], np.tile(surface, 2), minlength=len(points))
        g = coo_matrix(
            (
                np.r_[axial, axial, -axial, -axial],
                (np.r_[a, b, a, b], np.r_[a, b, b, a]),
            ),
            shape=(len(points),) * 2,
        ).tocsc()
        assert np.allclose(g.sum(axis=0), 0, atol=1e-16)
        for frequency in [0, 10, 50]:
            matrix = g + diags(area * (1 / Rm + 2j * np.pi * frequency * Cm))
            z = spsolve(matrix, drive)
            assert np.max(np.abs(matrix @ z - drive)) < 1e-7
            if frequency == 0:
                assert z.real.min() > 0 and abs(np.sum(z.real * area / Rm) - 1) < 1e-6
            result.append(
                dict(
                    radius=factor,
                    hz=frequency,
                    impedance={
                        s: round(abs(complex(z[nodes[source == s]].sum())) / 1e6, 5)
                        for s in ["L", "R", "unknown"]
                    },
                )
            )
    return dict(
        medianProjectionUM=round(float(np.median(err) * 0.008), 6),
        p99ProjectionUM=round(float(np.quantile(err, 0.99) * 0.008), 6),
        transfer=result,
    )


groups = {}
for name in ["DA1_lPN", "M_lvPNm45", "M_lvPNm43"]:
    group = groups[name] = {}
    for x in ids[name]:
        a = data(x, "post")
        b = data(x, "pre")
        sk = data(x, "swc")
        z = a["pre"]
        side = cells[str(x)]["side"]
        raw = Counter(status.get(i, "missing") for i in z if i not in traced)
        original = Counter(z)
        for src, row in cells.items():
            assert row["targets"].get(str(x), 0) == original[int(src)]
        counts = Counter(rootSides[i] for i in z if i in rootSides)
        f = dict(
            side=side,
            inputs=len(z),
            untraced=sum(raw.values()),
            fragments=len(set(z) - traced),
            absent=dict(raw),
            roots=dict(counts),
            swcRoots=int((sk[:, 6] <= 0).sum()),
            lh=int(np.isin(b["roi"], [41, 42]).sum()),
        )
        if name == "DA1_lPN":
            f.update(transfer(sk, a, b))
        group[str(x)] = f
    for s in ["L", "R"]:
        selected = [t for t in group.values() if t["side"] == s]
        print(
            name,
            s,
            len(selected),
            sum(q["inputs"] for q in selected),
            sum(q["untraced"] for q in selected),
        )
        if name == "DA1_lPN":
            print(
                "raw",
                [
                    (k, sum(q["roots"].get(k, 0) for q in selected))
                    for k in ["L", "R", "unknown"]
                ],
            )
            print(
                [
                    round(
                        sum(q["transfer"][j]["impedance"][s] for q in selected)
                        / sum(
                            q["transfer"][j]["impedance"][("L" if s == "R" else "R")]
                            for q in selected
                        ),
                        4,
                    )
                    for j in range(9)
                ]
            )
result = dict(skeletons=swcs, groups=groups, sha256=hashes)
dest = home / "coverage.json"
if "--check" in sys.argv:
    assert json.loads(dest.read_text()) == result
else:
    dest.write_text(json.dumps(result, separators=(",", ":")) + "\n")
