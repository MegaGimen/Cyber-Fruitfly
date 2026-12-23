"""Cross-check a second split line using isolated SEZ skeletons.
Coordinates stay in JRC2018U. No translation fitted to a preferred ID.
"""
import rdata, hashlib, io, csv, zipfile, warnings, json, sys
from npf_areas import save, writefile, folder
from npf_imaging import get, work
from npf_skeleton import disk
from scipy.spatial import cKDTree
import numpy as np

md = {
    "fig3-code2.zip": "b26ea5ba1512e35fcc6f5bfe1e15879d4c098174e8e5f8b50ec5c87f50cf6534",
    "fig3-data1.csv": "bf7be29b3dbc9c5cd3e461eab2328c8c445703d2c86a1940e0485e728b85cb56",
    "supp1.csv": "bc73f0daafaf826cd111f5d24889eba39d388096094ee300943e8c532eeeb56f",
}
prefix = "https://pmc-oa-opendata.s3.amazonaws.com/PMC8445619.1/elife-71679-"
scales = [4, 8, 12]


def data(k):
    p = work / ("SEZ-" + k)
    if not p.exists():
        buf = get(prefix + k)
        assert hashlib.sha256(buf).hexdigest() == md[k]
        p.write_bytes(buf)
    assert hashlib.sha256(p.read_bytes()).hexdigest() == md[k]
    return p


def source():
    label = list(csv.DictReader(data("supp1.csv").open(encoding="utf-8-sig")))
    lines = {
        r["SS number"]: r["Cell type"] for r in label if "trogon" in r["Cell type"]
    }
    assert lines["SS45730"] == lines["SS46912"] == "trogon"
    tab = list(csv.DictReader(data("fig3-data1.csv").open(encoding="utf-8-sig")))
    with zipfile.ZipFile(data("fig3-code2.zip")) as z:
        a = z.read("nl_newlabel.rds")
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", UserWarning)
        q = rdata.read_rds(io.BytesIO(a))
    assert len(q) == len(tab) == 121 and all(r["Files"] in q for r in tab)
    out = {}
    meta = {}
    for row in tab:
        k = row["Cell_type"]
        if k not in ("trogon", "gallinule", "pSG1"):
            continue
        assert k not in out
        x = np.asarray(q[row["Files"]]["points"], float)
        assert x.shape[1] == 3 and np.isfinite(x).all()
        out[k] = x
        meta[k] = dict(line=row["Split_line"], file=row["Files"], size=len(x))
    assert set(out) == {"trogon", "gallinule", "pSG1"}
    return out, meta, lines


def proximity(d, wt=None):
    u = np.exp((d[:, None] ** 2) * (-0.5 / np.asarray(scales) ** 2))
    if wt is None:
        return u.mean(0)
    return (u * wt[:, None]).sum(0)


def test():
    raw, meta, lines = source()
    data0 = json.loads((folder / "all_cable.json").read_text())
    groups = [v for v in data0 if v["bins"]]
    references = []
    dx = np.array([4 * 0.5189161, 4 * 0.5189161, 2])
    mid = 1210 * 0.5189161
    for tag, pts in raw.items():
        for flip in [False, True] if tag == "trogon" else [False]:
            for mirror in [False, True]:
                p = pts.copy()
                if mirror:
                    p[:, 0] = mid - p[:, 0]
                if flip:
                    p[:, 2] = 174 - p[:, 2]
                references.append((tag, flip, mirror, p, cKDTree(p)))
    order = [(t, f, m) for t, f, m, p, q in references]
    count = len(groups)
    A = np.empty((count, len(references), 3, 3))
    print("comparisons", count, order, flush=True)
    for i, item in enumerate(groups):
        with np.load(disk / (str(item["body"]) + ".npz")) as q:
            assert str(q["sha"]) == item["sha"]
            b = dx * (q["loc"].astype(float) + 0.5)
            w = q["w"].astype(float)
        tree = cKDTree(b)
        for j, (tag, flip, mirror, p, s) in enumerate(references):
            # Beyond six standard deviations the maximum contribution is
            # <1.53e-8. It is retained by exact nearest-neighbor lookup.
            candidate = s.query(b, k=1, workers=1)[0]
            target = tree.query(p, k=1, workers=1)[0]
            u = proximity(candidate, w)
            v = proximity(target)
            h = 2 * u * v / np.maximum(1e-200, u + v)
            A[i, j] = np.stack([u, v, h])
        if i % 200 == 0:
            print(i, flush=True)
    table = {}
    q = io.StringIO()
    output = csv.writer(q, lineterminator="\n")
    output.writerow(
        [
            "body",
            "type",
            "size",
            "ref",
            "flipZ",
            "mirrorX",
            "near4",
            "near8",
            "near12",
            "coverage4",
            "coverage8",
            "coverage12",
            "harm4",
            "harm8",
            "harm12",
        ]
    )
    for tag, flag in [
        ("trogon", False),
        ("trogon", True),
        ("pSG1", False),
        ("gallinule", False),
    ]:
        a = order.index((tag, flag, False))
        assert order[a + 1] == (tag, flag, True)
        mid_score = A[:, a : a + 2, 2, 1]
        best = a + mid_score.argmax(1)
        selected = A[np.arange(count), best]
        for i, r in enumerate(groups):
            output.writerow(
                [
                    r["body"],
                    r["type"],
                    r["bins"],
                    tag,
                    int(flag),
                    int(best[i] - a),
                    *selected[i].ravel().round(7).tolist(),
                ]
            )
        by = {}
        kinds = {}
        for i, r in enumerate(groups):
            kinds.setdefault(r["type"], []).append(i)
        for j in range(3):
            hit = np.maximum(A[:, a, 2, j], A[:, a + 1, 2, j])
            ranked = np.argsort(-hit)
            med = {k: round(float(np.median(hit[jj])), 7) for k, jj in kinds.items()}
            m = sorted(med, key=lambda k: -med[k])
            by[str(scales[j])] = dict(
                cells=[
                    dict(
                        body=groups[i]["body"],
                        type=groups[i]["type"],
                        value=round(float(hit[i]), 7),
                        mirrored=bool(A[i, a, 2, j] < A[i, a + 1, 2, j]),
                    )
                    for i in ranked[:32]
                ],
                types=[[k, med[k], len(kinds[k])] for k in m[:28]],
            )
            print(
                tag,
                flag,
                scales[j],
                [
                    (groups[i]["type"], groups[i]["body"], round(hit[i], 3))
                    for i in ranked[:4]
                ],
                flush=True,
            )
        table[tag + ("_reverse" if flag else "")] = by
    writefile("isolated.csv", q.getvalue())
    save(
        "isolated.json",
        dict(total=count, checksums=md, labels=lines, reference=meta, tests=table),
    )


if __name__ == "__main__":
    test()
