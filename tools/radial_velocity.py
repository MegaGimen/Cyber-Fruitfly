"""Channel-resolved, presynaptic-sign weighted lamina terms for LC4.
Use only increasing-layer connections from the same measured MaleCNS.
No orbital position, threshold for flight, or motor signals are used.
"""
from optic_source import Cells, cache, read
from optic_flow import Pathways, strength
from optic_fields import field_axes
from radial_data import save
import numpy as np
from scipy.sparse import csr_matrix
import hashlib


def transfer(f, key="LC4"):
    g = f.groups[key]
    h, ang, via = field_axes(f.side)
    lookup = dict(zip(map(tuple, h), range(len(h))))
    loc = np.flatnonzero(f.valid)
    places = [lookup[f.columns[j]] for j in loc]
    C = csr_matrix((np.ones(len(places)), (loc, places)), shape=(len(f.start), len(h)))
    M = f.M.T.tocsr().astype(np.float32)
    M.data *= np.repeat(f.sign, np.diff(M.indptr)).astype(np.float32)
    n = len(g)
    a = np.zeros((n, len(f.start)), dtype=np.float64)
    steps = []
    for j in range(0, n, 24):
        ix = g[j : j + 24]
        x = np.zeros((f.n, len(ix)), np.float32)
        x[ix, np.arange(len(ix))] = 1
        for step in range(10):
            x = M @ x
            a[j : j + 24] += x[f.start].T
    col = f.types[f.start]
    terms = np.stack([a[:, col == s] @ C[col == s] for s in ("L1", "L2", "L3")])
    data = dict(terms=terms, gid=f.gids[g], bodies=f.bodies[g], angles=ang)
    x = np.sum(terms, axis=2)
    total = terms.sum(axis=0)
    report = dict(
        count=len(g),
        signedMedian=np.median(x, axis=1).round(8).tolist(),
        withDark12=int((x[0] + x[1] > 0).sum()),
        withDark123=int((x.sum(0) > 0).sum()),
        normalized12=np.abs(terms[:2]).sum(axis=(0, 2)).mean().round(9).item(),
        sha256=hashlib.sha256(terms.astype("<f4").tobytes()).hexdigest(),
    )
    np.savez(cache / (key + "_" + f.side + ".npz"), **data)
    return report


def build():
    c = Cells()
    den = strength(c)
    out = {}
    for side in "RL":
        f = Pathways(c, side, den)
        assert read("flow.json")["sides"][side]["graph"]["sha256"] == f.summary["sha256"]
        out[side] = transfer(f)
        print(side, out[side], flush=True)
        del f
    save("velocity.json", out)


if __name__ == "__main__":
    build()
