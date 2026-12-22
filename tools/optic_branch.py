"""Split LC10a at anatomical sites, excluding duplicate return through LC10a.
This is a physiology test. No solution is selected by behaviour or motor output.
"""
import numpy as np
from collections import Counter, defaultdict
from scipy.sparse import csr_matrix
from optic_source import cache, write, read, Cells
from optic_fields import field_axes
from optic_flow import strength, Pathways, STEMS
from optic_motion import optics
import hashlib, sys


def outputs(M, project, anchors, offset=10, step=24):
    # Accumulate real signed contacts in reverse path order. Restrict the
    # recurrent input cells to a boundary condition. No gradients are taken.
    n, N = project.shape
    result = np.zeros((n, len(anchors)), np.float64)
    norm = np.zeros(offset)
    for j in range(0, n, step):
        batch = slice(j, j + step)
        x = project[batch].T.toarray(order="C")
        for k in range(offset):
            coeff = x[anchors]
            result[batch] += coeff.T
            norm[k] += np.abs(coeff).sum(dtype=np.float64)
            if k + 1 < offset:
                x[anchors] = 0
                x = M @ x
    return result, norm


def lobe(c, side, den):
    f = Pathways(c, side, den, lateral=True)
    q = optics(side)
    ids = f.gids[f.groups["LC10a"]]
    pos = np.full(c.n, -1, dtype=int)
    pos[ids] = np.arange(len(ids))
    assert np.array_equal(ids, q["cells"])
    M = f.M.T.tocsr().astype(np.float32)
    del f.M
    M.data *= np.repeat(f.sign, np.diff(M.indptr)).astype(np.float32)
    # In the reverse propagation remove LC10a as an internal source, because
    # its own lateral and feedback contacts are studied at the second site.
    for target in f.groups["LC10a"]:
        M.data[M.indptr[target] : M.indptr[target + 1]] = 0
    M.eliminate_zeros()
    a, b, w = np.load(cache / "LC10a_LO.npy").astype(np.int64).T
    use = pos[b] >= 0
    a, b, w = a[use], b[use], w[use]
    d = np.bincount(pos[b], weights=w, minlength=len(ids))
    assert d.min() > 0
    usable = (f.local[a] >= 0) & (pos[a] < 0)
    ex = Counter()
    for idx in np.flatnonzero(~usable):
        ex[c.types[a[idx]] or "untyped"] += int(w[idx])
    info = dict(
        available=int(w.sum()),
        contributing=int(w[usable].sum()),
        skipped=dict(ex.most_common(24)),
    )
    a, b, w = a[usable], b[usable], w[usable]
    # Separated by the final terminal, not the product of signs on the path.
    signed = c.sign[a]
    nrow = len(ids)
    cols = {tuple(v): i for i, v in enumerate(q["hexes"])}
    arr = {}
    for name, mask in [("excitatory", signed > 0), ("inhibitory", signed < 0)]:
        drow = pos[b[mask]]
        terminal = csr_matrix(
            (
                (signed[mask] * w[mask] / d[drow]).astype(np.float32),
                (drow, f.local[a[mask]]),
            ),
            shape=(nrow, f.n),
        )
        coeff, energy = outputs(M, terminal, f.start)
        packed = []
        for t in STEMS[:3]:
            loc = np.flatnonzero((f.types[f.start] == t) & f.valid)
            merge = csr_matrix(
                (np.ones(len(loc)), (loc, [cols[f.columns[j]] for j in loc])),
                shape=(len(f.start), len(cols)),
            )
            packed.append(coeff @ merge)
        x = np.stack(packed)
        assert np.isfinite(x).all()
        arr[name] = x
        strength_by_type = Counter()
        for i in np.flatnonzero(mask):
            strength_by_type[c.types[a[i]]] += int(w[i])
        info[name] = dict(
            pairs=int(mask.sum()),
            contacts=int(w[mask].sum()),
            top=strength_by_type.most_common(20),
            depths=energy.round(10).tolist(),
            hash=hashlib.sha256(x.astype("<f4").tobytes()).hexdigest(),
        )
        print(side, name, info[name]["contacts"], energy.round(5), flush=True)
    info["unsigned"] = int(w[signed == 0].sum())
    np.savez(cache / f"contrast_{side}.npz", **arr)
    return info


def hub(c, den):
    lc = np.flatnonzero(np.array([t == "LC10a" for t in c.types]))
    a, b, w = np.load(cache / "LC10a_AOTU.npy").astype(np.int64).T
    raw = np.bincount(b, weights=w, minlength=c.n)
    assert raw[lc].min() > 0
    # Include only single-cell intermediates for the two-synapse return.
    # A partner can be the anatomical contralateral cell.
    aff = set(a)
    pairs = []
    for i in lc:
        ix, counts = c.out(i)
        for j, v in zip(ix, counts):
            if j in aff:
                pairs.append((i, int(j), int(v)))
    cells = np.union1d(lc, np.array([j for i, j, v in pairs], int))
    jmap = np.full(c.n, -1, dtype=int)
    jmap[cells] = np.arange(len(cells))
    is_lc = np.zeros(c.n, bool)
    is_lc[lc] = True
    target = defaultdict(Counter)
    edges = defaultdict(Counter)
    inv = np.full(c.n, -1, dtype=int)
    inv[lc] = np.arange(len(lc))
    for i, j, v in pairs:
        if not is_lc[j]:
            edges[j][i] += v
    for i, j, v in zip(a, b, w):
        target[i][j] += int(v)
    mats = {}
    stats = {}
    for t in sorted(set(c.types[i] or "untyped" for i in set(edges) | set(lc))):
        ids = [i for i in cells if (c.types[i] or "untyped") == t]
        m = np.zeros((len(lc), len(lc)))
        up = down = 0
        for i in ids:
            feed = target[i]
            if is_lc[i]:
                src = [(i, 1.0)]
            else:
                src = [(u, k / den[i]) for u, k in edges[i].items()]
                up += sum(edges[i].values())
            for j, k in feed.items():
                down += k
                for u, n in src:
                    m[inv[j], inv[u]] += n * c.sign[i] * k / raw[j]
        mats[t] = m
        stats[t] = dict(
            n=len(ids),
            up=up,
            down=down,
            mean=round(float(m.sum() / len(lc)), 8),
            hash=hashlib.sha256(m.astype("<f4").tobytes()).hexdigest(),
        )
    total = sum(mats.values())
    assert np.max(np.sum(abs(total), axis=1)) <= 1 + 1e-7
    flags = np.asarray([c.names[i].endswith("_R") for i in lc])
    np.savez_compressed(cache / "aotu_returns.npz", lc=lc, **mats)
    return dict(
        total=int(w.sum()),
        paired=sum(v["down"] for v in stats.values()),
        maxRowBound=round(float(np.max(np.sum(abs(total), axis=1))), 8),
        between=float(
            abs(total[flags][:, ~flags]).sum() + abs(total[~flags][:, flags]).sum()
        ),
        relays=stats,
    )


def build():
    c = Cells()
    den = strength(c)
    x = {"AOTU": hub(c, den)}
    for side in "RL":
        x[side] = lobe(c, side, den)
    write("branches.json", x)


if __name__ == "__main__":
    build()
