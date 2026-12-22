"""Two-synapse feedback geography for L1-3. Direction is conditional on
presynaptic transmitter sign, not a measurement of postsynaptic receptors.
"""
from collections import Counter
import hashlib, numpy as np
from scipy.sparse import csr_matrix
from optic_source import Cells, write, cache
from optic_flow import maps, strength
from optic_fields import field_axes
from optic_axes import direction


def outward(c, bodies):
    edges = np.concatenate([np.arange(c.ptr[i], c.ptr[i + 1]) for i in bodies])
    cells = np.repeat(np.arange(len(bodies)), np.diff(c.ptr)[bodies])
    return edges, cells


def distribution(c, den, side, kind):
    keys = maps()
    hexes, angles, _ = field_axes(side)
    pts = dict(zip(map(tuple, hexes), range(len(hexes))))
    marked = np.array(
        [i for i, k in enumerate(c.names) if k == kind + "_" + side and i in keys]
    )
    ix = np.array([pts[keys[i]] for i in marked])
    n = len(marked)
    e, a = outward(c, marked)
    assert den[c.post[e]].min() > 0
    D = csr_matrix((c.counts[e] / den[c.post[e]], (c.post[e], a)), shape=(c.n, n))
    m = np.flatnonzero(D.getnnz(axis=1) > 0)
    edges, o = outward(c, m)
    ind = np.full(c.n, -1, dtype=np.int32)
    ind[marked] = np.arange(n)
    recipient = ind[c.post[edges]]
    keep = recipient >= 0
    R = csr_matrix(
        (c.counts[edges[keep]] / den[c.post[edges[keep]]], (recipient[keep], o[keep])),
        shape=(n, len(m)),
    )
    use = np.flatnonzero(R.getnnz(axis=0) > 0)
    z = D[m[use]]
    r = R[:, use]
    mi = m[use]
    sign = c.sign[marked[0]] * c.sign[mi]
    assert np.unique(c.sign[marked]).size == 1
    bias = np.asarray(z.sum(1)).ravel() * np.asarray(r.sum(0)).ravel() * sign / n
    scores = Counter()
    for j, k in enumerate(mi):
        scores[c.types[k] or "untyped"] += bias[j]
    neg = r[:, sign < 0] @ z[sign < 0]
    pos = r[:, sign > 0] @ z[sign > 0]
    B = csr_matrix((np.ones(n), (np.arange(n), ix)), shape=(n, len(hexes)))
    C = B.T.multiply((1 / np.maximum(1, np.asarray(B.sum(axis=0)).ravel()))[:, None])
    Mneg = (C @ neg @ B).toarray()
    Mpos = (C @ pos @ B).toarray()
    U = direction(angles)
    dist = np.rad2deg(np.arccos(np.clip(U @ U.T, -1, 1)))
    edges = [0, 1, 5, 10, 15, 20, 181]
    out = dict(
        marked=n,
        relays=len(mi),
        fractions={
            k: round(float(v), 10)
            for k, v in sorted(scores.items(), key=lambda kv: -abs(kv[1]))
        },
        degrees=edges,
        unknown=int((sign == 0).sum()),
    )
    for tag, G in [("negative", Mneg), ("positive", Mpos)]:
        mass = G.sum()
        out[tag] = dict(
            mass=round(float(mass / n), 10),
            empty=int(np.sum(G.sum(1) == 0)),
            bins=[
                round(float(G[(dist >= l) & (dist < r)].sum() / mass), 8)
                for l, r in zip(edges, edges[1:])
            ],
        )
    out["hash"] = hashlib.sha256(
        b"".join(np.round(v, 12).astype("<f8").tobytes() for v in (Mneg, Mpos))
    ).hexdigest()
    return Mneg, Mpos, out


def presynaptic(c, side):
    # Enumerate *every* connection from the traced tissue into R1-R6 and
    # through the receptor onto L2. This includes receptors without a column.
    rm = np.array([i for i, k in enumerate(c.names) if k == "R1-R6_" + side])
    cond = np.full(c.n, -1, dtype=np.int32)
    cond[rm] = np.arange(len(rm))
    toL2 = np.zeros(len(rm), dtype=int)
    syn = np.zeros_like(toL2)
    for i, j in enumerate(rm):
        pp, ww = c.out(j)
        for dest, n in zip(pp, ww):
            if c.names[dest] == "L2_" + side:
                toL2[i] += 1
                syn[i] += int(n)
    totals = {}
    for b in range(0, len(c.post), 300000):
        hit = np.flatnonzero(cond[c.post[b : b + 300000]] >= 0) + b
        a = np.searchsorted(c.ptr, hit, side="right") - 1
        for k, src in zip(hit, a):
            t = c.types[src] or "untyped"
            p = cond[c.post[k]]
            s = totals.setdefault(
                t,
                dict(
                    src=set(),
                    dest=set(),
                    signs=set(),
                    contacts=0,
                    pairs=0,
                    routes=0,
                    L2=set(),
                    via=0,
                ),
            )
            s["src"].add(int(c.ids[src]))
            s["dest"].add(int(c.ids[rm[p]]))
            s["signs"].add(int(c.sign[src]))
            s["contacts"] += int(c.counts[k])
            s["pairs"] += 1
            s["routes"] += int(toL2[p])
            if toL2[p]:
                s["via"] += int(c.counts[k])
                pp, _ = c.out(rm[p])
                s["L2"].update(int(c.ids[h]) for h in pp if c.names[h] == "L2_" + side)
    for s in totals.values():
        s["signs"] = sorted(s["signs"])
        for k in ["src", "dest", "L2"]:
            s[k] = len(s[k])
    return dict(
        receptors=len(rm),
        toL2=int(np.count_nonzero(toL2)),
        outputs=int(syn.sum()),
        sources=dict(sorted(totals.items(), key=lambda item: -item[1]["contacts"])),
    )


def build():
    c = Cells()
    den = strength(c)
    report = {}
    for side in "RL":
        entries = [distribution(c, den, side, k) for k in ("L1", "L2", "L3")]
        np.savez_compressed(
            cache / ("loop_" + side + ".npz"),
            neg=np.array([v[0] for v in entries]),
            pos=np.array([v[1] for v in entries]),
        )
        report[side] = {
            "return": {k: v[2] for k, v in zip(["L1", "L2", "L3"], entries)},
            "outer": presynaptic(c, side),
        }
        print(side, report[side]["outer"]["sources"].get("C3"), flush=True)
    write("returns.json", report)


if __name__ == "__main__":
    build()
