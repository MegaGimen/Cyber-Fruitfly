"""MaleCNS v1.0, both directions between Moonlander and the landing subset.
Only rows absent from previous active owners are exported. No imputation.
"""

import argparse
import csv
import json
from collections import Counter
from pathlib import Path

import numpy as np

base = Path(__file__).resolve().parents[1]
raw = base / "native_fly/graph"


def db(k):
    return json.loads((base / f"{k}.json").read_text())


def build():
    targets = db("thirst_circuit/landing_ensemble")["cells"]
    panel = {r["idx"]: i for i, r in enumerate(targets)}
    groups = db("motor/projections")["groups"]
    moon = {i: j for j, i in enumerate(groups["moon"])}
    assert len(moon) == 5 and len(panel) == 31 and not (set(moon) & set(panel))
    labels = list(csv.DictReader((raw / "nodes.csv").open()))
    ptr, post, num = [
        np.load(raw / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
    ]
    signs = np.fromfile(base / "fly-brain/public/data/ntsign.bin", dtype="<f4")

    def body(i):
        return int(labels[i]["bodyId"])

    def neuron(i):
        return labels[i]["type"]

    for i, c in enumerate(targets):
        assert body(c["idx"]) == c["body"] and neuron(c["idx"]) == c["type"]
        assert abs(signs[c["idx"]] - c["sign"]) < 1e-6, (i, c)
    assert all(signs[j] == -1 and neuron(j) == "AN06B002" for j in moon)
    registered = {}
    for src in [
        "motor/projections",
        "thirst_circuit/wing_power",
        "thirst_circuit/landing_inputs",
        "thirst_circuit/engagement",
    ]:
        q = db(src)
        for group, r in q["edges"].items():
            if not group.startswith("moon>"):
                continue
            for k in range(0, len(r), 3):
                to, frm, n = r[k : k + 3]
                a = q["groups"]["moon"][frm]
                b = q["groups"][group.split(">")[1]][to]
                if b not in panel:
                    continue
                assert a in moon and (a, b) not in registered
                registered[a, b] = n
    incoming = Counter()
    for a in range(0, len(post), 400000):
        selected = post[a : a + 400000]
        indices = np.flatnonzero(np.isin(selected, list(moon))) + a
        for k, j in zip(
            indices, np.searchsorted(ptr, indices, side="right") - 1, strict=True
        ):
            if post[k] != j:
                incoming[int(post[k])] += int(num[k])
    old = []
    edges = {"dn": [], "motor": [], "recurrent": [], "back": []}
    n_by = Counter()
    for i in sorted(set(moon) | set(panel)):
        for k in range(ptr[i], ptr[i + 1]):
            j, n = int(post[k]), int(num[k])
            if i == j:
                continue
            if i in moon and j in panel:
                n_by[neuron(j)] += n
                if (i, j) in registered:
                    assert registered.pop((i, j)) == n
                    old.append([moon[i], panel[j], n])
                    continue
                assert targets[panel[j]]["owner"][0] in ("local", "arm")
                layer = "motor" if neuron(j) in ("IN12B018", "IN12A001") else "dn"
                edges[layer].append([moon[i], panel[j], n])
            elif i in moon and j in moon:
                edges["recurrent"].append([moon[i], moon[j], n])
            elif i in panel and j in moon:
                edges["back"].append([panel[i], moon[j], n])
    assert not registered
    counts = {name: sum(r[2] for r in l) for name, l in edges.items()}
    assert (
        sum(n_by.values()) == 1718
        and counts["recurrent"] == 38
        and counts["back"] == 13
    )
    assert sum(row[2] for row in old) + counts["dn"] + counts["motor"] == 1718
    meta = db("results/audit/moonlander_atlas")["male1"]
    norms = {c["id"]: c["in"] for c in meta["profiles"]}
    assert all(norms[body(j)] == incoming[j] for j in moon)
    return {
        "specimen": "MaleCNS v1",
        "moon": [[j, body(j), incoming[j]] for j in moon],
        "landing": [[q["idx"], q["body"], q["sign"]] for q in targets],
        "total": dict(sorted(n_by.items())),
        "existing": old,
        "counts": counts,
        "edges": edges,
    }


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("--check", action="store_true")
    q = build()
    path = base / "thirst_circuit/moon_returns.json"
    txt = json.dumps(q, separators=(",", ":")) + "\n"
    if a.parse_args().check:
        assert path.read_text() == txt
    else:
        path.write_text(txt)
    print(q["counts"], "existing", len(q["existing"]), sum(e[2] for e in q["existing"]))
