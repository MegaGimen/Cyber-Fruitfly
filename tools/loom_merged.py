"""Pack LOS -> LC4 from measured terminal locations. Reuse identified T5
and LPLC2 cells instead of computing a duplicate direct linear projection.
"""
from optic_source import cache, root
from radial_data import report, save
from radial_voltage import Data
from velocity_pack import write
from velocity_bench import stimulus
from loom_cells import ac
from scipy.sparse import csr_matrix
from collections import Counter
import numpy as np, json, hashlib, base64


def pack(z):
    v = np.ascontiguousarray(z, dtype="<f4").tobytes()
    return dict(
        bytes=len(v),
        data=base64.b64encode(v).decode(),
        sha=hashlib.sha256(v).hexdigest(),
    )


def matrix(q):
    z = csr_matrix(q)
    return dict(
        indices=z.indices.tolist(), ptr=z.indptr.tolist(), contact=z.data.tolist()
    )


def build():
    g = Data()
    d = g.d
    e = np.load(cache / "lc4_ending.npz")
    p = np.flatnonzero(d["loomType"] == "LPLC2")
    sources = np.r_[d["T"], d["loom"][p]]
    pos = {int(i): j for j, i in enumerate(sources)}
    target = e["ids"]
    z = stimulus(g, 40, -45)[0]
    full = []
    expected = []
    summaries = {}
    sha = hashlib.sha256()
    links = np.zeros((len(target), len(sources)), np.int32)
    for s, a, b, start, end in [("L", 0, 71, 0, 879), ("R", 71, 126, 879, 1771)]:
        q = np.load(cache / f"columnar_{s}.npz")
        assert np.array_equal(q["cells"], target[a:b])
        ids = q["raw"]
        w = q["weights"]
        tags = q["types"]
        assert (
            hashlib.sha256(w.tobytes() + q["coef"].tobytes()).hexdigest()
            == json.loads((report / "terminal_streams.json").read_text())[s]["checksum"]
        )
        take = np.isin(ids, sources)
        assert np.array_equal(
            take, np.array([k.startswith("T5") or k == "LPLC2" for k in tags])
        )
        assert np.all(q["sign"][take] == 1)
        loc = [pos[int(k)] for k in ids[take]]
        links[a:b, loc] = w[:, take]
        weights = (w * q["sign"][None, :]) / q["total"][:, None]
        R = q["coef"]
        fp = weights @ R
        leave = weights[:, ~take] @ R[~take]
        assert np.max(np.abs(fp - leave - weights[:, take] @ R[take])) < 1e-10
        assert np.array_equal(q["total"], e["all"][a:b])
        assert np.array_equal(q["cells"], np.load(cache / f"LC4_{s}.npz")["gid"])
        expected.append(ac(z[:, start:end]) @ fp.T)
        full.append(
            dict(
                start=start,
                n=end - start,
                first=a,
                ids=q["cells"].tolist(),
                channel=pack(leave),
            )
        )
        counts = Counter()
        for name, contact in zip(tags[take], w[:, take].sum(0)):
            counts[name] += int(contact)
        summaries[s] = dict(
            counts=counts,
            total=int(w.sum()),
            before=int(w[:, ~take].sum()),
            terms=len(loc),
            digest=full[-1]["channel"]["sha"],
        )
    T = links[:, : len(d["T"])]
    L = links[:, len(d["T"]) :]
    assert int(T.sum()) == 6074 and int(L.sum()) == 1781
    # The 338 middle cells are kept explicitly, so projection-specific
    # silencing does not alter the others' denominators.
    expr = dict(
        profile=full,
        T=matrix(T),
        L=matrix(L),
        tids=d["T"][T.any(0)].tolist(),
        lids=sources[len(d["T"]) :][L.any(0)].tolist(),
        sub=e["part"].tolist(),
        total=e["all"].tolist(),
        direct=matrix(e["direct"]),
        relay=matrix(e["middle"]),
        back=matrix(e["back"]),
        mid=e["pre"].tolist(),
        sign=e["sgn"].tolist(),
        name=e["types"].tolist(),
        midTotal=e["n"].tolist(),
    )
    write("merged", expr)
    results = dict(
        info=summaries,
        photoreceptorUnit=round(float(np.hstack(expected).max()), 10),
        T=int(T.sum()),
        L=int(L.sum()),
        direct=int(e["direct"].sum()),
        recurrent=int(e["back"].sum()),
    )
    print(results)
    save("merged.json", results)


if __name__ == "__main__":
    build()
