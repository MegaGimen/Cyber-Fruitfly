"""Proximity to antennal lobes and SEZ/SMP organization controls."""
from npf_areas import folder, save, root, acquire, bundle, decode, info
import numpy as np, hashlib, json, csv
from collections import defaultdict, Counter
from scipy.spatial import cKDTree

scale = info["dimensions"]["x"][0] * 1e6


def raw(i, tag):
    b = bundle(tag, i)
    q = decode(tag, i, b)
    return q, hashlib.sha256(b).hexdigest()


def main():
    by = defaultdict(list)
    for r in csv.DictReader(open(root / "native_fly/graph/nodes.csv")):
        by[r["type"]].append(int(r["bodyId"]))
    marker = [
        v for k, vals in by.items() if k.startswith("ORN_") for v in sorted(vals)[:2]
    ]
    print("ORNs", len(marker), flush=True)
    acquire(marker, "pre")
    A = {s: [] for s in "LR"}
    t = hashlib.sha256()
    for i in marker:
        a, h = raw(i, "pre")
        t.update(h.encode())
        for side, reg in [("L", 1), ("R", 2)]:
            A[side].append(scale * a["xyz"][a["roi"] == reg, 0])
    A = {k: np.vstack(v) for k, v in A.items()}
    tree = {s: cKDTree(pts) for s, pts in A.items()}
    centres = {s: np.median(pts, axis=0) for s, pts in A.items()}
    areas = list(csv.DictReader(open(folder / "areas.csv")))
    ranks = json.loads((folder / "network.json").read_text())
    proximity = []
    for key in ranks["streams"]:
        cells = []
        for v in areas:
            if v["type"] != key or v["side"] not in "RL" or v["soma"] in ("None", ""):
                continue
            x = np.array(json.loads(v["soma"])) * scale
            s = v["side"]
            delta = x - centres[s]
            cells.append(
                dict(
                    body=int(v["body"]),
                    hemisphere=s,
                    raw=np.round(x, 4).tolist(),
                    delta=np.round(delta, 4).tolist(),
                    nearest=round(float(tree[s].query(x)[0]), 4),
                )
            )
        if cells:
            proximity.append(
                dict(
                    type=key,
                    n=len(cells),
                    median=round(float(np.median([v["nearest"] for v in cells])), 4),
                    cells=cells,
                )
            )
    proximity.sort(key=lambda x: x["median"])
    print("AL distances", [(m["type"], m["median"]) for m in proximity], flush=True)
    save(
        "lobes.json",
        dict(
            afferents=marker,
            hash=t.hexdigest(),
            centres={k: list(np.round(v, 6)) for k, v in centres.items()},
            n={s: len(v) for s, v in A.items()},
            proximity=proximity,
        ),
    )
    # Separate reported controls from the anatomical screens. These
    # GNG labels are not assignments to Janu-AstA.
    candidates = set(
        ["GNG323", "GNG324", "GNG304", "GNG525", "AstA1", "LPN_a", "DNp27"]
    )
    for item in ranks["screen"].values():
        candidates.update(t["type"] for t in item["first"])
    ids = [k for n in sorted(candidates) if n != "?" for k in by[n]]
    print("candidates", len(ids), flush=True)
    pres = acquire(ids, "pre")
    posts = acquire(ids, "post")
    d = []
    for typ in sorted(candidates):
        if typ == "?":
            continue
        for k in by[typ]:
            emit, eh = pres[k]
            rec, rh = posts[k]
            S = [emit.get("SMP(" + s + ")", 0) for s in "LR"]
            S2 = [rec.get("SMP(" + s + ")", 0) for s in "LR"]
            par = sum(
                rec.get(k, 0)
                for k in ["GNG", "FLA(L)", "FLA(R)", "PRW", "AMMC(L)", "AMMC(R)"]
            )
            score = np.sqrt(
                max(S) / max(1, sum(emit.values())) * par / max(1, sum(rec.values()))
            )
            d.append(
                dict(
                    type=typ,
                    body=k,
                    smp=S,
                    fromSMP=S2,
                    gng=rec.get("GNG", 0),
                    sez=par,
                    output=sum(emit.values()),
                    input=sum(rec.values()),
                    outHash=eh,
                    inHash=rh,
                    score=round(float(score), 8),
                )
            )
    d.sort(key=lambda r: -r["score"])
    print("SMP + SEZ", [(v["type"], v["body"], v["score"]) for v in d[:12]])
    save("ventral.json", d)


if __name__ == "__main__":
    main()
