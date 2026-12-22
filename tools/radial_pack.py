"""Compact spatially tagged T, LPi and LPLC2 inputs for the CPU worker.
Rows can only be merged within the same temporal input channel and column.
Pack unsigned counts, not selected cell responses or movement traces.
"""
from radial_voltage import Data
from optic_axes import direction
from radial_data import save, cache, root, report
from scipy.sparse import csr_matrix
import numpy as np
import hashlib, json, sys, base64


def build():
    g = Data()
    d = g.d
    sites = np.load(cache / "radial_sites.npz")
    meta = json.loads((report / "layers.json").read_text())
    index = np.flatnonzero(d["loomType"] == "LPLC2")
    assert np.array_equal(d["loomBody"][index], sites["ids"])
    only = np.concatenate([d["T"], d["LPi"], d["loom"][index]])
    assert len(np.unique(only)) == len(only)
    raw = bytearray()
    layout = {}

    def arr(name, x, kind):
        while len(raw) % 8:
            raw.append(0)
        a = np.asarray(x)
        f = a.astype("<" + kind)
        assert np.all(f == a)
        layout[name] = [kind, len(raw), a.size]
        raw.extend(f.tobytes())

    arr("rays", d["eye"], "f8")
    arr("left", d["side"] == "L", "u1")
    arr("on", np.char.startswith(d["TType"], "T4"), "u1")
    arr("LPi43", d["LPiType"] == "LPi43", "u1")
    arr("lplc", index, "u2")
    arr("sourceIds", only, "u4")
    arr("bodyIds", np.r_[d["TBody"], d["LPiBody"], d["loomBody"][index]], "u4")
    arr("centres", direction(d["centres"][index]), "f8")
    arr("leftTarget", d["loomSide"][index] == "L", "u1")
    tables = {}

    def matrix(key, m, den=None):
        m = m.tocsr()
        m.sum_duplicates()
        m.sort_indices()
        if den is None:
            den = m.sum(1).A1
        assert len(den) == m.shape[0]
        arr(key + "Rows", m.indptr, "u4")
        arr(key + "Indices", m.indices, "u2")
        arr(key + "Contacts", m.data, "u1" if m.data.max() <= 255 else "u2")
        arr(key + "Total", den, "u4")
        tables[key] = dict(
            n=m.shape[0],
            sources=m.shape[1],
            terms=m.nnz,
            contacts=int(m.sum()),
            noInputs=int((m.getnnz(axis=1) == 0).sum()),
        )

    A = g.layer("afferent").tocoo()
    for k, types in [
        ("trailing", [2, 7]),
        ("central", [0, 3, 4, 5, 6]),
        ("leading", [1, 8]),
    ]:
        mask = np.isin(A.col // g.n, types)
        t = csr_matrix(
            (A.data[mask], (A.row[mask], A.col[mask] % g.n)), shape=(len(d["T"]), g.n)
        )
        matrix(k, t)
    assert sum(v["contacts"] for v in tables.values()) == A.sum()
    for k in ["T_LPi", "LPi_T", "LPi_LPi"]:
        matrix(k, g.layer(k))
    for k in ("T", "LPi"):
        assert hashlib.sha256(sites[k].tobytes()).hexdigest() == meta[k]["fingerprint"]
        post, branch, pre, w = sites[k].astype(np.int32).T
        den = np.bincount(post, w, minlength=len(index))
        valid = branch > 0
        cell = (post[valid] * 4) + (branch[valid] - 1)
        m = csr_matrix(
            (w[valid], (cell, pre[valid])), shape=(len(index) * 4, len(d[k]))
        )
        matrix(k + "Fields", m, np.repeat(den, 4))
        assert int(m.sum()) + meta[k]["byLayer"][0] == meta[k]["sites"]
    # These central relays are for reads and offline diagnostics only.
    matrix("toGF", g.layer("loom_gf")[:, index])
    sha = hashlib.sha256(raw).hexdigest()
    catalogue = dict(sha256=sha, bytes=len(raw), layout=layout, tables=tables)
    save("pack.json", catalogue)
    dest = root / "radial/columns.json"
    text = (
        json.dumps(
            {**catalogue, "data": base64.b64encode(raw).decode()}, separators=(",", ":")
        )
        + "\n"
    )
    if "--check" in sys.argv:
        assert dest.read_text() == text
    else:
        dest.write_text(text)
    print("binary", len(raw), "sha", sha, "text", len(text), flush=True)


if __name__ == "__main__":
    build()
