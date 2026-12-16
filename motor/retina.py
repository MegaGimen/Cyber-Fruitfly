"""Estimate receptive fields from assigned MaleCNS ommatidial columns.
Only afferent synapses enter the spatial mapping. No steering, descending,
or behavioural outputs are used to infer the coordinates.
"""

from pathlib import Path
import sys, json, hashlib
import numpy as np

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent / "ecology"))
from map import group, ptr, q, counts, typ, side, nodes, incoming, sign
import pandas as pd
from scipy.sparse import csr_matrix

root = here.parent
A = csr_matrix((counts.astype("f"), q, ptr), shape=(len(nodes),) * 2)
ann = pd.read_feather(
    root / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns=["bodyId", "assignedOlHex1", "assignedOlHex2"],
)
xy = ann.set_index("bodyId").loc[[int(n["bodyId"]) for n in nodes]].to_numpy().copy()
src = np.flatnonzero(np.isfinite(xy).all(axis=1))
assert len(src) == 23720


def infer(a, b):
    w = A[a, :][:, b].T.astype(float)
    norm = w.sum(1).A1
    return (w @ xy[a]) / np.maximum(1, norm[:, None]), norm


names = pd.Series(typ)
mask = names.str.startswith(("Tm", "Mi", "T4", "T2", "T3", "T5", "L1", "L2"))
target = np.setdiff1d(np.flatnonzero(mask), src)
location, n = infer(src, target)
valid = n >= 25
xy[target[valid]] = location[valid]
ocular = np.flatnonzero(np.isfinite(xy).all(axis=1))
groups = json.loads((here / "projections.json").read_text())["groups"]


def angles(key):
    ids = np.array(groups[key])
    loc, weight = infer(ocular, ids)
    assert (weight > 0).all()
    # First-order angular estimate. Eye axes from [18,19], mirrored across
    # the midline. These are still approximations, not measured optical axes.
    q = loc[:, 0] - 18
    p = loc[:, 1] - 19
    az = (75 + 5 * (p - q)) * np.where(side[ids] == 1, 1, -1)
    el = (p + q) * 2.5
    return np.column_stack([az, el, weight]).round(4).tolist()


lp = group("LPi34")
flow = np.asarray(json.loads((here / "projections.json").read_text())["groups"]["flow"])
t = ["T4c", "T4d", "T5c", "T5d"]
all_t = group(*t)
outgoing = incoming(np.r_[lp, flow])
cells = all_t[outgoing[all_t] > 0]
missing = cells[~np.isfinite(xy[cells]).all(axis=1)]
if len(missing):
    loc, mass = infer(ocular, missing)
    print("second-hop centres", len(missing), mass.min())
    xy[missing[mass > 0]] = loc[mass > 0]
assert np.isfinite(xy[cells]).all()
assert np.all(sign[lp] < 0)


def pool(i):
    # 4 horizontal sectors x 4 vertical bands, independently per eye.
    q, p = xy[i] - [18, 19]
    x = int(np.clip((75 + 5 * (p - q)) // 40, 0, 3))
    y = int(np.clip((p + q + 32) // 16, 0, 3))
    return (((int(side[i]) - 1) * 4 + x) * 4 + y) * 4 + t.index(typ[i])


bins = np.array([pool(i) for i in cells])
assert bins.min() >= 0 and bins.max() < 128


# Summing weights *after* the neurotransmitter sign is applied gives exactly
# the same dot product for all cells with equal input within a column bin.
def projection(a, b, classes):
    y = np.zeros((len(b), classes.max() + 1))
    idx = np.full(len(nodes), -1, int)
    idx[b] = np.arange(len(b))
    contacts = edges = 0
    raw = hashlib.sha256()
    for i, c in zip(a, classes):
        sl = slice(ptr[i], ptr[i + 1])
        dst = idx[q[sl]]
        for k in np.flatnonzero(dst >= 0):
            val = int(counts[sl][k])
            y[dst[k], c] += val * float(sign[i])
            contacts += val
            edges += 1
            raw.update(f"{i} {int(q[sl][k])} {val}\n".encode())
    d, j = np.nonzero(y)
    print(len(a), len(b), edges, contacts, len(d))
    return dict(
        synapses=contacts,
        pairs=edges,
        rawSHA256=raw.hexdigest(),
        triples=[v for i, k in zip(d, j) for v in [int(i), int(k), round(y[i, k], 6)]],
    )


retina = dict(
    lc=angles("lc"),
    loom=angles("loom"),
    motion=cells.tolist(),
    bin=bins.tolist(),
    inhibitory=lp.tolist(),
    targets=flow.tolist(),
    motionToFlow=projection(cells, flow, bins),
    motionToIN=projection(cells, lp, bins),
    inToFlow=projection(lp, flow, np.arange(len(lp))),
)
(here / "retina.json").write_text(json.dumps(retina, separators=(",", ":")) + "\n")
