"""Register the two Fig 6 routes in the local male circuit.

Shiu names are checked against the actual v1 annotations. Existing oral
pools keep all their original contacts. Only connections incident on new
owners are extracted. No outcome, endpoint or trial data are used.
"""
import argparse
import csv
import json
from collections import Counter
from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.feather as ft

root = Path(__file__).resolve().parents[1]
raw = root / "native_fly/graph"
folder = root / "thirst_circuit"


def load(k):
    return json.loads((root / (k + ".json")).read_text())


def db(k):
    return load("thirst_circuit/" + k)


def build():
    base = []
    for key in [
        "circuit",
        "afferents",
        "segmental_taste",
        "dendrite",
        "state_relays",
        "taste_feedback",
        "oral_returns",
        "restraint",
    ]:
        d = db(key)
        part = d.get("unified", d.get("convergence", d))
        assert part.get("base", 0) == len(base)
        base.extend(part["nodes"])
    start = len(base)
    loc = {r["idx"]: i for i, r in enumerate(base)}
    assert len(loc) == start
    aliases = {
        "ANXXX462a": "Clavicle",
        "GNG042": "Quasimodo",
        "GNG120": "Roundtree",
        "GNG585": "Sternum",
        "GNG108": "Roundup",
        "GNG175": "Usnea",
        "GNG229": "Phantom",
        "GNG132": "Rattle",
        "GNG588": "Fdg",
        "GNG232": "G2N-1",
    }
    phg = ["PhG1a", "PhG1b", "PhG3", "PhG4"]
    add = ["ANXXX462a", "GNG042", "GNG585", "GNG120", "GNG015", "GNG017", "GNG472", *phg]
    inspect = sorted(set(aliases) | set(add) | {"GNG228", "ANXXX462b", "MN8"})
    with (raw / "nodes.csv").open() as f:
        rows = list(csv.DictReader(f))
    ids = [int(v["bodyId"]) for v in rows]
    names = [v["type"] for v in rows]
    index = {k: i for i, k in enumerate(ids)}
    ann = ft.read_table(
        root / "doomfly/connectome_data/malecns_v1/annotations.feather",
        columns=["bodyId", "type", "synonyms", "flywireType", "somaSide", "rootSide", "status"],
        use_threads=False,
    )
    ann = ann.filter(
        pc.and_(pc.equal(ann["status"], "Traced"), pc.is_in(ann["type"], value_set=pa.array(inspect)))
    )
    at = {index[r["bodyId"]]: r for r in ann.to_pylist()}
    assert all(row["type"] == names[k] for k, row in at.items())
    for t, syn in aliases.items():
        assert {r["synonyms"] for r in at.values() if r["type"] == t} == {"Shiu 2022: " + syn}
    assert all(r["synonyms"] is None for r in at.values() if r["type"] == "GNG228")
    sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f4")
    with (root / "fly-brain/public/data/neurons.bin").open("rb") as f:
        n = int.from_bytes(f.read(4), "little")
        f.seek(8 + 30 * n)
        nt = f.read(n)
    assert len(nt) == n == len(ids)
    selected = [i for t in add for i in sorted(at) if names[i] == t]
    assert len(selected) == 25 and set(selected).isdisjoint(loc)
    nodes = []
    for i in selected:
        r = at[i]
        t = names[i]
        side = r["somaSide"] if r["somaSide"] in ("L", "R") else r["rootSide"]
        assert side in ("L", "R"), (i, r)
        loc[i] = start + len(nodes)
        nodes.append(
            {
                "idx": i,
                "bodyId": ids[i],
                "type": t,
                "fw": r["flywireType"] or t,
                "side": side,
                "sign": float(sign[i]),
                "nt": nt[i],
                "mods": ["oral", "lumen" if t in phg else "motif"],
            }
        )
    old = {v["idx"] for v in base if "oral" in v["mods"]}
    blocked = {
        "LB3a",
        "LB3b",
        "LB3c",
        "LgAG2",
        "LgLG4",
        "ISN",
        "PRW004",
        "PRW075",
        "IPC",
        "GNG458",
        "DNg60",
        "DNg100",
    }
    oldTarget = {i for i in old if names[i] not in blocked}
    receptors = {i for i in selected if names[i] in phg}
    new = set(selected) - receptors
    sex = db("engagement")
    motor = load("motor/oral")
    jaw = [[j, loc[i], ids[i]] for j, i in enumerate(sex["groups"]["jaw"]) if i in new]
    assert len(jaw) == 2 and all(nodes[j - start]["type"] == "GNG120" for _, j, _ in jaw)
    spread = {i: j for j, i in enumerate(motor["groups"]["spread"]) if names[i] == "MN8"}
    assert len(spread) == 2
    # None of the archived PER-only pools project a second active state
    # into CandidateRoom. GNG120 is reassigned from the male jaw pool.
    for file in [
        "social",
        "court_inputs",
        "display",
        "maintenance",
        "landing_inputs",
        "wing_power",
        "direction",
    ]:
        incompatible = {i for g in db(file)["groups"].values() for i in g if isinstance(i, int)} & set(
            selected
        )
        assert not incompatible, (file, incompatible)
    ptr, post, counts = (np.load(raw / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts"))
    edges = []
    toCore = []
    toSpread = []
    fig = Counter()
    seen = set()
    for i in sorted(old | set(selected)):
        for row in range(int(ptr[i]), int(ptr[i + 1])):
            j, c = int(post[row]), int(counts[row])
            if i == j:
                continue
            if j in new:
                dst = edges
                target = loc[j]
            elif i in selected and j in oldTarget:
                dst = toCore
                target = loc[j]
            elif j in spread and (i in selected or names[i] == "GNG108"):
                dst = toSpread
                target = spread[j]
            else:
                if names[i] == "GNG108" and names[j] in ("MN4a", "MN9"):
                    fig[names[i], names[j]] += c
                continue
            assert (i, j) not in seen and c > 0
            seen.add((i, j))
            fig[names[i], names[j]] += c
            dst.append([loc[i], target, c])
    want = {j for _, j in seen}
    mask = np.zeros(n, dtype=bool)
    mask[list(want)] = True
    total = np.zeros(n, dtype=np.int64)
    for b in range(0, len(post), 500000):
        target = post[b : b + 500000]
        ix = np.flatnonzero(mask[target])
        np.add.at(total, target[ix], counts[b + ix])
    # Recheck the central contacts formerly sent by the courtship projection.
    oldJaw = []
    e = sex["edges"]["jaw>oral"]
    for m, j, c in zip(e[::3], e[1::3], e[2::3], strict=True):
        g = sex["groups"]["jaw"][j]
        if g in new:
            pair = [loc[g], loc[sex["groups"]["oral"][m]], c]
            assert pair in toCore
            oldJaw.append(pair)
    counts = [[loc[j], ids[j], int(total[j])] for j in sorted(want) if j not in spread]
    assert all(full > 0 for _, _, full in counts)
    lab = [[slot, ids[i], int(total[i])] for i, slot in spread.items()]
    motifs = [
        ("GNG042", "GNG015", 329),
        ("GNG015", "MN9", 473),
        ("GNG015", "MN4a", 188),
        ("GNG042", "GNG017", 590),
        ("GNG017", "MN8", 186),
        ("ANXXX462a", "GNG585", 179),
        ("GNG585", "GNG108", 835),
        ("GNG585", "GNG120", 359),
        ("GNG108", "MN9", 376),
        ("GNG108", "MN4a", 98),
        ("GNG120", "MN9", 441),
        ("GNG120", "MN4a", 89),
        ("GNG585", "GNG472", 244),
        ("GNG472", "MN8", 205),
    ]
    observed = [[i, j, v, fig[i, j]] for i, j, v in motifs]
    for r in observed:
        assert r[3] > 0
    print("local vs figure", observed)
    print(
        "anchors",
        start,
        len(nodes),
        "routes",
        [(len(v), sum(row[-1] for row in v)) for v in (edges, toCore, toSpread, oldJaw)],
    )
    return {
        "source": "MaleCNS v1",
        "base": start,
        "nodes": nodes,
        "counts": counts,
        "aliases": aliases,
        "jaw": jaw,
        "motor": lab,
        "edges": edges,
        "toCore": toCore,
        "toSpread": toSpread,
        "movedJaw": oldJaw,
        "figure": ["source", "target", "authorFig6", "v1"],
        "compare": observed,
        "evidence": [[i, ids[i], names[i], at[i]["synonyms"], at[i]["flywireType"]] for i in sorted(at)],
    }


if __name__ == "__main__":
    arg = argparse.ArgumentParser(description=__doc__)
    arg.add_argument("--check", action="store_true")
    path = folder / "oral_motifs.json"
    output = json.dumps(build(), separators=(",", ":")) + "\n"
    if arg.parse_args().check:
        assert output == path.read_text()
    else:
        path.write_text(output)
