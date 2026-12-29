"""Recount only the anatomical contacts into the preregistered PER panel.

Slots are stable at both ends. GNG120 shares the existing animal's
mouth/courtship slot. MN8 remains in the pressure organ in the animal.
The disconnected preparation can therefore be inspected independently.
"""

import argparse
import csv
import hashlib
import json
from collections import Counter

import numpy as np
from measure_per_relays import base, graph, load, owners, result


def create():
    original = owners()
    pos = {n["idx"]: k for k, n in enumerate(original)}
    surface = json.loads(result.read_bytes())
    cells = surface["cells"]
    groups = load("motor/oral.json")["groups"]
    with (graph / "nodes.csv").open() as stream:
        raw = list(csv.DictReader(stream))
    signs = np.fromfile(base / "fly-brain/public/data/ntsign.bin", dtype="<f4")
    with (base / "fly-brain/public/data/neurons.bin").open("rb") as f:
        assert len(signs) == int.from_bytes(f.read(4), "little") == len(raw)
        f.seek(8 + 30 * len(raw))
        nt = f.read(len(raw))
    panel = {v["idx"]: i for i, v in enumerate(cells)}
    assert len(panel) == len(cells)
    for n in cells:
        j = n["idx"]
        n.update(slot=pos.get(j), sign=float(signs[j]), nt=nt[j])
        assert 0 < abs(n["sign"]) <= 1 and int(raw[j]["bodyId"]) == n["bodyId"]
        if j in pos:
            v = original[pos[j]]
            assert (
                v["bodyId"] == n["bodyId"]
                and "oral" in v["mods"]
                and abs(v["sign"] - n["sign"]) < 1e-6
            )
        elif n["type"] == "MN8":
            assert j in groups["spread"]
        else:
            assert n["type"] in ("GNG038", "DNg67", "DNge080", "GNG087"), n
    other = [
        {
            "idx": n["idx"],
            "bodyId": n["bodyId"],
            "type": n["type"],
            "slot": k,
            "side": n["side"],
            "sign": n["sign"],
        }
        for k, n in enumerate(original)
        if "oral" in n["mods"] and n["idx"] not in panel
    ]
    ptr, post, count = [
        np.load(graph / (name + ".npy"), mmap_mode="r")
        for name in ("ptr", "post", "counts")
    ]
    src = cells + other
    lookup = {n["idx"]: i for i, n in enumerate(src)}
    assert len(src) == len(lookup)
    edges = []
    incoming = Counter()
    observed = Counter()
    lb = Counter()
    seen = set()
    for j, s in enumerate(src):
        i = s["idx"]
        for p in range(ptr[i], ptr[i + 1]):
            k = int(post[p])
            if k not in panel or k == i:
                continue
            n = int(count[p])
            target = panel[k]
            assert (j, target) not in seen and n > 0
            seen.add((j, target))
            edges.append([j, target, n])
            incoming[target] += n
            if s["type"].startswith("LB3") or i in panel:
                observed[target] += n
            if s["type"].startswith("LB3"):
                lb[target] += n
    # The anatomy register counts every non-autaptic input once. These
    # counts are invariant to stimulus and to downstream interventions.
    for j, node in enumerate(cells):
        assert 0 < observed[j] <= incoming[j] <= node["inputs"], node
        node.update(
            panelInputs=observed[j], oralInputs=incoming[j], labellarInputs=lb[j]
        )
    return {
        "shaArea": hashlib.sha256(result.read_bytes()).hexdigest(),
        "beta": surface["beta"],
        "original": len(original),
        "n": len(cells),
        "cells": cells,
        "external": other,
        "rows": sorted(edges, key=lambda x: (x[1], x[0])),
    }


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--check", action="store_true")
    args = p.parse_args()
    obj = create()
    path = base / "results/audit/per_panel.json"
    text = (
        json.dumps(obj, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
        + "\n"
    )
    if args.check:
        assert text == path.read_text()
    else:
        path.write_text(text)
    print(
        len(obj["cells"]),
        len(obj["external"]),
        len(obj["rows"]),
        sum(n for _, _, n in obj["rows"]),
    )
