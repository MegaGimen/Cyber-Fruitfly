"""Anatomical distances in the SMP of a single male CNS. The annotated
chemical contacts do not locate neuropeptide receptors or release sites."""
from npf_areas import root, folder, save, writefile, bundle, decode, info
from npf_network import group_list
from scipy.spatial import cKDTree
from collections import defaultdict
import numpy as np, csv, json, io, hashlib

emitters = ["GNG101", "SMP745", "AstA1"]
regions = [69, 70]
assert [info["properties"][6]["enum_labels"][i] for i in regions] == [
    "SMP(L)",
    "SMP(R)",
]
scale = info["dimensions"]["x"][0] * 1e6
radii = (1, 2, 5)


def main():
    by = defaultdict(list)
    for c in csv.DictReader(open(root / "native_fly/graph/nodes.csv")):
        by[c["type"]].append(int(c["bodyId"]))
    hashes = {}

    def sites(side, i, h=None):
        b = bundle(side, i)
        sha = hashlib.sha256(b).hexdigest()
        if h:
            assert h == sha
        else:
            hashes[f"{side}:{i}"] = sha
        return decode(side, i, b)

    E = {}
    stats = {}
    for label in emitters:
        pair = by[label]
        assert len(pair) == 2
        q = [sites("pre", i) for i in pair]
        pts = [
            np.unique(np.vstack([p["xyz"][p["roi"] == s, 0] for p in q]), axis=0)
            * scale
            for s in regions
        ]
        stats[label] = dict(bodies=pair, unique=[len(p) for p in pts])
        E[label] = [cKDTree(a) for a in pts]
        print(label, stats[label], flush=True)

    cells = []
    for c in csv.DictReader(open(folder / "areas.csv")):
        n = [int(c[f"postSMP({k})"]) for k in "LR"]
        cells.append((int(c["body"]), c["type"], c["category"], n, c["posthash"]))
    for i in by["5thsLNv_LNd6"]:
        cells.append((i, "5thsLNv_LNd6", "reference", None, None))

    rows = []
    for i, t, group, n, h in cells:
        if n is not None and not sum(n):
            continue
        q = sites("post", i, h)
        counts = [int((q["roi"] == s).sum()) for s in regions]
        if n is not None:
            assert n == counts
        if not sum(counts):
            continue
        for k, p in E.items():
            pieces = []
            direct = 0
            near = []
            for j, s in enumerate(regions):
                hit = q["roi"] == s
                linked = np.isin(q["pre"][hit], by[k])
                direct += int(linked.sum())
                pieces.append(p[j].query(q["xyz"][hit, 1] * scale)[0])
                near.append(pieces[-1][~linked])
            row = dict(
                body=i,
                type=t,
                category=group,
                left=counts[0],
                right=counts[1],
                source=k,
                direct=direct,
            )
            for part, samples in [("all", pieces), ("indirect", near)]:
                d = np.concatenate(samples)
                row[part + "N"] = len(d)
                row[part + "Median"] = round(float(np.median(d)), 6) if len(d) else None
                for r in radii:
                    row[part + str(r)] = int((d <= r).sum())
            assert row["allN"] - row["indirectN"] == direct
            rows.append(row)

    stream = io.StringIO()
    w = csv.DictWriter(stream, fieldnames=list(rows[0]), lineterminator="\n")
    w.writeheader()
    w.writerows(rows)
    writefile("proximity.csv", stream.getvalue())
    result = {}
    for k in E:
        records = [r for r in rows if r["source"] == k]
        cohort = [r for r in records if r["category"] != "reference"]
        full = [r for r in cohort if min(r["left"], r["right"]) >= 20]

        def score(group):
            d = [c["indirectMedian"] for c in group if c["indirectN"]]
            return dict(
                n=len(group),
                direct=sum(c["direct"] for c in group),
                count=len(d),
                quartiles=[round(float(u), 5) for u in np.percentile(d, [25, 50, 75])]
                if d
                else None,
                fractions=[
                    round(
                        sum(z["indirect" + str(r)] for z in group)
                        / max(1, sum(z["indirectN"] for z in group)),
                        6,
                    )
                    for r in radii
                ],
            )

        test = {}
        for t in group_list():
            if k == t:
                continue
            group = [r for r in records if r["type"] == t]
            test[t] = dict(total=len(by[t]), **score(group))
        result[k] = dict(cohort=score(cohort), bilateral=score(full), probe=test)
        print(k, score(cohort), score(full))
        for t in [
            "SMP712m",
            "SMP714m",
            "SIP128m",
            "ICL010m",
            "5thsLNv_LNd6",
            "oviIN",
            "NPFL1-I",
        ]:
            print(t, test[t])
    save(
        "proximity.json",
        dict(sources=stats, um=scale, radii=radii, hashes=hashes, groups=result),
    )


if __name__ == "__main__":
    main()
