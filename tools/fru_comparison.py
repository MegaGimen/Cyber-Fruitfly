"""Join the separately calculated morphology and raw-spike comparisons."""
from pathlib import Path
import sys, json
from collections import Counter, defaultdict
import numpy as np
from scipy.stats import spearmanr

dest = Path(__file__).resolve().parents[1] / "results/unified/central"


def read(name):
    return json.loads((dest / (name + ".json")).read_text())


def write(name, v):
    p = dest / (name + ".json")
    s = json.dumps(v, indent=2, allow_nan=False) + "\n"
    if "--check" in sys.argv:
        assert s == p.read_text()
    else:
        p.write_text(s)


def corr(x, y):
    if len(set(x)) == 1 or len(set(y)) == 1:
        return None
    return round(float(spearmanr(x, y).statistic), 6)


def summarize(a, b):
    xx = [float(x) for x in a]
    yy = [float(x) for x in b]
    return dict(
        n=len(xx),
        predicted=round(float(np.mean(xx)), 6),
        recorded=round(float(np.mean(yy)), 6),
        rho=corr(xx, yy),
        meanAbs=round(float(np.mean(np.abs(np.subtract(xx, yy)))), 6),
    )


def tables():
    tag = read("identities")
    candidates = {i: tag["cells"][str(i)] for i in tag["indices"]["DC1"]}
    assert len(candidates) == 66
    times = defaultdict(list)
    for rec in read("pulse"):
        s = rec["spec"]
        if s["cut"] != "original":
            continue
        frame = {i: np.zeros(315, dtype=int) for i in candidates}
        for f in rec["frames"]:
            for i, z in zip(f[1::2], f[2::2]):
                if i in frame:
                    frame[i][f[0]] = z
        times[(s["base"], s["distance"])].append(np.stack(list(frame.values())))
    table = []
    for (base, d), traces in times.items():
        if d is None:
            continue
        assert len(traces) == 4
        y = np.array(traces)
        z = np.array(times[(base, None)])
        hz = ((y - z)[:, :, 215:265].sum(2) * 2).mean(0)
        starting = y[:, :, :200].sum(2) / 2
        b = (
            y[:, :, 215:].reshape(4, len(candidates), 5, 20).sum(3) * 5
            - starting[:, :, None]
        )
        induced = b.mean(0)
        hits = y[:, :, 215:].sum((0, 2)) > 0
        ranks = [
            dict(
                id=v[0],
                type=v[1],
                response=round(float(hz[k]), 6),
                peak=round(float(max(induced[k])), 6),
                bins=induced[k].tolist(),
                any=bool(hits[k]),
            )
            for k, v in enumerate(candidates.values())
        ]
        table.append(
            dict(
                base=base,
                distance=d,
                cells=ranks,
                n=len(ranks),
                active=int(hits.sum()),
                meanHz=float(hz.mean()),
                profile=induced.mean(0).round(6).tolist(),
            )
        )
    assert len(table) == 16
    return table


def paired(observations, measurements, sims, scale):
    obs = {k: v for k, v in observations.items() if v["cluster"] == "aSP-f"}
    direct = {r["id"]: r for r in sims["cells"]}
    means = defaultdict(list)
    for v in direct.values():
        means[v["type"]].append(v["response"])
    paired = []
    grouped = defaultdict(list)
    for k, v in obs.items():
        cell = v["match"][scale]["within"]
        j = cell["id"]
        phys = measurements[k]
        activity = direct[j]
        assert activity["type"] == cell["type"]
        record = dict(
            record=k,
            model=j,
            kind=activity["type"],
            modelHz=activity["response"],
            recordedHz=phys["delta"],
            spiked=activity["any"],
            published=phys["author"] < 0.01,
            corrected=phys["count"] < 0.01,
        )
        grouped[record["kind"]].append(record)
        paired.append(record)
    types = {
        k: dict(
            n=len(active),
            unique=len({v["model"] for v in active}),
            allEM=len(means[k]),
            averageModelType=round(float(np.mean(means[k])), 6),
            averageData=round(float(np.mean([r["recordedHz"] for r in active])), 6),
            modelActive=sum(x["spiked"] for x in active),
            published=sum(x["published"] for x in active),
            corrected=sum(x["corrected"] for x in active),
        )
        for k, active in grouped.items()
    }
    estimates = summarize(
        [r["modelHz"] for r in paired], [r["recordedHz"] for r in paired]
    )
    equal = summarize(
        [r["averageModelType"] for r in types.values()],
        [r["averageData"] for r in types.values()],
    )
    confusions = {}
    for key in ("published", "corrected"):
        confusions[key] = dict(
            both=sum(r["spiked"] and r[key] for r in paired),
            modelOnly=sum(r["spiked"] and not r[key] for r in paired),
            dataOnly=sum(not r["spiked"] and r[key] for r in paired),
            neither=sum(not r["spiked"] and not r[key] for r in paired),
        )
    return (
        dict(
            single=estimates,
            perType=equal,
            types=types,
            distinct=len({r["model"] for r in paired}),
            sensitivity=confusions,
        ),
        paired,
    )


def main():
    sim = tables()
    write("spiking", sim)
    anatomy = read("morphology")
    records = {r["id"]: r for r in read("recordings")["rows"]}
    tests = []
    summary = {}
    for key, ref in anatomy["rank"].items():
        align = {}
        for radius in ["4", "8", "12"]:
            groups = Counter()
            for r in ref.values():
                groups[r["cluster"] + ">" + r["match"][radius]["best"]["family"]] += 1
            align[radius] = groups
            for s in sim:
                z, p = paired(ref, records, s, radius)
                tests.append(
                    dict(
                        registration=key,
                        um=int(radius),
                        distance=s["distance"],
                        base=s["base"],
                        **z
                    )
                )
                if radius == "8" and s["base"] == 0 and s["distance"] == 0.1:
                    write("matched_" + key, p)
                    print(key, z)
        summary[key] = align
    first = anatomy["rank"]["smooth"]
    other = anatomy["rank"]["affine"]
    for tag in ("aSP-f", "aSP-g", "aSP-h"):
        group = [k for k in first if first[k]["cluster"] == tag]
        summary[tag] = dict(
            n=len(group),
            sameType=sum(
                len(
                    {
                        r[k]["match"][rad]["best"]["type"]
                        for r in (first, other)
                        for rad in ["4", "8", "12"]
                    }
                )
                == 1
                for k in group
            ),
            sameID=sum(
                len(
                    {
                        r[k]["match"][rad]["best"]["id"]
                        for r in (first, other)
                        for rad in ["4", "8", "12"]
                    }
                )
                == 1
                for k in group
            ),
        )
    print(summary)
    write("predictions", dict(summary=summary, tests=tests))


if __name__ == "__main__":
    main()
