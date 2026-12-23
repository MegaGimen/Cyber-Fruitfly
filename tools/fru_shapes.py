"""Match the wild-type male reconstructions by geometry only. Keep all
lineages as distractors and explicitly report missing or duplicated samples."""
from fru_landmarks import ensure, meta, warp, voxel
from fru_recordings import read, work, dest, ref
from npf_skeleton import disk
from npf_trogon import proximity, scales
from scipy.spatial import cKDTree
from collections import Counter
import numpy as np, rdata, json, csv, io, sys, warnings


def recordings():
    p = ensure(
        work / "jkn.rda",
        f"https://raw.githubusercontent.com/jefferis/frulhns/{ref}/data/jkn.rda",
        meta["raw"]["jkn.rda"],
    )
    ctor = dict(
        rdata.conversion.DEFAULT_CLASS_MAP, neuronlist=lambda obj, att: (obj, att)
    )
    with warnings.catch_warnings():
        warnings.filterwarnings(
            "ignore", message="Missing constructor for R class .*", category=UserWarning
        )
        sk, attrs = rdata.conversion.convert(
            rdata.parser.parse_file(p), constructor_dict=ctor
        )["jkn"]
    table = attrs["df"]
    u = read("fixedUseful.rda")
    q = u.loc[
        u.shortGenotype.isin(["fru", "JK56", "JK1029"])
        & (u.sex == "male")
        & u.cluster.isin(["aSP-f", "aSP-g", "aSP-h"])
    ]
    assert len(sk) == 196 and len(q) == 68
    missing = []
    found = {}
    physiology = {}
    for k, t in q.iterrows():
        label = t["stack"]
        idx = table[table["Igor.file"] == k]
        if label not in sk:
            assert len(idx) == 0
            missing.append([k, label, t["cluster"]])
            continue
        assert list(idx.index) == [label]
        assert idx.iloc[0]["cluster"] == t["cluster"]
        d = sk[label]["d"]
        xyz = d[["X", "Y", "Z"]].to_numpy(dtype=float)
        name = d["PointNo"].to_numpy(dtype=int)
        parent = d["Parent"].to_numpy(dtype=int)
        assert np.array_equal(name, np.arange(1, len(d) + 1))
        good = parent > 0
        assert good.sum() == len(d) - 1
        found[k] = (label, t["cluster"], xyz, good, parent[good] - 1)

        def number(key):
            v = str(idx.iloc[0][key])
            try:
                f = float(v)
            except ValueError:
                return None
            return f if np.isfinite(f) else None

        physiology[k] = dict(
            inputGohm=number("Ri..GOhm."),
            voltageMV=number("Vm..mV."),
            holdPA=number("Ihold..pA."),
            seriesMohm=number("Rs..MOhm."),
        )
    return missing, found, physiology


def score():
    audit = json.loads((dest / "registration.json").read_text())
    assert audit["passGeometry"] and set(audit["held"]) == {"LH_R", "LH_L"}
    panel = json.loads((dest / "panel.json").read_text())
    missing, refdata, phys = recordings()
    print(
        len(missing), len(refdata), Counter(q[1] for q in refdata.values()), flush=True
    )
    unit = voxel * [4, 4, 2]
    bodies = []
    for r in panel:
        with np.load(disk / f"{r['id']}.npz") as q:
            assert str(q["sha"]) == r["sha"]
            loc = (q["loc"].astype(float) + 0.5) * unit
            weight = q["w"].astype(float)
        bodies.append((loc, weight / weight.sum(), cKDTree(loc)))
    rows = []
    data = {}
    for mode in ["smooth", "affine"]:
        reg = warp(
            np.array(audit["source"]), np.array(audit["target"]), mode == "smooth"
        )
        result = {}
        for h, (k, (lab, t, pts, valid, parent)) in enumerate(refdata.items()):
            x = reg(pts)
            start = x[valid]
            end = x[parent]
            points = 0.5 * (start + end)
            weight = np.linalg.norm(start - end, axis=1)
            weight /= weight.sum()
            trial = np.zeros((len(panel), 2, len(scales)))
            for flip in range(2):
                p = points.copy()
                if flip:
                    p[:, 0] = 1210 * voxel[0] - p[:, 0]
                tree = cKDTree(p)
                for j, (q, v, other) in enumerate(bodies):
                    u = proximity(tree.query(q)[0], v)
                    b = proximity(other.query(p)[0], weight)
                    g = 2 * u * b / np.maximum(1e-180, u + b)
                    trial[j, flip] = g
                    rows.append(
                        [
                            k,
                            lab,
                            t,
                            mode,
                            panel[j]["id"],
                            panel[j]["type"],
                            int(flip),
                            *g.round(7).tolist(),
                        ]
                    )
            candidate = {}
            for j, w in enumerate(scales):
                sc = trial[:, :, j].max(axis=1)
                sorted0 = np.argsort(-sc, kind="stable")
                order = []
                for i in sorted0:
                    b = panel[i]
                    order.append(
                        dict(
                            id=b["id"],
                            type=b["type"],
                            family=b["cluster"],
                            score=round(float(sc[i]), 7),
                            mirror=int(trial[i, :, j].argmax()),
                        )
                    )
                top = order[0]
                nexttype = next(r for r in order if r["type"] != top["type"])
                candidate[str(w)] = dict(
                    best=top,
                    different=nexttype,
                    within=next(r for r in order if r["family"] == t),
                )
            result[k] = dict(stack=lab, cluster=t, match=candidate)
            if h % 10 == 0:
                print(mode, h, t, candidate["8"]["best"], flush=True)
        data[mode] = result
        for tag in ["aSP-f", "aSP-g", "aSP-h"]:
            v = [
                r["match"]["8"]["best"] for r in result.values() if r["cluster"] == tag
            ]
            print(
                mode,
                tag,
                len(v),
                Counter(q["family"] for q in v),
                Counter(q["type"] for q in v),
                flush=True,
            )
    stream = io.StringIO()
    w = csv.writer(stream, lineterminator="\n")
    w.writerow(
        ["record", "stack", "family", "registration", "body", "type", "mirror", *scales]
    )
    w.writerows(rows)
    for path, s in [
        (dest / "morphology.csv", stream.getvalue()),
        (
            dest / "morphology.json",
            json.dumps(
                dict(missing=missing, rank=data, physiology=phys),
                indent=2,
                allow_nan=False,
            )
            + "\n",
        ),
    ]:
        if "--check" in sys.argv:
            assert s == path.read_text()
        else:
            path.write_text(s)


if __name__ == "__main__":
    score()
