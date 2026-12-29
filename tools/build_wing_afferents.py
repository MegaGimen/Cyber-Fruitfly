"""Recover the ADMN sensilla that do not innervate the original three pools.

Use same-specimen roots throughout. Reconstruct only the already implemented
wing sensory projections, retaining all measured contacts including weak
ones. Never refit on free-flight duration, cessation, launch or landing.
"""
import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
import pyarrow.compute as pc
import pyarrow.feather as ft

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "native_fly/graph"
OUT = ROOT / "thirst_circuit/wing_afferents.json"


def load(k):
    return json.loads((ROOT / (k + ".json")).read_bytes())


def build():
    motor = load("motor/projections")
    jump = load("motor/jump-map")
    init = load("motor/initiation")
    wings = load("thirst_circuit/wing_power")
    chain = load("thirst_circuit/landing_inputs")
    arm = load("thirst_circuit/axillary")
    postural = load("thirst_circuit/ttm_inputs")
    psi = load("thirst_circuit/psi_inputs")
    annotations = ft.read_table(
        ROOT / "doomfly/connectome_data/malecns_v1/annotations.feather",
        columns=["bodyId", "type", "entryNerve", "rootSide", "status", "subclass", "superclass"],
        use_threads=False,
    )
    for key, v in [("status", "Traced"), ("entryNerve", "ADMN"), ("subclass", "campaniform sensilla")]:
        annotations = annotations.filter(pc.equal(annotations[key], v))
    meta = {
        r["bodyId"]: r
        for r in annotations.to_pylist()
        if r["superclass"] in ("vnc_sensory", "sensory_ascending")
    }
    index = {}
    with (RAW / "nodes.csv").open() as f:
        for k, r in enumerate(csv.DictReader(f)):
            ident = int(r["bodyId"])
            if ident in meta:
                assert r["type"] == meta[ident]["type"]
                index[k] = ident
    assert len(index) == len(meta)
    sel = motor["groups"]["wingCS"]
    assert all(o["groups"]["wingCS"] == sel for o in (jump, wings, chain, arm))
    added = sorted(set(index) - set(sel))
    assert len(sel) == 178 and len(added) == 40
    all_wing = sel + added
    sign = np.fromfile(ROOT / "fly-brain/public/data/ntsign.bin", dtype="<f4")
    ids = []
    for k in all_wing:
        body = index[k]
        v = meta[body]
        side = {"L": 0, "R": 1}[v["rootSide"]]
        if k in sel:
            old = motor["cells"][str(k)]
            assert old[:4] == [body, v["type"], side + 1, float(sign[k])]
        ids.append([k, body, v["type"], side, float(sign[k])])
    # AX is a separate read-only probe outside the body. Twenty-six of
    # its prespecified interneurons already run in the active circuit.
    # Never allocate these cells twice when adding terminal projections.
    sharedObserver = sorted(set(arm["groups"]["pre"]) & set(chain["groups"]["local"]))
    assert len(sharedObserver) == 26
    targets = {}
    prior = {}

    def register(name, indices):
        assert name not in targets and len(indices) == len(set(indices))
        targets[name] = indices

    for table, keys in [
        (motor, ("tect", "restrict", "steerMN", "chin")),
        (jump, ("upper",)),
        (wings, ("relay", "ifm", "drive", "boost")),
        (chain, ("local", "wingsIN", "vpre")),
    ]:
        for key in keys:
            members = table["groups"][key]
            register(key, members)
            arr = table["edges"]["wingCS>" + key]
            for p, q, n in zip(arr[::3], arr[1::3], arr[2::3], strict=True):
                edge = (sel[q], members[p])
                assert edge not in prior and n > 0, (key, edge, n, prior.get(edge))
                prior[edge] = (key, n)
    register("psi", [v["idx"] for v in psi["targets"]])
    register("in13", [v["idx"] for v in postural["targets"]["in13"]])
    for key, rows in [("psi", psi["edges"]["wingCS"]), ("in13", postural["edges"]["wingCS>in13"])]:
        for src, dst, n, _, i, body, _ in rows:
            assert i == sel[src] and index[i] == body
            pair = i, targets[key][dst]
            assert pair not in prior
            prior[pair] = key, n
    assert set(targets["upper"]) == set(init["groups"]["upper"])
    route = {}
    for bank, pool in targets.items():
        for k, i in enumerate(pool):
            if bank == "vpre" and k not in chain["fore"]:
                continue
            if bank == "psi" and i in targets["upper"]:
                continue
            assert i not in route, (i, bank, route.get(i))
            route[i] = (bank, k)
    ptr, post, counts = [np.load(RAW / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")]
    extra = defaultdict(list)
    seen = set()
    totals = defaultdict(int)
    for src, i in enumerate(all_wing):
        for row in range(int(ptr[i]), int(ptr[i + 1])):
            j = int(post[row])
            if j not in route:
                continue
            name, slot = route[j]
            n = int(counts[row])
            if i in sel:
                assert prior.get((i, j)) == (name, n), (i, j, name, n, prior.get((i, j)))
                seen.add((i, j))
                continue
            assert n > 0 and (i, j) not in prior
            assert name not in ("tect", "restrict", "steerMN"), "Original wing eligibility changed"
            extra[name] += [slot, src, n]
            totals[name] += n
    assert seen == set(prior), (len(seen), len(prior))
    assert len({x for e in extra.values() for x in e[1::3]}) == len(added)
    print(
        "prior",
        len(prior),
        sum(n for _, n in prior.values()),
        "new",
        sum(len(x) // 3 for x in extra.values()),
        sum(totals.values()),
    )
    print(dict(totals))
    return {
        "source": "MaleCNS v1",
        "archived": len(sel),
        "columns": ["global", "body", "type", "side", "polarity"],
        "cells": ids,
        "targets": {name: targets[name] for name in sorted(extra)},
        "edgeLayout": ["targetSlot", "sourceSlot", "contacts"],
        "edges": dict(sorted(extra.items())),
        "loads": dict(sorted(totals.items())),
        "priorPairs": len(prior),
        "overlapWithExternalProbe": sharedObserver,
    }


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("--check", action="store_true")
    opt = a.parse_args()
    s = json.dumps(build(), separators=(",", ":")) + "\n"
    if opt.check:
        assert OUT.read_text() == s
    else:
        OUT.write_text(s)
