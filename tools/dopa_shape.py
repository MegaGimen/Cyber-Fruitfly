"""Match an isolated TH-VUM shape before considering transmitter predictions."""

from dopa_panel import load, write
from pathlib import Path
from statistics import median
from collections import defaultdict
import os, sys, csv, zipfile, io, warnings, hashlib
import numpy as np

work = Path(os.getenv("CYBER_SS45730", "/tmp/cyber-ss45730"))
disk = work / "cable"
cloud = work / "SS46885-points.npy"
scales = [4, 8, 12]


def template():
    from npf_trogon import md, prefix, data, scales as old
    import rdata

    assert old == scales
    with data("fig3-data1.csv").open(encoding="utf-8-sig") as f:
        tab = list(csv.DictReader(f))
    with data("supp1.csv").open(encoding="utf-8-sig") as f:
        lines = [
            r["SS number"] for r in csv.DictReader(f) if r["Cell type"] == "TH-VUM"
        ]
    assert sorted(lines) == ["SS46885", "SS46889"]
    with zipfile.ZipFile(data("fig3-code2.zip")) as f:
        buf = f.read("nl_newlabel.rds")
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", UserWarning)
        q = rdata.read_rds(io.BytesIO(buf))
    assert len(q) == len(tab) == 121 and all(r["Files"] in q for r in tab)
    [(id, r)] = [(i, t) for i, t in enumerate(tab) if t["Cell_type"] == "TH-VUM"]
    assert r["Split_line"] == "JRC_SS46885" and r["Type"] == "interneuron"
    points = np.asarray(q[r["Files"]]["points"], dtype="<f8", order="C")
    assert points.shape[1] == 3 and np.isfinite(points).all()
    np.save(cloud, points, allow_pickle=False)
    write(
        "source",
        dict(
            prefix=prefix,
            source=md,
            id=id,
            file=r["Files"],
            line=r["Split_line"],
            other="SS46889",
            n=len(points),
            digest=hashlib.sha256(points.tobytes()).hexdigest(),
        ),
    )
    print(
        r["Files"],
        len(points),
        points.mean(0),
        points.min(0),
        points.max(0),
        flush=True,
    )


def measure():
    from scipy.spatial import cKDTree

    obj = load("source")
    pts = np.load(cloud, allow_pickle=False)
    assert hashlib.sha256(pts.tobytes()).hexdigest() == obj["digest"]
    rows = load("panel")["rows"]
    cables = load("cables")
    assert [t["body"] for t in rows] == [t[0] for t in cables]
    refs = []
    for flip in [False, True]:
        for mirror in [False, True]:
            a = pts.copy()
            if mirror:
                a[:, 0] = 1210 * 0.5189161 - a[:, 0]
            if flip:
                a[:, 2] = 174 - a[:, 2]
            refs.append((a, cKDTree(a)))
    kernel = -0.5 / np.square(scales)

    def proximity(d, w=None):
        m = np.exp(d[:, None] ** 2 * kernel)
        return m.mean(0) if w is None else (w[:, None] * m).sum(0)

    samples = []
    values = []
    excluded = []
    step = np.asarray([4 * 0.5189161, 4 * 0.5189161, 2])
    for r, (body, n, sha) in zip(rows, cables):
        if not n:
            excluded.append(body)
            continue
        with np.load(disk / f"{body}.npz") as data:
            assert str(data["sha"]) == sha and n == len(data["loc"])
            query = (0.5 + data["loc"].astype(float)) * step
            w = data["w"].astype(float)
        assert abs(w.sum() - 1) < 1e-6
        tree = cKDTree(query)
        block = []
        for ref, rt in refs:
            f = proximity(rt.query(query, workers=1)[0], w)
            b = proximity(tree.query(ref, workers=1)[0])
            block.append([f, b, 2 * f * b / np.maximum(f + b, 1e-200)])
        samples.append(r)
        values.append(block)
        if len(samples) % 400 == 0:
            print(len(samples), body, flush=True)
    scores = np.asarray(values)
    assert scores.shape == (len(samples), 4, 3, 3) and np.isfinite(scores).all()
    groups = defaultdict(list)
    for i, r in enumerate(samples):
        groups[r["name"]].append(i)

    def rank(flip, h):
        first = flip * 2
        score = scores[:, first : first + 2, 2, h].max(axis=1)
        ranked = np.argsort(-score, kind="stable").tolist()
        med = {
            name: float(median(score[j] for j in idx)) for name, idx in groups.items()
        }
        types = sorted(groups, key=lambda name: -med[name])
        orders = {k: i + 1 for i, k in enumerate(types)}
        cells = []
        firsts = {}
        for pos, j in enumerate(ranked):
            r = samples[j]
            ok = first + int(scores[j, first, 2, h] < scores[j, first + 1, 2, h])
            cell = dict(
                rank=pos + 1,
                body=r["body"],
                name=r["name"],
                nt=r["nt"],
                side=r["side"],
                mirror=ok > first,
                typeRank=orders[r["name"]],
                scores=scores[j, ok, :, h].round(7).tolist(),
            )
            if pos < 12:
                cells.append(cell)
            for role, match in [
                ("central", r["side"] == "M"),
                ("dopamine", r["nt"] == "dopamine"),
                ("octopamine", r["nt"] == "octopamine"),
            ]:
                if match and role not in firsts:
                    firsts[role] = cell
        return dict(
            first=cells,
            selected=firsts,
            types=[
                [name, round(med[name], 7), len(groups[name])] for name in types[:10]
            ],
        )

    report = dict(
        eligible=len(rows),
        evaluated=len(samples),
        missing=excluded,
        digest=hashlib.sha256(scores.round(9).astype("<f8").tobytes()).hexdigest(),
        types=len(groups),
        scale=scales,
    )
    for flip, key in enumerate(("native", "inverted")):
        report[key] = [rank(flip, j) for j in range(3)]
        for scale, r in zip(scales, report[key]):
            q = r["first"][0]
            print(
                key,
                scale,
                q["name"],
                q["body"],
                q["nt"],
                q["side"],
                q["scores"][-1],
                r["selected"]["dopamine"]["rank"],
                flush=True,
            )
    write("shape", report)


if __name__ == "__main__":
    if "--template" in sys.argv:
        template()
    else:
        measure()
