"""All direct partners of three pre-existing local song/chemical stages.
Derive contacts from the same CSR. No outcome labels or fitted parameters.
"""
from pathlib import Path
from collections import Counter, defaultdict
import numpy as np, json, csv, sys

root = Path(__file__).resolve().parents[1]
data = root / "native_fly/graph"


def write(p, object0):
    s = json.dumps(object0, separators=(",", ":"), allow_nan=False) + "\n"
    if "--check" in sys.argv:
        assert s == p.read_text()
    else:
        p.write_text(s)


def main():
    ref = json.loads((root / "endocrine/extra.json").read_text())["male"]
    stages = [ref["pheromone"], *ref["social"]]
    h = stages[0]["src"]
    q = [k for r in stages for k in r["dst"]]
    assert len(set(q)) == len(q) == 20 and not set(h) & set(q)
    raw = np.fromfile(root / "fly-brain/public/data/ntsign.bin", "<f4")
    ptr, post, w = [
        np.load(data / (k + ".npy"), mmap_mode="r") for k in ["ptr", "post", "counts"]
    ]
    ix = np.full(len(raw), -1, int)
    ix[q] = range(len(q))
    connections = defaultdict(dict)
    targets = Counter()
    for j in range(0, len(post), 180000):
        e = np.flatnonzero(ix[post[j : j + 180000]] >= 0) + j
        src = np.searchsorted(ptr, e, side="right") - 1
        for k, t, n in zip(src, post[e], w[e]):
            assert int(t) not in connections[int(k)]
            connections[int(k)][int(t)] = int(n)
            targets[int(t)] += int(n)
    tags = {}
    bodies = {}
    for i, v in enumerate(csv.DictReader(open(data / "nodes.csv"))):
        if i in connections or i in h or i in q:
            tags[i] = v["type"] or "?"
            bodies[i] = int(v["bodyId"])
    for t in stages:
        assert all(raw[i] == 1 for i in t["src"])
        for key, row in zip(t["dst"], t["w"]):
            assert row == [connections[j].get(key, 0) for j in t["src"]]
    assert all(tags[i] == "VA1v_adPN" for i in h)
    order = [*h, *sorted(i for i in connections if i not in set(h + q))]
    groups = defaultdict(lambda: [0, 0, 0])
    targetgroups = defaultdict(Counter)
    tx = defaultdict(Counter)
    rows = []
    for i in order:
        e = []
        for j, n in connections[i].items():
            r = 0 if ix[j] < 11 else 1 if ix[j] < 18 else 2
            groups[tags[i]][r] += n
            targetgroups[tags[i]][tags[j]] += n
            tx[tags[i]][str(float(raw[i]))] += n
            e.append([int(ix[j]), n])
        rows.append([i, bodies[i], float(raw[i]), tags[i], e])
    inside = [[a, b, v] for a in q for b, v in connections[a].items()]
    assert len(rows) == len(set(order))
    for k in [
        "DA1_lPN",
        "VA1v_adPN",
        "VA1v_vPN",
        "LH007m",
        "LH008m",
        "LH002m",
        "LHAV1a1",
        "AL-AST1",
        "LgLG2",
        "WG1",
        "AN05B102a",
    ]:
        print(k, groups.get(k, [0] * 3), targetgroups.get(k, {}), tx.get(k, {}))
    assert targetgroups["LH007m"]["pIP10"] == 128
    assert (
        targetgroups["LH008m"]["DNp13"] == 159
        and targetgroups["LH008m"]["AVLP718m"] == 50
    )
    summary = dict(
        targets=[
            dict(body=bodies[i], cell=tags[i], index=i, contacts=targets[i]) for i in q
        ],
        count=len(order),
        types=len(groups),
        inside=inside,
        all=sum(targets.values()),
        external=sum(sum(v) for v in groups.values()),
        groups=groups,
    )
    assert summary["all"] == summary["external"] + sum(v for a, b, v in inside)
    print(summary["all"], summary["external"], len(order))
    write(root / "results/unified/central/wiring.json", summary)
    write(
        root / "unified/song_contacts.json",
        dict(ids=q, receivers=[bodies[i] for i in q], sources=rows),
    )


if __name__ == "__main__":
    main()
