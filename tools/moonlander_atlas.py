"""Compare AN06B002 in two specimens without inserting neurons across specimens.

Use only partners of the annotated Moonlander cells. The wide BANC file is
filtered by record batch. Release data contain no inferred homolog edges.
"""

import argparse
import csv
import hashlib
import json
import os
from collections import Counter
from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.feather as ft
from pyarrow import ipc

repo = Path(__file__).resolve().parents[1]
banc = Path(os.environ.get("CYBER_BANC", repo.parent / "banc/888"))
male = repo / "native_fly/graph"
a_file = repo / "doomfly/connectome_data/malecns_v1/annotations.feather"
m_file = banc / "banc_888_meta.feather"
e_file = banc / "banc_888_edgelist_simple_v3.feather"
nt_file = banc / "banc_888_neurotransmitter_prediction_v2.csv"


def sha(p):
    with p.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def table(p, names):
    return ft.read_table(p, columns=names.split(), memory_map=True, use_threads=False)


def typed(tab, label):
    return tab.filter(pc.equal(tab[label], "AN06B002"))


def totals(counts):
    return dict(sorted(counts.items(), key=lambda r: (-r[1], r[0])))


def profile(group, pairs, lookup):
    join = {v: i for i, v in enumerate(group)}
    rows = []
    for rid in group:
        inputs = Counter()
        sources = Counter()
        local = Counter()
        targets = Counter()
        out = Counter()
        intra = Counter()
        for (i, j), n in pairs.items():
            if i == j:
                continue
            if j == rid:
                t, region, sc = lookup(i)
                inputs[t] += n
                sources[sc] += n
                if sc in (
                    "sensory",
                    "vnc_sensory",
                    "sensory_ascending",
                    "sensory_neuron",
                ):
                    local[region] += n
            if i == rid:
                t, _, sc = lookup(j)
                targets[t] += n
                out[sc] += n
                if j in join:
                    intra[str(j)] += n
        rows.append(
            {
                "id": rid,
                "in": sum(inputs.values()),
                "out": sum(targets.values()),
                "sourceClass": totals(sources),
                "sensoryRegions": totals(local),
                "targetClass": totals(out),
                "firstInputTypes": list(totals(inputs).items())[:15],
                "firstTargetTypes": list(totals(targets).items())[:15],
                "landing": {k: targets[k] for k in ["DNp07", "DNp10"]},
                "withinType": totals(intra),
            }
        )
    return rows


def bdata():
    m = table(
        m_file,
        "banc_888_id side neuromere super_class cell_type malecns_cell_type malecns_match malecns_nblast_match",
    )
    group = sorted(
        typed(m, "cell_type").to_pylist(), key=lambda v: (v["neuromere"], v["side"])
    )
    ids = [r["banc_888_id"] for r in group]
    assert len(set(ids)) == len(ids) == 6
    with nt_file.open() as f:
        hits = {r["root_id"]: r for r in csv.DictReader(f) if r["root_id"] in ids}
    for r in group:
        v = hits[r["banc_888_id"]]
        r["predicted"] = v["neurotransmitter_predicted"]
        r["score"] = float(v["neurotransmitter_score"])
    pairs = {}
    with pa.memory_map(str(e_file)) as src:
        z = ipc.open_file(src)
        uu = pa.array(ids, type=z.schema.field("pre").type)
        for k in range(z.num_record_batches):
            a = z.get_batch(k).select(["pre", "post", "count"])
            a = a.filter(
                pc.or_(
                    pc.is_in(a["pre"], value_set=uu), pc.is_in(a["post"], value_set=uu)
                )
            )
            for i, j, n in zip(
                *(a[u].to_pylist() for u in ("pre", "post", "count")), strict=True
            ):
                assert n > 0 and (i, j) not in pairs
                pairs[i, j] = n
    keys = {v for k in pairs for v in k}
    selected = m.filter(pc.is_in(m["banc_888_id"], value_set=pa.array(sorted(keys))))
    md = {r["banc_888_id"]: r for r in selected.to_pylist()}

    def identify(i):
        r = md.get(i, {})
        return (
            r.get("cell_type") or "?",
            r.get("neuromere") or "?",
            r.get("super_class") or "?",
        )

    return group, pairs, profile(ids, pairs, identify)


def mdata(extra):
    a = table(
        a_file, "bodyId type instance somaSide somaNeuromere mancBodyid mancType status"
    )
    prim = typed(a, "type").to_pylist()
    labeled = sorted(prim, key=lambda x: (x["somaNeuromere"], x["somaSide"]))
    assert len(labeled) == 5
    ids = {x["bodyId"] for x in labeled}
    unidentified = a.filter(
        pc.is_in(a["bodyId"], value_set=pa.array(sorted(extra - ids)))
    ).to_pylist()
    meta = a.select(["bodyId", "type", "somaNeuromere"]).filter(
        pc.equal(a["status"], "Traced")
    )
    by = {r["bodyId"]: r for r in meta.to_pylist()}
    with (male / "nodes.csv").open() as f:
        reg = list(csv.DictReader(f))
    body = [int(r["bodyId"]) for r in reg]
    index = {x: k for k, x in enumerate(body)}
    ptr, post, count = [
        np.load(male / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
    ]
    u = {index[x] for x in ids}
    sign = np.fromfile(repo / "fly-brain/public/data/ntsign.bin", dtype="<f4")
    flags = np.zeros(len(body), dtype=bool)
    flags[list(u)] = True
    pairs = {}
    for start in range(0, len(post), 500000):
        hits = np.flatnonzero(flags[post[start : start + 500000]]) + start
        pre = np.searchsorted(ptr, hits, side="right") - 1
        for i, k in zip(pre, hits, strict=True):
            pairs[body[i], body[post[k]]] = int(count[k])
    for i in u:
        for k in range(int(ptr[i]), int(ptr[i + 1])):
            pairs[body[i], body[post[k]]] = int(count[k])
    for r in labeled:
        r["sign"] = float(sign[index[r["bodyId"]]])

    def identify(i):
        v = reg[index[i]]
        return (
            v["type"] or "?",
            by.get(i, {}).get("somaNeuromere") or "?",
            v["superclass"] or "?",
        )

    motor = json.loads((repo / "motor/projections.json").read_bytes())
    tracked = Counter()
    collected = set()
    for k in [
        "motor/projections",
        "thirst_circuit/wing_power",
        "thirst_circuit/landing_inputs",
        "thirst_circuit/engagement",
    ]:
        d = json.loads((repo / (k + ".json")).read_bytes())
        assert set(d["groups"]["moon"]) <= set(motor["groups"]["moon"])
        for leg, v in d["edges"].items():
            if "moon" not in leg:
                continue
            src, dst = leg.split(">")
            for off in range(0, len(v), 3):
                j, i, n = v[off : off + 3]
                key = body[d["groups"][src][i]], body[d["groups"][dst][j]]
                assert pairs[key] == n and key not in collected, (key, k, leg)
                tracked[leg] += n
                collected.add(key)
    for filename, label in [("ttm_inputs", "moon>in13"), ("psi_inputs", "moon")]:
        d = json.loads((repo / f"thirst_circuit/{filename}.json").read_bytes())
        terms = d["targets"]["in13"] if filename == "ttm_inputs" else d["targets"]
        for i, j, n, sign_, idx, uid, nt in d["edges"][label]:
            key = uid, terms[j]["body"]
            assert body[idx] == uid and motor["groups"]["moon"][i] == idx
            assert key not in collected and pairs[key] == n
            collected.add(key)
            tracked[label if label != "moon" else "moon>psi"] += n
    # axillary_probe is an isolated diagnostic. It reads a subset of
    # already owned interneurons too. Do not count its contacts twice.
    probe = json.loads((repo / "thirst_circuit/axillary.json").read_bytes())
    values = probe["edges"]["moon>pre"]
    overlap = Counter()
    for off in range(0, len(values), 3):
        j, i, n = values[off : off + 3]
        key = body[probe["groups"]["moon"][i]], body[probe["groups"]["pre"][j]]
        assert pairs[key] == n
        overlap["shared" if key in collected else "probeOnly"] += n
    group = [r["bodyId"] for r in labeled]
    omitted = Counter()
    for (i, j), n in pairs.items():
        if i in ids and (i, j) not in collected and i != j:
            omitted[identify(j)[0]] += n
    return (
        labeled,
        pairs,
        profile(group, pairs, identify),
        unidentified,
        totals(tracked),
        totals(overlap),
        list(totals(omitted).items())[:22],
    )


def collect():
    b, bp, br = bdata()
    m, mp, mr, other, active, overlap, unassigned = mdata(
        {int(y["malecns_nblast_match"]) for y in b if y["malecns_nblast_match"]}
    )
    for y in b:
        if y["malecns_match"] is None:
            continue
        (z,) = [c for c in m if str(c["bodyId"]) == str(y["malecns_match"])]
        assert (
            y["side"][0].upper() == z["somaSide"]
            and y["neuromere"] == z["somaNeuromere"]
        )
    return {
        "source": {
            p.name: sha(p)
            for p in [
                a_file,
                m_file,
                e_file,
                nt_file,
                male / "nodes.csv",
                male / "ptr.npy",
                male / "post.npy",
                male / "counts.npy",
            ]
        },
        "scope": "Input and output contacts are within each specimen only; no imputation. Table values describe the supplied edge lists; thresholds and tracing completeness can differ. Unassigned is relative to the six active pathway tables.",
        "banc888": {
            "cells": b,
            "pairs": len(bp),
            "minimumContact": min(bp.values()),
            "profiles": br,
        },
        "male1": {
            "cells": m,
            "pairs": len(mp),
            "minimumContact": min(mp.values()),
            "profiles": mr,
            "unconfirmedMorphologicalMatches": other,
            "registered": active,
            "axillaryProbe": overlap,
            "otherOutputTypes": unassigned,
        },
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    opts = parser.parse_args()
    result = collect()
    path = repo / "results/audit/moonlander_atlas.json"
    text = json.dumps(result, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
    if opts.check:
        assert path.read_text() == text
    else:
        path.write_text(text)
    for k in ("banc888", "male1"):
        print(k, result[k]["pairs"])
        for q in result[k]["profiles"]:
            print(
                q["id"], q["in"], q["out"], q["landing"], sum(q["withinType"].values())
            )
    print(result["male1"]["registered"])
