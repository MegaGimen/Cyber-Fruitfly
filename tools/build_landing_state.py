"""Register only direct, same-specimen connections into two landing DN pairs.

Nothing from the simulation outcome is used here. The two alternative
cross-paths are kept in the export, not recruited as fast excitation.
"""
import argparse
import csv
import json
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parents[1]
folder = root / "native_fly/graph"


def load(k):
    return json.loads((root / (k + ".json")).read_bytes())


def build():
    motor = load("motor/projections")
    start = load("motor/initiation")
    launch = load("thirst_circuit/recruitment")
    land = motor["groups"]["land"]
    assert [motor["cells"][str(j)][1] for j in land] == ["DNp07", "DNp07", "DNp10", "DNp10"]
    assert start["groups"]["oct"] == [launch["local"][j] for j in launch["maps"]["oct"]]
    groups = {"oct": start["groups"]["oct"], **{k: motor["groups"][k] for k in ("drive", "boost")}}
    ids = land + [i for group in groups.values() for i in group]
    assert len(set(ids)) == len(ids)
    mapped = {}
    with (folder / "nodes.csv").open() as f:
        subset = set(ids)
        for k, row in enumerate(csv.DictReader(f)):
            if k in subset:
                meta = start if k in groups["oct"] else motor
                body = int(row["bodyId"])
                assert meta["cells"][str(k)][:2] == [body, row["type"]]
                mapped[k] = [body, row["type"]]
    assert len(mapped) == len(ids)
    ptr, post, n = [np.load(folder / (key + ".npy"), mmap_mode="r") for key in ("ptr", "post", "counts")]
    seen = set()
    connections = []
    controls = []
    for key, neurons in groups.items():
        for src, i in enumerate(neurons):
            for k in range(int(ptr[i]), int(ptr[i + 1])):
                j = int(post[k])
                if j not in land:
                    continue
                assert (i, j) not in seen
                seen.add((i, j))
                row = [key, src, land.index(j), int(n[k]), i, j, *mapped[i]]
                group = connections if (key == "oct") == (mapped[j][1] == "DNp07") else controls
                group.append(row)
    print("target slots", len(land), "disjoint source pairs", len(seen))
    for rows in (connections, controls):
        print(len(rows), [sum(r[3] for r in rows if r[2] == k) for k in range(4)])
    return {
        "specimen": "MaleCNS v1",
        "targets": [[j, *mapped[j]] for j in land],
        "columns": ["bank", "source", "target", "contacts", "sourceIndex", "targetIndex", "body", "type"],
        "input": connections,
        "crossed": controls,
    }


if __name__ == "__main__":
    arg = argparse.ArgumentParser(description=__doc__)
    arg.add_argument("--check", action="store_true")
    path = root / "thirst_circuit" / "landing_state.json"
    payload = json.dumps(build(), indent=2) + "\n"
    if arg.parse_args().check:
        assert payload == path.read_text()
    else:
        path.write_text(payload)
