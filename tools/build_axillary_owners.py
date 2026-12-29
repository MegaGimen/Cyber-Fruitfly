"""Place the historical hinge probe on existing MaleCNS membrane owners.

Full raw counts are checked without an input from the behavior or from
the external kinematic dataset. Only the previously sampled local pools
are considered.
"""

import argparse
import csv
import json
from collections import Counter
from pathlib import Path

import numpy as np

base = Path(__file__).resolve().parents[1]
raw = base / "native_fly/graph"


def data(name):
    return json.loads((base / "thirst_circuit" / f"{name}.json").read_text())


def rows(db):
    pairs = {}
    for line, table in db["edges"].items():
        a, b = line.split(">")
        for k in range(0, len(table), 3):
            j, i, n = table[k : k + 3]
            key = (db["groups"][a][i], db["groups"][b][j])
            assert key not in pairs
            pairs[key] = (n, line, i, j)
    return pairs


def build():
    a = data("axillary")
    l = data("landing_inputs")
    w = data("wing_afferents")
    old = rows(a)
    registered = rows(l)
    assert len(old) == 12325 and sum(x[0] for x in old.values()) == 83642
    with (raw / "nodes.csv").open() as f:
        meta = list(csv.DictReader(f))
    ptr, post, count = [
        np.load(raw / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
    ]
    sign = np.fromfile(base / "fly-brain/public/data/ntsign.bin", dtype="<f4")

    def raw_out(i):
        return {int(post[k]): int(count[k]) for k in range(ptr[i], ptr[i + 1])}

    assigned = {i: (k, j) for k, v in a["groups"].items() for j, i in enumerate(v)}
    assert len(assigned) == sum(len(v) for v in a["groups"].values())
    for i, n in assigned.items():
        row = a["cells"][str(i)]
        assert (
            int(meta[i]["bodyId"]) == row[0]
            and meta[i]["type"] == row[1]
            and abs(row[3] - sign[i]) < 1e-6
        )
        for j, x in raw_out(i).items():
            if (i, j) in old:
                assert old[i, j][0] == x
    pre = a["groups"]["pre"]
    shared = [
        (j, l["groups"]["local"].index(i), i, int(meta[i]["bodyId"]))
        for j, i in enumerate(pre)
        if i in l["groups"]["local"]
    ]
    assert len(shared) == 26
    retained = {i for _, _, i, _ in shared}
    targets = {
        i: (k, j) for i, (k, j) in assigned.items() if k in ("pre", "iii1", "iii3")
    }
    private = set(targets) - retained
    assert len(private) == 216
    for group, entries in l["groups"].items():
        if group != "local":
            assert not set(targets) & set(entries), group
    repeated = Counter()
    extras = Counter()
    inbound = {}
    for (i, j), (n, label, slot, end) in old.items():
        if j not in retained:
            continue
        if (i, j) in registered:
            assert n == registered[i, j][0]
            repeated[label] += n
        else:
            inbound.setdefault(label.split(">")[0], []).append([slot, end, n])
            extras[label] += n
    assert sum(repeated.values()) == 14280 and sum(extras.values()) == 847
    # All unassigned projections from existing local/foreleg and expanded
    # wing afferents. The 26 reused cells already project to both MN pairs.
    wing = [v[0] for v in w["cells"][w["archived"] :]]
    sources = {
        "local": l["groups"]["local"],
        "vpre": l["groups"]["vpre"],
        "extraWing": wing,
    }
    direct = {}
    added = {}
    touched = set()
    for group, entries in sources.items():
        for slot, i in enumerate(entries):
            if i in retained:
                continue
            assert i not in assigned, (group, i)
            for j, n in raw_out(i).items():
                if j not in private or i == j:
                    continue
                assert (
                    (i, j) not in old
                    and (i, j) not in registered
                    and (i, j) not in touched
                )
                touched.add((i, j))
                dest, end = targets[j]
                direct.setdefault(group + ">" + dest, []).append([slot, end, n])
                added[f"{group}-{slot}"] = [
                    group,
                    slot,
                    i,
                    int(meta[i]["bodyId"]),
                    float(sign[i]),
                ]
    # Measured full fan-in of the shared cells. Preserve original load
    # with no additional current and keep signs during interference.
    total = Counter()
    for start in range(0, len(post), 500000):
        loc = (
            np.flatnonzero(np.isin(post[start : start + 500000], list(retained)))
            + start
        )
        for k, i in zip(loc, np.searchsorted(ptr, loc, side="right") - 1, strict=True):
            if i != post[k]:
                total[int(post[k])] += int(count[k])
    return {
        "source": "MaleCNS v1.0, axillary.json plus registered flight pools only",
        "shared": [list(item) + [total[item[2]]] for item in shared],
        "private": len(private),
        "previousPairs": len(old),
        "reused": dict(repeated),
        "reusedPairs": len(set(old) & set(registered)),
        "toShared": inbound,
        "sourceSlots": sorted(added.values()),
        "direct": direct,
        "extraContacts": sum(row[2] for z in direct.values() for row in z),
    }


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--check", action="store_true")
    obj = build()
    print(
        "Shared:",
        len(obj["shared"]),
        "reused",
        obj["reusedPairs"],
        "added",
        obj["extraContacts"],
    )
    out = base / "thirst_circuit/axillary_owners.json"
    txt = json.dumps(obj, separators=(",", ":")) + "\n"
    if p.parse_args().check:
        assert out.read_text() == txt
    else:
        out.write_text(txt)
