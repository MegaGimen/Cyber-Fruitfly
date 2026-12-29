"""Independent membrane-area estimates for the mouth circuit in MaleCNS v1.

The set is fixed by anatomical annotation, existing cells and projections.
No measurements of simulated firing, movement or ingestion are read here.
"""

import argparse
import csv
import json
import math
import shutil

import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.feather as ft
import requests
from calibre_measure import surface
from calibre_source import base, download, load, uri

graph = base / "native_fly/graph"
result = base / "results/audit/per_surface.json"


def owners():
    out = []
    for name in (
        "circuit",
        "afferents",
        "segmental_taste",
        "dendrite",
        "state_relays",
        "taste_feedback",
        "oral_returns",
        "restraint",
        "oral_motifs",
    ):
        file = load("thirst_circuit/" + name + ".json")
        model = file.get("unified", file.get("convergence", file))
        assert model.get("base", 0) == len(out)
        out.extend(model["nodes"])
    assert len({n["bodyId"] for n in out}) == len(out)
    return out


def select():
    with (graph / "nodes.csv").open() as stream:
        records = list(csv.DictReader(stream))
    by_body = {int(v["bodyId"]): i for i, v in enumerate(records)}
    oral = {n["idx"] for n in owners() if "oral" in n["mods"]}
    ann = ft.read_table(
        base / "doomfly/connectome_data/malecns_v1/annotations.feather",
        columns=[
            "bodyId",
            "type",
            "synonyms",
            "status",
            "rootSide",
            "somaSide",
            "flywireType",
        ],
        use_threads=False,
    )
    # Dandelion belongs to the existing wing circuit. Record its exclusion
    # rather than create a second membrane for the same ascender.
    by_shiu = pc.match_substring_regex(ann["synonyms"], "^Shiu 2022: ")
    rows = ann.filter(pc.and_(pc.equal(ann["status"], "Traced"), by_shiu))
    named = {
        by_body[r["bodyId"]]: r for r in rows.to_pylist() if r["type"] != "AN13B002"
    }
    extra = {
        "GNG015",
        "GNG017",
        "GNG472",
        "GNG228",
        "GNG054",
        "GNG143",
        "ANXXX462b",
        "MN4a",
        "MN4b",
        "MN6",
        "MN7",
        "MN8",
        "MN9",
    }
    chosen = set(named)
    for i, row in enumerate(records):
        if row["type"] in extra and (i in oral or row["type"] == "MN8"):
            chosen.add(i)
    ptr, post, count = [
        np.load(graph / (name + ".npy"), mmap_mode="r")
        for name in ("ptr", "post", "counts")
    ]

    def outgoing(group):
        return {int(j) for i in group for j in post[ptr[i] : ptr[i + 1]]}

    sensory = {i for i in oral if records[i]["type"] in ("LB3a", "LB3b", "LB3c")}
    # One intervening identified SEZ cell. Membership is computed before
    # the update, so this never expands recursively into the whole graph.
    second = {
        j for j in outgoing(sensory) & oral if records[j]["type"].startswith("GNG")
    }
    chosen.update({j for j in second if outgoing([j]) & chosen})
    group = {int(records[i]["bodyId"]) for i in chosen}
    annotated = ann.filter(pc.is_in(ann["bodyId"], value_set=pa.array(sorted(group))))
    annotation = {by_body[r["bodyId"]]: r for r in annotated.to_pylist()}
    assert set(annotation) == chosen
    counts = np.zeros(len(records), dtype=np.int64)
    for k in range(0, len(post), 500000):
        end = k + 500000
        counts += np.bincount(
            post[k:end], weights=count[k:end], minlength=len(records)
        ).astype("int64")
    for i in chosen:
        same = post[ptr[i] : ptr[i + 1]] == i
        counts[i] -= int(count[ptr[i] : ptr[i + 1]][same].sum())
    panel = []
    for i in sorted(chosen):
        v = annotation[i]
        assert (
            v["status"] == "Traced"
            and v["type"] == records[i]["type"]
            and counts[i] > 0
        )
        panel.append(
            {
                "idx": i,
                "bodyId": v["bodyId"],
                "type": v["type"],
                "alias": v["synonyms"],
                "fw": v["flywireType"],
                "side": v["somaSide"] or v["rootSide"],
                "inputs": int(counts[i]),
                "second": i in second,
                "shiu": i in named,
            }
        )
    return panel


def measure(panel, local):
    ref = load("results/unified/contact/calibration.json")
    beta = ref["beta"]
    area = [q["size"] for q in ref["reference"].values()]
    lo, hi = min(area), max(area)
    print("Skeletons", len(panel), "scale", beta, "area support", lo, hi, flush=True)
    with requests.Session() as client:
        for j, n in enumerate(panel):
            body = n["bodyId"]
            if not local:
                assert shutil.disk_usage(base).free > 360 * 1024 * 1024
                if not download(client, body, True):
                    raise ValueError("No high-resolution SWC for " + str(body))
            a, length, count, roots, sha = surface(body, True)
            assert math.isfinite(a) and a > 0
            n.update(
                areaUM2=a,
                inRange=lo <= a <= hi,
                unitEPSPMV=round(beta / a, 10),
                lengthUM=length,
                vertices=count,
                components=roots,
                sha256=sha,
            )
            print(j + 1, n["type"], body, a, n["inputs"], flush=True)
    return {
        "source": uri("BODY_ID", True),
        "calibration": "results/unified/contact/calibration.json",
        "scope": "Local cells only. Cholinergic unit EPSP based on adult PN to LH data. Values outside area support and application to other connections are extrapolations.",
        "beta": beta,
        "areaSupportUM2": [lo, hi],
        "cells": panel,
    }


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--check", action="store_true")
    p.add_argument("--offline", action="store_true")
    p.add_argument("--list", action="store_true")
    args = p.parse_args()
    panel = select()
    if args.list:
        print(len(panel), sorted({v["type"] for v in panel}))
    else:
        rec = measure(panel, args.offline)
        body = json.dumps(rec, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
        if args.check:
            assert result.read_text() == body
        else:
            partial = result.with_suffix(".part")
            partial.write_text(body)
            partial.replace(result)
