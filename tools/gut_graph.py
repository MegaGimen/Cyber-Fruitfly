"""Water and sugar pharyngeal pathways in two separate graphs.
Rows are presynaptic, columns postsynaptic. Keep FlyWire IDs as strings."""
from pathlib import Path
from collections import Counter
import numpy as np, sys, json, csv, hashlib
from scipy.sparse import csr_matrix
import pyarrow.parquet as pq
import pyarrow.feather as ft

root = Path(__file__).resolve().parents[1]
folder = root / "results/unified/visceral"


def save(path, value):
    s = (
        json.dumps(value, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
        + "\n"
    )
    if "--check" in sys.argv:
        assert s == path.read_text(), path
    else:
        path.write_text(s)


def female():
    p = root / "Drosophila_brain_model/Connectivity_783.parquet"
    with p.open("rb") as f:
        h = hashlib.file_digest(f, "sha256").hexdigest()
    assert (
        h
        == json.loads((root / "results/unified/thirst/female.json").read_text())[
            "sha256"
        ]
    )
    inputs = pq.ParquetFile(p)
    n = 139300
    num = inputs.metadata.num_rows
    ids = np.zeros(n, np.int64)
    x = np.zeros(num, np.int32)
    y = np.zeros_like(x)
    w = np.zeros_like(x)
    run = 0
    for b in inputs.iter_batches(
        columns="Presynaptic_ID Postsynaptic_ID Presynaptic_Index Postsynaptic_Index Connectivity".split(),
        batch_size=150000,
        use_threads=False,
    ):
        pre, post, r, c, v = [z.to_numpy() for z in b.columns]
        for i, k in [(r, pre), (c, post)]:
            assert np.all((ids[i] == 0) | (ids[i] == k))
            ids[i] = k
            assert np.array_equal(ids[i], k)
        sl = slice(run, run + len(v))
        x[sl] = r
        y[sl] = c
        w[sl] = v
        run += len(v)
    assert run == num and w.min() > 0
    mat = csr_matrix((w, (x, y)), shape=(n, n))
    del x, y, w
    raw = root / "results/neural/female.tsv"
    lookup = {
        int(c["root_id"]): (c["cell_type"] or "?", c["top_nt"] or "?", c["super_class"])
        for c in csv.DictReader(raw.open(), delimiter="\t")
    }
    labels, nt, kind = zip(*(lookup.get(k, ("?", "?", "?")) for k in ids))
    return dict(
        ids=ids,
        names=np.array(labels, object),
        alias=np.array(labels, object),
        nt=np.array(nt, object),
        graph=mat,
        desc=kind,
        version=h,
    )


def male():
    p = root / "doomfly/connectome_data/malecns_v1"
    a = ft.read_table(
        p / "annotations.feather",
        columns="type status bodyId flywireType superclass".split(),
        use_threads=False,
    )
    a = a.filter(a["status"].to_numpy() == "Traced")
    ids = a["bodyId"].to_numpy()
    assert np.array_equal(
        ids,
        np.fromfile(
            root / "fly-brain/public/data/neurons.bin", "<i8", count=165122, offset=8
        ),
    )
    t = ft.read_table(
        p / "neurotransmitters.feather",
        columns=["body", "consensus_nt"],
        use_threads=False,
    )
    d = dict(zip(t["body"].to_numpy(), t["consensus_nt"].to_pylist()))
    ptr, q, w = [
        np.load(root / "native_fly/graph" / (k + ".npy"), mmap_mode="r")
        for k in ["ptr", "post", "counts"]
    ]
    mat = csr_matrix((w, q, ptr), shape=(len(ids),) * 2)
    return dict(
        ids=ids,
        names=np.array([v or "?" for v in a["type"].to_pylist()], object),
        alias=a["flywireType"].to_numpy(),
        nt=np.array([d.get(j) or "?" for j in ids], object),
        graph=mat,
        desc=a["superclass"].to_numpy(),
        version="MaleCNS v1.0 Traced",
    )


def run(malegraph):
    which = "male" if malegraph else "female"
    d = male() if malegraph else female()
    ids, labels, m, nt = d["ids"], d["names"], d["graph"], d["nt"]

    def find(*names):
        return np.flatnonzero(np.isin(labels, names))

    src = {t: find(t) for t in ["PhG3", "PhG4", "LB3a", "LgAG2"]}
    src["water"] = find("PhG3", "PhG4")
    src["sugar"] = find("PhG1a", "PhG1b")
    dst = dict(
        IN1=find("GNG482" if malegraph else "CB0704"),
        CEM=find("CEM"),
        MN10=find("MN10"),
        MN11=find("MN11D", "MN11V") if malegraph else find("CB0700", "CB0708"),
        MN12=find("MN12D") if malegraph else find("CB0914", "CB0915"),
    )
    assert len(src["water"]) == 6 and len(dst["IN1"]) == 4 and len(dst["CEM"]) == 6
    if not malegraph:
        index = {str(code): j for j, code in enumerate(ids) if code}
        baseline = json.loads((root / "endocrine/feeding.json").read_text())
        for key, prior in [
            ("IN1", "in1"),
            ("CEM", "cem"),
            ("MN10", "mn10"),
            ("MN11", "mn11"),
            ("MN12", "mn12"),
        ]:
            old = [index[q] for q in baseline["female"][prior]]
            assert set(dst[key]) == set(old)
            dst[key] = np.array(old)
        assert np.array_equal(
            m[dst["IN1"]][:, dst["CEM"]].toarray().T, baseline["contacts"]["in1>cem"]
        )
    else:
        assert all(d["alias"][i] == "CB0704" for i in dst["IN1"])
    inputN = m.sum(axis=0).A1.astype(float)
    print(
        which,
        m.nnz,
        int(inputN.sum()),
        "source",
        {k: len(v) for k, v in src.items()},
        "dest",
        {k: len(v) for k, v in dst.items()},
        flush=True,
    )
    inv = np.divide(1.0, inputN, where=inputN > 0, out=np.zeros_like(inputN))
    records = {}
    # Serial projections on the entire graph. Exclude empty target sets
    # from comparisons rather than silently assigning them a zero influence.
    for k, initial in src.items():
        u = np.zeros(len(ids))
        u[initial] = 1
        scores = []
        for depth in range(1, 5):
            u = (u @ m) * inv
            assert 0 <= u.min() and u.max() <= 1.000001
            mask = u > 0
            avg = float(u[mask].mean())
            q = {
                key: dict(
                    raw=u[j].round(12).tolist(), relative=(u[j] / avg).round(7).tolist()
                )
                for key, j in dst.items()
                if len(j)
            }
            scores.append(
                dict(depth=depth, targets=int(mask.sum()), average=avg, measured=q)
            )
        records[k] = scores
        print(
            k,
            [
                (
                    round(float(np.mean(r["measured"]["CEM"]["relative"])), 3),
                    round(float(np.mean(r["measured"]["IN1"]["relative"])), 3),
                )
                for r in scores
            ],
            flush=True,
        )
    groups = {**{k: src[k] for k in ["PhG3", "PhG4", "sugar"]}, **dst}
    # Compact data for the actual and sensitivity runs: all single
    # intermediates reachable from the six pharyngeal water cells.
    incoming = m[src["water"]].sum(axis=0).A1
    touch = dst["IN1"].tolist() + dst["CEM"].tolist()
    outgoing = m[:, touch].sum(axis=1).A1
    ix = np.flatnonzero((incoming > 0) & (outgoing > 0))
    by = Counter()
    for i in ix:
        by[nt[i]] += 1
    groups["bridge"] = ix
    cells = sorted(set(j for a in groups.values() for j in a))
    units = {
        int(j): [
            str(ids[j]),
            labels[j],
            d["alias"][j],
            nt[j],
            int(inputN[j]),
            d["desc"][j],
        ]
        for j in cells
    }

    def edges(x, y):
        a = m[x][:, y].tocoo()
        return [[int(x[i]), int(y[j]), int(v)] for i, j, v in zip(a.row, a.col, a.data)]

    local = edges(np.array(cells), np.array(cells))
    g = {k: y.tolist() for k, y in groups.items()}
    print(
        "bridges",
        len(ix),
        by,
        "edges",
        len(local),
        "collisions",
        set(ix) & set(touch + src["water"].tolist()),
        flush=True,
    )
    save(
        folder / (which + ".json"),
        dict(
            source=d["version"],
            nodes=len(ids),
            pairs=int(m.nnz),
            contacts=int(inputN.sum()),
            scores=records,
            groups=g,
            cells=units,
            edges=local,
        ),
    )
    # Direct PhG4 → IN1 creates a length-two walk with a sensory or
    # target endpoint as the pivot. Keep it in the whole-graph statistic.
    # It must not create a second copy of an existing cell in the pump.
    ix = np.setdiff1d(ix, np.r_[src["water"], touch])
    g["bridge"] = ix.tolist()
    output = dict(
        groups={
            k: v for k, v in g.items() if k in ("PhG3", "PhG4", "IN1", "CEM", "bridge")
        },
        source=src["water"].tolist(),
        cells={
            int(j): units[j][:2] + units[j][3:5]
            for j in np.unique(np.r_[src["water"], ix, touch])
        },
        input=edges(src["water"], ix),
        toIN1=edges(ix, dst["IN1"]),
        toCEM=edges(ix, dst["CEM"]),
        direct=edges(src["water"], np.array(touch)),
    )
    save(root / "visceral" / (which + ".json"), output)


if __name__ == "__main__":
    run("--male" in sys.argv)
