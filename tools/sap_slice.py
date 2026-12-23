"""A same-animal induced graph, including weak contacts and all internal feedback."""
import numpy as np
from pathlib import Path
from collections import Counter, defaultdict
import csv, hashlib, sys, json

root = Path(__file__).resolve().parents[1]
folder = root / "results/unified"


def load(name):
    return json.loads((root / name).read_text())


def save(f, data):
    t = (
        json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        + "\n"
    )
    if "--check" in sys.argv:
        assert f.read_text() == t, f
    else:
        f.write_text(t)


def main():
    panel = load("results/unified/palate/wiring.json")
    aliases = load("results/unified/sap/names.json")
    m = load("motor/projections.json")
    w = load("motor/water.json")
    seeds = set(int(i) for i in panel["cells"])
    bases = ["taste", "fdg", "fdgIN", "tasteIN", "proboscis"]
    for k in bases:
        seeds.update(m["groups"][k])
    for s in w["groups"].values():
        seeds.update(s)
    names = set(
        "GNG241 GNG232 GNG143 GNG120 GNG534 GNG353 GNG588 GNG468 GNG108 GNG159 GNG266 GNG289 GNG096 GNG093 GNG139 GNG578 AN27X021 DNg61 DNge055".split()
    )
    for entry in aliases["byName"].values():
        for vals in entry["mapped"].values():
            names.update(vals)
    base = root / "native_fly/graph"
    ptr, post, weight = [
        np.load(base / (k + ".npy"), mmap_mode="r") for k in ["ptr", "post", "counts"]
    ]
    n = len(ptr) - 1
    assert n == 165122 and ptr[n] == 25563197
    cells = {}
    with open(base / "nodes.csv") as handle:
        it = csv.reader(handle)
        next(it)
        for i, row in enumerate(it):
            if i not in seeds and row[3] not in names:
                continue
            cells[i] = (int(row[1]), row[3], row[2])
    selected = sorted(cells)
    loc = np.full(n, -1, dtype=np.int32)
    loc[selected] = np.arange(len(selected))
    incoming = np.zeros(n, dtype=np.int64)
    outer = np.zeros(n, dtype=np.int64)
    inner = np.zeros(n, dtype=np.int64)
    # in and out totals for all cells one edge from any selected cell
    for i in range(0, len(post), 100000):
        end = min(i + 100000, len(post))
        block = post[i:end]
        counts = weight[i:end]
        valid = np.flatnonzero(loc[block] >= 0)
        src = np.searchsorted(ptr, valid + i, side="right") - 1
        np.add.at(incoming, block[valid], counts[valid])
        np.add.at(outer, src, counts[valid])
    sig = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f4")
    assert len(sig) == n
    rows = []
    body = set()
    for i in selected:
        bodyid, t, c = cells[i]
        body.add(bodyid)
        if str(i) in panel["cells"]:
            a = panel["cells"][str(i)]
            assert (
                a["bodyId"] == bodyid
                and abs(a["sign"] - sig[i]) < 1e-5
                and a["whole"] == incoming[i]
            ), (i, a)
        vals = []
        for j, num in zip(post[ptr[i] : ptr[i + 1]], weight[ptr[i] : ptr[i + 1]]):
            inner[j] += int(num)
            u = int(loc[j])
            if u >= 0:
                vals.extend([u, int(num)])
        assert sum(vals[1::2]) == outer[i]
        rows.append([i, bodyid, t, float(sig[i]), int(incoming[i]), c, vals])
    assert len(body) == len(rows)
    for key in (
        "GNG143",
        "GNG108",
        "GNG588",
        "GNG353",
        "GNG468",
        "GNG241",
        "GNG232",
        "MN9",
    ):
        assert sum(t == key for _, t, c in cells.values()) == 2
    lookup = {x[1]: k for k, x in enumerate(rows)}
    path = [92929, 24850, 17282, 12617, 12935, 26764, 10331]
    edges = []
    for i, j in zip(path, path[1:]):
        links = rows[lookup[i]][-1]
        edges.append(dict(zip(links[::2], links[1::2]))[lookup[j]])
    assert edges == [51, 115, 170, 153, 185, 348]
    order = [int(loc[i]) for i in m["groups"]["proboscis"]]
    assert min(order) >= 0 and m["groups"]["proboscis"] == w["groups"]["motor"]
    touch = {
        name: [int(loc[i]) for i in panel["groups"][name]]
        for name in ["LB3a", "LB3b", "LB3c", "LgAG2", "LgLG4", "LgLG3"]
    }
    sides = {
        int(loc[int(i)]): v["rootSide"]
        for i, v in panel["cells"].items()
        if v["type"] in ("LB3a", "LB3b", "LB3c")
    }
    assert Counter(sides.values())["R"] > 0
    src = {
        "columns": [
            "wholeIndex",
            "body",
            "type",
            "sign",
            "inputAll",
            "superclass",
            "targetCountPairs",
        ],
        "cells": rows,
        "mouth": order,
        "groups": touch,
        "sides": sides,
    }
    save(root / "sap/slice.json", src)
    t = int(outer[selected].sum())
    v = int(incoming[selected].sum())
    z = sum(len(r[-1]) // 2 for r in rows)
    residual = [
        dict(minimum=k, extra=int(np.sum((loc < 0) & (inner >= k) & (outer >= k))))
        for k in [1, 3, 5, 10, 20, 50]
    ]
    summary = dict(
        sha=hashlib.sha256((root / "sap/slice.json").read_bytes()).hexdigest(),
        n=len(rows),
        edges=z,
        total=t,
        whole=v,
        unobserved=v - t,
        extra=residual,
        classes=dict(Counter(v[2] for v in cells.values())),
    )
    save(folder / "sap/extent.json", summary)
    print(summary)


if __name__ == "__main__":
    main()
