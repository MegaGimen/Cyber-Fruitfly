"""Compare SS31372 to MCNS before looking at the projected responses.
Exclude neither left/right mirror nor a neuron based on its synaptic inputs.
"""
from palate_swc import out, write
from npf_trogon import data, scales, md, prefix, proximity
from npf_skeleton import disk
from scipy.spatial import cKDTree
from collections import defaultdict
import numpy as np, rdata, csv, json, io, zipfile, sys, warnings, hashlib

expected = {
    "sync": ["GNG159", "GNG134", "DNg61"],
    "sink": ["DNg61", "GNG159", "GNG134"],
    "bract": ["DNge174", "DNge173"],
    "roundup": ["GNG108"],
    "foxglove": ["GNG458"],
    "bluebell": ["DNg60"],
    "rattle": ["GNG132"],
    "G2N-1": ["GNG232"],
}


def specimens():
    split = [
        v
        for v in csv.DictReader(data("supp1.csv").open(encoding="utf-8-sig"))
        if v["SS number"] == "SS31372"
    ]
    assert (
        len(split) == 1
        and "sink is interneuron and sync is descending neuron"
        in split[0]["Quality notes"]
    )
    tab = list(csv.DictReader(data("fig3-data1.csv").open(encoding="utf-8-sig")))
    with zipfile.ZipFile(data("fig3-code2.zip")) as arch:
        buf = arch.read("nl_newlabel.rds")
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", UserWarning)
        src = rdata.read_rds(io.BytesIO(buf))
    assert len(src) == len(tab) == 121 and all(q["Files"] in src for q in tab)
    refs = {}
    meta = {}
    for row in tab:
        name = row["Cell_type"]
        if name not in expected:
            continue
        key = row["Files"]
        pts = np.asarray(src[key]["points"], float)
        assert name not in refs and pts.shape[1] == 3 and np.isfinite(pts).all()
        refs[name] = pts
        meta[name] = dict(
            file=key, tag=row["Split_line"], category=row["Type"], count=len(pts)
        )
    assert set(refs) == set(expected)
    assert (
        meta["sync"]["category"] == "interneuron"
        and meta["sink"]["category"] == "descending interneuron"
    )
    assert meta["sync"]["tag"] == meta["sink"]["tag"] == "JRC_SS31372"
    return refs, meta


def test():
    raw, meta = specimens()
    panel = json.loads((out / "panel.json").read_text())
    rows = [v for v in panel if v["bins"] > 0]
    types = defaultdict(list)
    refs = []
    for key in expected:
        for flipped in [False, True]:
            for mirror in [False, True]:
                p = raw[key].copy()
                if mirror:
                    p[:, 0] = 1210 * 0.5189161 - p[:, 0]
                if flipped:
                    p[:, 2] = 174 - p[:, 2]
                refs.append((key, flipped, mirror, p, cKDTree(p)))
    n = len(rows)
    print(n, len(refs), flush=True)
    mat = np.empty((n, len(refs), 3, len(scales)))
    step = np.array([4 * 0.5189161, 4 * 0.5189161, 2])
    for i, r in enumerate(rows):
        types[r["name"]].append(i)
        with np.load(disk / (str(r["body"]) + ".npz")) as q:
            assert str(q["sha"]) == r["sha"] and len(q["w"]) == r["bins"]
            h = (0.5 + q["loc"].astype(float)) * step
            w = q["w"].astype(float)
        assert abs(w.sum() - 1) < 1e-6
        dst = cKDTree(h)
        for j, (key, f, m, p, ref) in enumerate(refs):
            u = proximity(ref.query(h, k=1, workers=1)[0], w)
            v = proximity(dst.query(p, k=1, workers=1)[0])
            a = 2 * u * v / np.maximum(u + v, 1e-200)
            mat[i, j] = [u, v, a]
        if i % 200 == 0:
            print(i, flush=True)
    assert np.isfinite(mat).all()
    digest = hashlib.sha256(mat.tobytes()).hexdigest()
    result = {}
    for j, (name, flag, mirror, p, ref) in enumerate(refs):
        if mirror:
            continue
        k = name + ("_z" if flag else "")
        top = {}
        for u, scale in enumerate(scales):
            values = np.maximum(mat[:, j, 2, u], mat[:, j + 1, 2, u])
            order = np.argsort(-values, kind="stable")
            med = {t: float(np.median(values[ix])) for t, ix in types.items()}
            ranked = sorted(types, key=lambda t: -med[t])
            names = set(ranked[:20]) | set(expected[name])
            chart = []
            for tag in sorted(names, key=ranked.index):
                a = []
                for i in types[tag]:
                    s = j + int(mat[i, j, 2, u] < mat[i, j + 1, 2, u])
                    a.append(
                        [
                            rows[i]["body"],
                            int(np.flatnonzero(order == i)[0]) + 1,
                            s != j,
                            *mat[i, s, :, u].round(7).tolist(),
                        ]
                    )
                chart.append([tag, ranked.index(tag) + 1, round(med[tag], 7), a])
            top[str(scale)] = dict(
                types=chart,
                first=[
                    [rows[v]["body"], rows[v]["name"], round(float(values[v]), 7)]
                    for v in order[:16]
                ],
            )
            if scale == 8:
                print(
                    k,
                    [
                        (row[0], row[1], row[2])
                        for row in chart
                        if row[1] <= 3 or row[0] in expected[name]
                    ],
                    flush=True,
                )
        result[k] = top
    write(
        "matches.json",
        dict(
            fields=["body", "cellRank", "mirrorX", "near", "covered", "harmonic"],
            prefix=prefix,
            sha256=md,
            source=meta,
            panel=len(panel),
            evaluated=n,
            types=len(types),
            matSHA=digest,
            orders=result,
        ),
    )


if __name__ == "__main__":
    test()
