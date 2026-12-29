"""Trace the two registered mechanosensory fields to existing oral cells, once."""

import argparse
import csv
import json
from collections import Counter

import numpy as np
from measure_per_relays import base, graph, load, owners


def make():
    neurons = owners()
    mapped = {n["idx"]: j for j, n in enumerate(neurons)}
    organ = load("motor/oral.json")
    old = load("thirst_circuit/restraint.json")["organ"]
    with (graph / "nodes.csv").open() as f:
        meta = list(csv.DictReader(f))

    def identity(k):
        return int(meta[k]["bodyId"]), meta[k]["type"]

    present = {}
    for group, projections in old.items():
        for src, body, dst, n, sign in projections:
            i = organ["groups"][group][src]
            assert body == identity(i)[0] and sign == 1
            present[i, neurons[dst]["idx"]] = n
    raw = organ["edges"]["bristle>spread"]
    for p in range(0, len(raw), 3):
        t, l, n = raw[p : p + 3]
        i = organ["groups"]["bristle"][l]
        j = organ["groups"]["spread"][t]
        if j in mapped:
            assert (i, j) not in present and identity(j)[1] == "MN7"
            present[i, j] = n
    ptr, post, cnt = [
        np.load(graph / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
    ]
    counts = np.zeros(len(meta), dtype=np.int64)
    for k in range(0, len(post), 500000):
        counts += np.bincount(
            post[k : k + 500000], weights=cnt[k : k + 500000], minlength=len(meta)
        ).astype("int64")
    linked = {}
    blocks = {}
    old_counts = {}
    excluded = {}
    statistics = {}
    terminals = {}
    for key in ("bristle", "pharynx"):
        rows = []
        previously = Counter()
        skipped = Counter()
        kept = Counter()
        out = []
        for slot, k in enumerate(organ["groups"][key]):
            body, t, side, sign, *_ = organ["cells"][str(k)]
            assert identity(k) == (body, t) and sign == 1 and k not in mapped
            out.append([k, body, t, side - 1, sign])
            for edge in range(ptr[k], ptr[k + 1]):
                j = int(post[edge])
                if j not in mapped:
                    continue
                i = mapped[j]
                dst = neurons[i]
                name = dst["type"]
                assert identity(j) == (dst["bodyId"], name)
                amount = int(cnt[edge])
                if (k, j) in present:
                    assert present.pop((k, j)) == amount
                    previously[name] += amount
                    continue
                if "oral" not in dst["mods"] or not name.startswith(
                    ("GNG", "DNge", "MN", "ANXXX", "PRW")
                ):
                    skipped[name] += amount
                    continue
                # Receptor and endocrine states are written by their
                # established sensory drivers and never receive a second drive.
                if name == "PRW004":
                    skipped[name] += amount
                    continue
                kept[name] += amount
                rows.append([slot, i, amount])
                if i not in linked:
                    aut = post[ptr[j] : ptr[j + 1]] == j
                    total = int(counts[j]) - int(cnt[ptr[j] : ptr[j + 1]][aut].sum())
                    linked[i] = [i, dst["bodyId"], total]
        blocks[key] = rows
        terminals[key] = out
        old_counts[key] = dict(sorted(previously.items()))
        statistics[key] = dict(sorted(kept.items()))
        excluded[key] = dict(sorted(skipped.items()))
        assert len(rows) == len({(i, j) for i, j, _ in rows})
    assert not present
    return {
        "source": "MaleCNS v1, registered BM_Taste and aPhM projections into local oral cells only",
        "size": len(neurons),
        "sources": terminals,
        "registered": old_counts,
        "excluded": excluded,
        "newContacts": statistics,
        "loads": sorted(linked.values()),
        "rows": blocks,
    }


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--check", action="store_true")
    values = make()
    result = json.dumps(values, ensure_ascii=False, separators=(",", ":")) + "\n"
    target = base / "thirst_circuit/mouth_touch.json"
    if args.parse_args().check:
        assert target.read_text() == result
    else:
        target.write_text(result)
    print("Recipients", len(values["loads"]))
    for k, q in values["rows"].items():
        print(
            k,
            "pairs",
            len(q),
            "contacts",
            sum(w for _, _, w in q),
            "previous",
            values["registered"][k],
            "excluded",
            values["excluded"][k],
        )
