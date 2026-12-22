"""Uncollapse the terminal projection to every located presynaptic cell.
Measure which streams are actually present in the lobula of this specimen.
"""
from optic_source import cache, Cells, read
from optic_flow import Pathways, strength
from optic_fields import field_axes
from radial_data import save, report
from collections import Counter
from scipy.sparse import csr_matrix
import numpy as np, hashlib, json


def build(c, f, den):
    s = f.side
    z = np.load(cache / "LC4_LO.npy")
    old = json.loads((report / "lc4_sites.json").read_text())["matrix"]["LO"]
    assert hashlib.sha256(z.tobytes()).hexdigest() == old["sha256"]
    g = f.groups["LC4"]
    ids = f.gids[g]
    pos = np.full(c.n, -1, np.int32)
    pos[ids] = np.arange(len(g))
    z = z[pos[z[:, 1]] >= 0]
    n0 = int(z[:, 2].sum())
    sel = (f.local[z[:, 0]] >= 0) & (pos[z[:, 0]] < 0)
    excluded = Counter()
    for i, _, n, comp in z[~sel]:
        excluded[c.types[i] or "untyped"] += int(n)
    z = z[sel]
    pre = np.unique(z[:, 0])
    p = f.local[pre]
    idx = np.searchsorted(pre, z[:, 0])
    # Rows are LC4 dendritic recipients. Preserve exact contact numbers.
    W = csr_matrix(
        (z[:, 2], (pos[z[:, 1]], idx)), shape=(len(g), len(pre)), dtype=np.int32
    ).toarray()
    assert int(W.sum()) + sum(excluded.values()) == n0
    signed = f.sign.copy()
    signed[g] = 0
    M = f.M.astype(np.float32)
    del f.M
    M.data *= signed[M.indices].astype(np.float32)
    M.eliminate_zeros()
    # For a grouped contribution use ordered layer edges. Stop before
    # the final synapse, whose compartment was measured independently.
    h, angles, _ = field_axes(s)
    lookup = {tuple(v): i for i, v in enumerate(h)}
    cols = np.full(len(f.start), -1, int)
    for i, j in enumerate(f.start):
        typ = f.types[j]
        if typ in ("L1", "L2") and f.valid[i]:
            cols[i] = lookup[f.columns[i]] + (typ == "L2") * len(h)
    A = np.zeros((len(pre), len(h) * 2), np.float32)
    print(
        "side",
        s,
        len(pre),
        W.sum(),
        n0,
        "excluded",
        excluded.most_common(8),
        flush=True,
    )
    for start in range(0, A.shape[1], 128):
        stop = min(start + 128, A.shape[1])
        ids0 = np.flatnonzero((cols >= start) & (cols < stop))
        x = np.zeros((f.n, stop - start), np.float32)
        x[f.start[ids0], cols[ids0] - start] = 1
        for length in range(10):
            A[:, start:stop] += x[p]
            if length < 9:
                x = M @ x
        if start % 512 == 0:
            print(start, flush=True)
    active = np.flatnonzero(np.abs(A).sum(1) > 0)
    types = np.array([c.types[i] or "untyped" for i in pre])
    groups = {}
    for n in np.unique(types):
        take = types == n
        a = A[take].reshape(-1, 2, len(h))
        cts = W[:, take].sum(0)
        groups[n] = dict(
            n=int(take.sum()),
            contacts=int(cts.sum()),
            located=int(cts[a.any(axis=(1, 2))].sum()),
            positive=int(cts[c.sign[pre[take]] > 0].sum()),
            effective=(a.sum(2).astype(float) * cts[:, None] * c.sign[pre[take], None])
            .sum(0)
            .round(6)
            .tolist(),
        )
    positive = c.sign[pre]
    Z, A0 = W.astype("<i4"), A.astype("<f4")
    sig = hashlib.sha256(Z.tobytes() + A0.tobytes()).hexdigest()
    np.savez(
        cache / f"columnar_{s}.npz",
        coef=A0,
        weights=Z,
        raw=pre,
        cells=ids,
        types=types,
        sign=positive,
        den=den[pre],
        total=den[ids],
        level=f.layer[p],
        earlier=f.layer[p] < f.layer[g[0]],
        loc=active,
    )
    print(s, "located", len(active), W[:, active].sum(), flush=True)
    return dict(
        raw=n0,
        matched=int(W.sum()),
        count=len(pre),
        located=len(active),
        contacts=int(W[:, active].sum()),
        omitted=excluded.most_common(18),
        streams=groups,
        checksum=sig,
    )


def main():
    c = Cells()
    den = strength(c)
    results = {}
    for s in "LR":
        f = Pathways(c, s, den)
        assert read("flow.json")["sides"][s]["graph"]["sha256"] == f.summary["sha256"]
        results[s] = build(c, f, den)
        del f
    save("terminal_streams.json", results)


if __name__ == "__main__":
    main()
