"""Build compact sensory-to-muscle data from FANC and MaleCNS, without ID merging."""
from pathlib import Path
import csv
import json
import hashlib
import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
GROUPS = ("CL1", "CL2", "CL3", "CL4a", "CL4b")


def fanc():
    path = HERE / "haltere_data" / "LHS_haltere_afferent_to_wing.csv"
    assert (
        hashlib.sha256(path.read_bytes()).hexdigest()
        == "3815b5c25d7745662770b83e2e3e9874f289967a7776e41c341ef3a5ca6b2a70"
    )
    with path.open() as f:
        header, *rows = list(csv.reader(f))
    ids = [r[0].split("_")[1] for r in rows]
    assert len(set(ids)) == len(rows) == 151
    group = [r[0].split("_")[0] for r in rows]
    contacts = np.array([list(map(int, r[1:])) for r in rows])
    assert set(group) == set(GROUPS) and contacts.shape == (151, 12) and contacts.sum() == 2001
    return {
        "fields": list(GROUPS),
        "muscles": header[1:],
        "n": [group.count(k) for k in GROUPS],
        "contacts": [contacts[np.array(group) == k].sum(axis=0).tolist() for k in GROUPS],
    }


def male():
    # The FANC steering table does not include the tergopleural muscle.
    # Keep afferents and actual contact counts for both male tp1 MNs.
    g = HERE / "graph"
    table = pd.read_feather(
        ROOT / "doomfly/connectome_data/malecns_v1/annotations.feather",
        columns=["bodyId", "type", "rootSide", "somaSide", "subclass", "entryNerve"],
    )
    neurons = table.set_index("bodyId").loc[pd.read_csv(g / "nodes.csv").bodyId].reset_index()
    inputs = neurons[
        (neurons.entryNerve == "DMetaN")
        & neurons.rootSide.isin(["L", "R"])
        & neurons.subclass.isin(["haltere", "campaniform sensilla"])
    ]
    mn = neurons[neurons.type == "tp1 MN"].sort_values("somaSide")
    assert list(mn.somaSide) == ["L", "R"]
    ptr, post, weights = [np.load(g / (s + ".npy"), mmap_mode="r") for s in ["ptr", "post", "counts"]]
    links = []
    for i, r in inputs.iterrows():
        for k in range(ptr[i], ptr[i + 1]):
            j = int(post[k])
            if j in mn.index:
                links.append(
                    [int(r.bodyId), str(r.rootSide), r.type, int(neurons.bodyId[j]), int(weights[k])]
                )
    return dict(mn=mn.bodyId.tolist(), contacts=links)


if __name__ == "__main__":
    data = dict(fanc=fanc(), tp1=male())
    (HERE / "balance.json").write_text(json.dumps(data, indent=2) + "\n")
    print("FANC fibers by class", data["fanc"]["n"])
    print("MaleCNS tp1 afferents", len(data["tp1"]["contacts"]))
