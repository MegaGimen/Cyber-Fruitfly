"""Read the input budget of two IN17B006 cells and eight SNpp30 terminals.

New cells are limited to these two GABA interneurons and the limb receptor
samples that directly terminate there. Sample existing inhibitory sources
from their local owner. No animal or behavioral outcomes are read.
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

repo = Path(__file__).resolve().parents[1]
raw = repo / "native_fly/graph"
tables = repo / "doomfly/connectome_data/malecns_v1"
out = repo / "thirst_circuit/wing_inhibition.json"


def load(k):
    return json.loads((repo / (k + ".json")).read_bytes())


def build():
    ids = []
    types = []
    with (raw / "nodes.csv").open() as f:
        for v in csv.DictReader(f):
            ids.append(int(v["bodyId"]))
            types.append(v["type"])
    wing = load("thirst_circuit/wing_afferents")["cells"]
    thorax = load("motor/projections")
    g = thorax["groups"]
    launch = load("motor/initiation")
    base = load("thirst_circuit/landing_inputs")["groups"]
    ttm = load("thirst_circuit/ttm_inputs")
    cells = [i for i, k in enumerate(types) if k == "IN17B006"]
    terminals = [i for i, k in enumerate(types) if k == "SNpp30"]
    sites = [v[0] for v in wing]
    assert (
        {ids[i] for i in cells} == {800593, 800826}
        and len(terminals) == 8
        and set(terminals) <= set(sites)
    )
    current = {
        "relay": base["relay"],
        "local": base["local"],
        "in13": [r["idx"] for r in ttm["targets"]["in13"]],
        "inhibit": launch["groups"]["inhibit"],
        "moon": g["moon"],
    }
    for bank in [g, launch["groups"], base, load("thirst_circuit/court_inputs")["groups"], current]:
        for v in bank.values():
            assert not set(cells) & set(v)
    owners = {}
    for name, slots in current.items():
        for k, i in enumerate(slots):
            assert i not in owners
            owners[i] = [name, k]
    aff = {i: ["wing", j] for j, i in enumerate(sites)}
    for key in ("legCS", "contact"):
        for j, i in enumerate(g[key]):
            aff.setdefault(i, [key, j])
    for k, j in enumerate(cells):
        owners[j] = ["inter", k]
    names = {x: j for j, x in enumerate(ids)}
    a = ft.read_table(
        tables / "annotations.feather",
        columns=["bodyId", "superclass", "status", "rootSide", "entryNerve", "subclass"],
        use_threads=False,
    )
    a = a.filter(
        pc.and_(
            pc.equal(a["status"], "Traced"),
            pc.is_in(a["entryNerve"], value_set=pa.array(["ProLN", "MesoLN", "MetaLN"])),
        )
    )
    extra = {}
    for rec in a.to_pylist():
        if rec["superclass"] not in ("vnc_sensory", "sensory_ascending"):
            continue
        field = rec["subclass"]
        if field not in ("mechanosensory bristle", "campaniform sensilla", "leg") or rec["rootSide"] not in [
            "L",
            "R",
        ]:
            continue
        i = names[rec["bodyId"]]
        if i in aff:
            continue
        slot = 2 * ["ProLN", "MesoLN", "MetaLN"].index(rec["entryNerve"]) + int(rec["rootSide"] == "R")
        if field != "mechanosensory bristle":
            slot += 6
        extra[i] = slot
    nt = ft.read_table(
        tables / "neurotransmitters.feather", columns=["body", "consensus_nt"], use_threads=False
    )
    nt = nt.filter(pc.is_in(nt["body"], value_set=pa.array([ids[i] for i in owners])))
    transmitter = {names[r["body"]]: r["consensus_nt"] for r in nt.to_pylist()}
    assert all(transmitter[i] == "gaba" for i in cells)
    sign = np.fromfile(repo / "fly-brain/public/data/ntsign.bin", dtype="<f4")
    ptr, post, n = [np.load(raw / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")]
    loads = Counter()
    selected = set()
    foot = Counter()
    target = np.zeros(len(ids), bool)
    target[cells + terminals] = True
    inputs = []
    suppress = []
    for start in range(0, len(post), 200000):
        ix = np.flatnonzero(target[post[start : start + 200000]]) + start
        pre = np.searchsorted(ptr, ix, side="right") - 1
        for i, j, w in zip(pre.tolist(), post[ix].tolist(), n[ix].tolist(), strict=True):
            loads[j] += w
            if i == j:
                continue
            if j in cells:
                if i in aff:
                    key, k = aff[i]
                elif i in extra:
                    key, k = "foot", extra[i]
                    foot[k] += w
                else:
                    continue
                record = [key, k, cells.index(j), w, i, ids[i], float(sign[i])]
                inputs.append(record)
            elif i in owners and transmitter.get(i) == "gaba":
                key, k = owners[i]
                assert sign[i] < 0
                suppress.append([key, k, terminals.index(j), w, i, ids[i], float(sign[i])])
            else:
                continue
            assert (i, j) not in selected
            selected.add((i, j))
    assert sum(row[3] for row in suppress if row[0] == "inter") == 411
    assert sum(row[3] for row in inputs if row[0] == "legCS") == 245
    assert sum(loads[i] for i in terminals) == 11960
    assert sum(loads[i] for i in cells) == 7325
    print("IN17B006", len(inputs), sum(x[3] for x in inputs), "of 7325. Additional leg bins", dict(foot))
    print("active GABA terminals", len(suppress), sum(x[3] for x in suppress), "of 11960")
    for bank in (inputs, suppress):
        print({key: sum(x[3] for x in bank if x[0] == key) for key in sorted({x[0] for x in bank})})
    return {
        "source": "MaleCNS v1",
        "inter": [[i, ids[i], loads[i]] for i in cells],
        "terminals": [[i, ids[i], sites.index(i), loads[i]] for i in terminals],
        "layout": ["bank", "slot", "destination", "contacts", "index", "body", "polarity"],
        "inputs": inputs,
        "gaba": suppress,
    }


if __name__ == "__main__":
    arg = argparse.ArgumentParser(description=__doc__)
    arg.add_argument("--check", action="store_true")
    opts = arg.parse_args()
    data = json.dumps(build(), separators=(",", ":")) + "\n"
    if opts.check:
        assert out.read_text() == data
    else:
        out.write_text(data)
