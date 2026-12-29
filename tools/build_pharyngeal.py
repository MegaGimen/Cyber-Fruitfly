"""Build only incoming and outgoing two-edge paths from ten identified pharyngeal GRNs.
Reads the local indices in bounded chunks, never materializes an adjacency matrix.
"""
import argparse
import csv
import hashlib
import json
from collections import Counter
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq

ROOT = Path(__file__).resolve().parents[1]
SAVE = ROOT / "thirst_circuit" / "pharyngeal.json"


def read(file):
    return json.loads((ROOT / file).read_text())


def build():
    pump = read("endocrine/feeding.json")
    previous = read("visceral/female.json")

    def prior(i):
        return int(previous["cells"][str(i)][0])

    sugar = list(map(int, pump["female"]["pharynx"]))
    water = [prior(i) for i in previous["source"]]
    sensors = water + sugar
    dest = list(map(int, pump["female"]["in1"] + pump["female"]["cem"]))
    assert dest == [prior(i) for i in previous["groups"]["IN1"] + previous["groups"]["CEM"]]
    assert len(set(sensors + dest)) == len(sensors) + len(dest) == 20
    path = ROOT / "Drosophila_brain_model/Connectivity_783.parquet"
    with path.open("rb") as f:
        fingerprint = hashlib.file_digest(f, "sha256").hexdigest()
    assert fingerprint == read("results/unified/thirst/female.json")["sha256"]
    incoming = Counter()
    downstream = Counter()
    total = np.zeros(139300, dtype=np.int64)
    slots = {}
    columns = ["Presynaptic_ID", "Postsynaptic_ID", "Postsynaptic_Index", "Connectivity"]
    for batch in pq.ParquetFile(path).iter_batches(columns=columns, batch_size=60000, use_threads=False):
        pre, post, idx, n = (c.to_numpy() for c in batch.columns)
        np.add.at(total, idx, n)
        for group, view, edges in [(sensors, pre, incoming), (dest, post, downstream)]:
            keep = np.isin(view, group)
            for x, y, v, r in zip(
                pre[keep].tolist(), post[keep].tolist(), n[keep].tolist(), idx[keep].tolist(), strict=True
            ):
                assert slots.setdefault(y, r) == r and v > 0
                edges[x, y] += v
    assert all(incoming[x, y] == downstream[x, y] for x in sensors for y in dest)
    reach = {x for x, y in downstream}
    wet = {y for x, y in incoming if x in water} & reach
    sweet = {y for x, y in incoming if x in sugar} & reach
    assert wet == {prior(i) for i in previous["groups"]["bridge"]}
    owned = {int(x) for ids in pump["female"].values() for x in ids}
    assigned = set(sensors + dest)
    relay = sorted((wet | sweet) - assigned)
    assert not (set(relay) & owned)
    ids = sensors + relay + dest
    at = {v: k for k, v in enumerate(ids)}
    labels = {}
    with (ROOT / "results/neural/female.tsv").open() as f:
        for v in csv.DictReader(f, delimiter="\t"):
            i = int(v["root_id"])
            if i in at:
                labels[i] = [
                    str(i),
                    v["cell_type"] or "?",
                    v["top_nt"] or "?",
                    int(total[slots[i]]),
                    v["side"] or "?",
                ]
    assert len(labels) == len(ids)
    for j, record in previous["cells"].items():
        assert labels[int(record[0])][:4] == record and prior(int(j)) in at, (j, record)
    assert all(labels[k][2] == "acetylcholine" for k in sensors)
    # The 21 direct contacts and recurrent IN1 contacts are owned by the
    # historical pump. They are NOT added to the relay projection again.
    for k, y in enumerate(dest[:4]):
        assert [incoming[x, y] for x in sugar] == pump["contacts"]["pharynx>in1"][k]
        assert [downstream[x, y] for x in dest[:4]] == pump["contacts"]["in1>in1"][k]
    assert sum(incoming[x, y] for x in sensors for y in dest) == 21
    assert sum(incoming[x, y] for x in water for y in dest) == 0
    assert sum(incoming[x, y] for x in sugar for y in dest[4:]) == 0

    def edges(C, src, dst):
        left, right = set(src), set(dst)
        return sorted([at[x], at[y], n] for (x, y), n in C.items() if x in left and y in right)

    # Old water-mediated pathways are verified with their original integer
    # identifiers. One old relay is now an explicit presynaptic terminal.
    for key, C, source, target in [
        ("input", incoming, water, wet),
        ("toIN1", downstream, wet, dest[:4]),
        ("toCEM", downstream, wet, dest[4:]),
    ]:
        assert edges(C, source, target) == sorted(
            [at[prior(i)], at[prior(j)], n] for i, j, n in previous[key]
        )
    groups = {"water": water, "sugar": sugar, "relay": relay, "IN1": dest[:4], "CEM": dest[4:]}
    classified = {g: [at[k] for k in ii] for g, ii in groups.items()}
    paths = {
        "sensory": edges(incoming, sensors, sensors),
        "afferent": edges(incoming, sensors, relay),
        "output": edges(downstream, relay, dest),
        "inPump": edges(incoming, sugar, dest[:4]),
    }
    rows = [tuple(a[:2]) for e in paths.values() for a in e]
    assert len(rows) == len(set(rows)) and len(ids) == len(set(ids))
    shared = sorted(at[k] for k in wet & sweet if k in relay)
    checks = {
        "wetRelays": len(wet & set(relay)),
        "sweetRelays": len(sweet & set(relay)),
        "shared": shared,
        "formerWaterRelaysNowSensors": sorted(at[k] for k in wet & set(sensors)),
        "occupiedInterneurons": sorted(at[k] for k in (wet | sweet) & set(dest)),
    }
    print(
        "cells",
        len(ids),
        "relay",
        len(relay),
        "shared",
        len(shared),
        "types",
        Counter(labels[k][2] for k in relay),
    )
    for k, v in paths.items():
        print(k, len(v), sum(r[2] for r in v))
    return {
        "source": "FlyWire FAFB v783",
        "sha256": fingerprint,
        "groups": classified,
        "cells": [labels[i] for i in ids],
        **paths,
        "checks": checks,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    buf = json.dumps(build(), separators=(",", ":"), allow_nan=False) + "\n"
    if args.check:
        assert buf == SAVE.read_text()
    else:
        SAVE.write_text(buf)
