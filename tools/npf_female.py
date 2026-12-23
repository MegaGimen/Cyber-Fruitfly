"""Reverse check using the independent FAFB 783 specimen. Do not transport
synapses across animals. No presynaptic sign is inferred from the matches."""
from npf_areas import root, save
from collections import Counter, defaultdict
import csv, json, hashlib
from scipy.sparse import csr_matrix
import pyarrow.parquet as pq
import numpy as np


def graph():
    filename = root / "Drosophila_brain_model/Connectivity_783.parquet"
    with filename.open("rb") as f:
        sha = hashlib.file_digest(f, "sha256").hexdigest()
    inputs = pq.ParquetFile(filename)
    n = 139300
    identities = np.zeros(n, dtype=np.int64)
    # Matrix indices are independent of the local MaleCNS cell order.
    row = []
    col = []
    counts = []
    for batch in inputs.iter_batches(
        columns=[
            "Presynaptic_ID",
            "Postsynaptic_ID",
            "Presynaptic_Index",
            "Postsynaptic_Index",
            "Connectivity",
        ],
        batch_size=100000,
        use_threads=False,
    ):
        pre, post, x, y, c = [v.to_numpy() for v in batch.columns]
        for k, ids in [(x, pre), (y, post)]:
            assert k.min() >= 0 and k.max() < n
            identities[k] = ids
            assert np.array_equal(identities[k], ids)
        row.append(x.astype(np.int32))
        col.append(y.astype(np.int32))
        counts.append(c.astype(np.int32))
        assert (c > 0).all()
    indices = np.concatenate(row)
    row.clear()
    terminal = np.concatenate(col)
    col.clear()
    w = np.concatenate(counts)
    counts.clear()
    M = csr_matrix((w, (indices, terminal)), shape=(n, n))
    del indices, terminal, w
    codes = identities[identities > 0]
    assert len(codes) == len(np.unique(codes))
    return identities, M, sha


def extract():
    ids, m, sha = graph()
    tsv = root / "results/neural/female.tsv"
    assert (
        hashlib.sha256(tsv.read_bytes()).hexdigest()
        == "b214970b55d2fbe0853bba536fdcb9e28730f4eb7ab06f600491df795da683cd"
    )
    ann = {
        int(v["root_id"]): (v["cell_type"], v["side"], v["super_class"])
        for v in csv.DictReader(tsv.open(), delimiter="\t")
    }
    typed = []
    groups = defaultdict(list)
    for i, code in enumerate(ids):
        a, s, c = ann.get(code, ("", "", ""))
        typed.append((a, s, c))
        if c == "central" and a:
            groups[a].append(i)
    ovi = np.array(groups["oviIN"])
    assert len(ovi) == 2
    cable = {n: [int(ids[j]) for j in groups[n]] for n in ["CB0066", "CB0262", "oviIN"]}
    print(
        "cells", len(ann), len(typed), len(groups), m.nnz, "anchors", cable, flush=True
    )
    # Reverse only strong contacts. Retain the rest to assess totals after
    # pooling a bilateral pair of source cells before applying the cutoff.
    s = m.copy()
    s.data[s.data < 5] = 0
    s.eliminate_zeros()
    r = s.T.tocsr()
    out = m[:, ovi].sum(1).A1
    both = []
    single = []

    def stats(inputs, mode):
        if mode == "single":
            d = Counter(typed[i][2] for i in inputs)
        else:
            d = Counter()
            other = defaultdict(Counter)
            for k in inputs:
                label, side, cell = typed[k]
                if label and side in ["left", "right"]:
                    other[cell, label][side] += 1
                else:
                    d[cell] += 1
            for (cell, label), v in other.items():
                if (
                    mode == "pair"
                    and len(groups.get(label, [])) == 2
                    and set(v) == {"left", "right"}
                ):
                    d[cell] += 1
                elif mode == "matched":
                    d[cell] += max(v.values())
                elif mode == "unique":
                    d[cell] += 1
                else:
                    d[cell] += sum(v.values())
        return d

    def measure(inc, go):
        ans = {}
        for k in ("single", "pair", "matched", "unique"):
            I = stats(inc, k)
            O = stats(go, k)
            listed = [
                sum(I.values()),
                sum(O.values()),
                I["ascending"],
                I["sensory_ascending"],
                O["central"],
                O["descending"],
            ]
            # Absolute mismatches. Noncentral/non-descending outputs are
            # penalized by the totals as well as by their composition.
            err = (
                abs(listed[0] - 17)
                + abs(listed[1] - 58)
                + abs(listed[4] - 52)
                + abs(listed[5] - 6)
                + max(0, 9 - listed[2] - listed[3])
            )
            ans[k] = dict(counts=listed, error=err)
        return ans

    for n, group in groups.items():
        if len(group) != 2 or set(typed[k][1] for k in group) != {"left", "right"}:
            continue

        def pool(a):
            return set(
                int(i) for j in group for i in a.indices[a.indptr[j] : a.indptr[j + 1]]
            )

        inc = pool(r)
        go = pool(s)
        row = dict(
            type=n,
            body=[str(ids[j]) for j in group],
            ovi=int(out[group].sum()),
            per=[
                measure(
                    set(r.indices[r.indptr[j] : r.indptr[j + 1]]),
                    set(s.indices[s.indptr[j] : s.indptr[j + 1]]),
                )["single"]["counts"]
                for j in group
            ],
            merged=measure(inc, go),
        )
        both.append(row)
        for j in group:
            single.append(
                (
                    len(r.indices[r.indptr[j] : r.indptr[j + 1]]),
                    len(s.indices[s.indptr[j] : s.indptr[j + 1]]),
                )
            )
    assert any(t["type"] == "CB0066" for t in both)
    ranks = {}
    for method in ("single", "pair", "matched", "unique"):
        seq = sorted(both, key=lambda q: (q["merged"][method]["error"], q["type"]))
        z = [t for t in seq if t["ovi"] >= 5]
        ranks[method] = dict(
            top=[q["type"] for q in seq[:12]],
            withOvi=[q["type"] for q in z[:12]],
            score=seq[0]["merged"][method]["error"],
            scoreOvi=z[0]["merged"][method]["error"],
        )
        print(
            method,
            "all",
            [(k["type"], k["merged"][method]["counts"], k["ovi"]) for k in seq[:3]],
            "ovi",
            [(k["type"], k["merged"][method]["counts"]) for k in z[:3]],
            flush=True,
        )
    selected = set(["CB0066", "CB0262"]) | {
        k for w in ranks.values() for a in ["top", "withOvi"] for k in w[a]
    }
    use = np.zeros(len(ids), bool)
    for k in selected:
        use[groups[k]] = True
    # Gather both precomputed row and column of the weak connections.
    feature = np.flatnonzero(use)
    tiny = m[:, feature].T.tocsr()
    index = {int(j): i for i, j in enumerate(feature)}
    lab = []
    for row in both:
        if row["type"] not in selected:
            continue
        g = groups[row["type"]]

        def pairs(A, t):
            a = Counter()
            for i in t:
                for j, k in zip(
                    A.indices[A.indptr[i] : A.indptr[i + 1]],
                    A.data[A.indptr[i] : A.indptr[i + 1]],
                ):
                    a[int(j)] += int(k)
            return set(j for j, k in a.items() if k >= 5)

        inc = pairs(tiny, [index[j] for j in g])
        go = pairs(m, g)
        row["pooled"] = measure(inc, go)
        if row["type"] == "CB0066":
            print("CB0066", row, flush=True)
        lab.append(row)
    save(
        "female.json",
        dict(
            reference=cable,
            sha256=sha,
            n=len(both),
            withOvi=sum(k["ovi"] >= 5 for k in both),
            methods=[
                "in",
                "out",
                "ascending",
                "sensory_ascending",
                "central",
                "descending",
            ],
            ranks=ranks,
            groups=lab,
        ),
    )


if __name__ == "__main__":
    extract()
