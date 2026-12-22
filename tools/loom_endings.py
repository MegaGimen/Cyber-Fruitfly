"""Central terminal feedback to LC4 from the very same MaleCNS cells that
receive their output. Keep feed-forward and feedback currents separable.
"""
from optic_source import Cells, cache, root
from optic_flow import strength
from radial_data import save, report
import numpy as np, json, hashlib
from collections import Counter
from scipy.sparse import csr_matrix


def build():
    c = Cells()
    den = strength(c)
    raw = np.load(cache / "LC4_PVLP.npy")
    assert (
        hashlib.sha256(raw.tobytes()).hexdigest()
        == json.loads((report / "lc4_sites.json").read_text())["matrix"]["PVLP"][
            "sha256"
        ]
    )
    ids = np.concatenate([np.load(cache / f"columnar_{s}.npz")["cells"] for s in "LR"])
    assert len(ids) == 126
    pre = np.unique(raw[:, 0])
    pos = np.full(c.n, -1, np.int32)
    pos[ids] = np.arange(len(ids))
    sender = np.full(c.n, -1, np.int32)
    sender[pre] = np.arange(len(pre))
    W = csr_matrix(
        (raw[:, 2], (pos[raw[:, 1]], sender[raw[:, 0]])),
        shape=(len(ids), len(pre)),
        dtype=np.int32,
    ).toarray()
    assert W.sum() == 33443
    # Trace any return, including a cross-hemisphere one. The same-cell-type
    # projection takes one step; an interposed neuron takes two.
    forward = np.zeros((len(pre), len(ids)), np.int32)
    for k, i in enumerate(ids):
        dest, weight = c.out(i)
        take = sender[dest] >= 0
        forward[sender[dest[take]], k] = weight[take]
    m = json.loads((root / "motor/projections.json").read_text())
    remain = (
        (pos[pre] < 0) & (forward.sum(1) > 0) & (~np.isin(pre, m["groups"]["loom"]))
    )
    exact = pos[pre] >= 0
    matrix = np.zeros((len(ids), len(ids)), np.int32)
    matrix[:, pos[pre[exact]]] = W[:, exact]
    entries = []
    q = []
    for i, j in enumerate(pre):
        q.append(c.types[j] or "untyped")
        if remain[i]:
            entries.append(
                dict(
                    index=int(j),
                    body=int(c.ids[j]),
                    type=q[-1],
                    sign=float(c.sign[j]),
                    side=(c.names[j] or "?")[-1],
                    degree=int(den[j]),
                    inbound=int(forward[i].sum()),
                    outbound=int(W[:, i].sum()),
                )
            )
    counts = {}
    for name in sorted(set(q)):
        ix = (np.array(q) == name) & remain
        if not ix.any():
            continue
        signed = W[:, ix] @ (forward[ix] * (c.sign[pre[ix]] / den[pre[ix]])[:, None])
        totals = []
        for a in [slice(0, 71), slice(71, None)]:
            totals.append(
                [
                    round(float(signed[a, b].sum()), 6)
                    for b in [slice(0, 71), slice(71, None)]
                ]
            )
        counts[name] = dict(
            rows=int(ix.sum()),
            input=int(forward[ix].sum()),
            out=int(W[:, ix].sum()),
            effective=totals,
        )
    print(
        "LC4 terminal", matrix.sum(), int(remain.sum()), W[:, remain].sum(), flush=True
    )
    for n in ("PVLP024", "PVLP046", "PVLP122", "SAD064", "CB2664"):
        print(n, counts.get(n))
    arr = dict(
        ids=ids,
        pre=pre[remain],
        direct=matrix,
        types=np.asarray(q)[remain],
        sgn=c.sign[pre[remain]],
        middle=forward[remain],
        back=W[:, remain],
        n=den[pre[remain]],
        all=den[ids],
        part=W.sum(1),
    )
    assert arr["part"].min() > 0
    np.savez(cache / "lc4_ending.npz", **arr)
    save(
        "endings.json",
        dict(
            direct=int(matrix.sum()),
            eligible=int(W[:, remain].sum()),
            excluded=int(W[:, ~(exact | remain)].sum()),
            entries=entries,
            groups=counts,
            bodyIds=c.ids[ids].tolist(),
            ordered=ids.tolist(),
        ),
    )


if __name__ == "__main__":
    build()
