"""Registered DSOG1 input to extension and ingestion motor neurons.

Pool et al. (2014) assayed E49 and MN11. DNg70 and DNg98 both have the
DSOG1 synonym in the male specimen. Identify all two-hop intermediates with
at least 20 contacts on BOTH legs, pooling DSOG1 inputs and each motor
class separately. Retain all transmitter signs including disinhibition.
"""
import argparse
import csv
import json
from collections import Counter
from hashlib import sha256
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parents[1]
raw = root / "native_fly/graph"
folder = root / "thirst_circuit"
limit = 20


def read(k):
    return json.loads((root / (k + ".json")).read_bytes())


def db(k):
    return read("thirst_circuit/" + k)


def build(path):
    assert sha256(path.read_bytes()).hexdigest() == "c6c2cc1123d538a9dd859c0ecd2f13c6ce1826a264f24627dbbd5fd1a7843d5b"
    instances = path.read_text().splitlines()
    earlier, registered = [], set()
    for key in ["circuit", "afferents", "segmental_taste", "dendrite", "state_relays", "taste_feedback", "oral_returns"]:
        d = db(key)
        part = d.get("unified", d.get("convergence", d))
        assert part.get("base", 0) == len(earlier)
        earlier.extend(part["nodes"])
        registered.update((i, j) for i, j, _ in part["edges"])
    base = len(earlier)
    loc = {v["idx"]: j for j, v in enumerate(earlier)}
    core = {i for i, j in loc.items() if set(earlier[j]["mods"]) &
            {"oral", "hygro", "endocrine", "visual_proj", "visual_relay", "visual_steer"}}
    occupied = set()
    for k in ["court_inputs", "social", "wing_power", "landing_inputs", "engagement", "display",
              "direction", "axillary", "maintenance"]:
        for key, rows in db(k)["groups"].items():
            if (k, key) in {("maintenance", "compete"), ("display", "legRelay")}:
                continue
            occupied.update(rows)
    occupied.update(db("recruitment")["local"])
    occupied.update(r[0] for r in db("frontal_network")["newCells"])
    occupied.update(r[0] for r in db("peer_inputs")["cells"])
    for k in ["motor/projections", "motor/periphery", "motor/oral", "motor/compass", "motor/initiation",
              "motor/grooming", "motor/thoracic-groom", "visceral/male", "reproduction/male"]:
        for key, rows in read(k)["groups"].items():
            if k == "motor/projections" and key in {"fdgIN", "tasteIN"}:
                continue  # Historical projection matrix only, not an active membrane.
            occupied.update(rows)
    body, name = [], []
    with (raw / "nodes.csv").open() as f:
        for row in csv.DictReader(f):
            body.append(int(row["bodyId"]))
            name.append(row["type"])
    n = len(name)
    assert len(instances) == n and all(body[i] == earlier[j]["bodyId"] for i, j in loc.items())
    ptr, post, count = [np.load(raw / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")]
    sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f4")
    with (root / "fly-brain/public/data/neurons.bin").open("rb") as f:
        assert int.from_bytes(f.read(4), "little") == n
        f.seek(8 + 30 * n)
        nt = f.read(n)

    def links(i):
        sl = slice(ptr[i], ptr[i+1])
        return zip(post[sl].tolist(), count[sl].tolist(), strict=True)

    dsog = {i for i, t in enumerate(name) if t in {"DNg70", "DNg98"}}
    ext = {i for i, t in enumerate(name) if t == "MN9"}
    empty = read("motor/oral")["groups"]["empty"]
    assert set(empty) == {i for i, t in enumerate(name) if t in {"MN11D", "MN11V"}}
    assert {body[i] for i in dsog} == {10967, 11131, 10394, 10959}
    assert all(nt[i] == 2 and sign[i] == -1 for i in dsog)
    assert len(ext) == 2 and ext <= core
    totals = Counter()
    for i in dsog:
        for j, w in links(i):
            totals[j] += w
    assert not (ext | set(empty)) & set(totals)
    paths = {}
    for key, ends in [("MN9", ext), ("MN11", set(empty))]:
        paths[key] = {i for i, n_in in totals.items()
                      if i not in dsog and n_in >= limit and sum(w for j, w in links(i) if j in ends) >= limit}
    assert (len(paths["MN9"]), len(paths["MN11"])) == (9, 2)
    relays = paths["MN9"] | paths["MN11"]
    new = (relays | dsog) - set(loc)
    assert not (relays & set(loc)) and not (new & occupied), new & occupied
    nodes = []
    for i in sorted(new):
        side = instances[i][-1:] if instances[i].endswith(("_L", "_R")) else "U"
        loc[i] = base + len(nodes)
        nodes.append({"idx": i, "bodyId": body[i], "type": name[i], "fw": name[i],
                      "side": side, "sign": float(sign[i]), "nt": nt[i], "mods": ["oral", "restraint"]})
    shared = []
    for network, key in [("maintenance", "compete"), ("display", "legRelay")]:
        vals = db(network)["groups"][key]
        for j, i in enumerate(vals):
            if i in new:
                shared.append([key, j, loc[i], body[i]])
    assert len(shared) == 3
    den = np.zeros(n, dtype=np.int64)
    for i in range(0, len(post), 200000):
        s = slice(i, i + 200000)
        den += np.bincount(post[s], weights=count[s], minlength=n).astype(np.int64)
    assert int(den.sum()) == 124025046
    # The two existing DNg70 membranes keep every original afferent. Supply
    # missing incoming contacts only to the four recording sites and relays.
    edges, hinge, pump = [], [], []
    for i in sorted(core | new):
        for j, w in links(i):
            if i == j:
                continue
            if j in (relays | dsog) and (loc[i], loc[j]) not in registered:
                edges.append([loc[i], loc[j], w])
            if i in relays and j in ext:
                hinge.append([loc[i], loc[j], w])
            if i in relays and j in empty:
                pump.append([loc[i], empty.index(j), w])
    # Male contact and pharyngeal mechanoreceptors already owned by
    # OralFeedback. No new sensory proxy, no transfer of female IDs.
    oral = read("motor/oral")
    organ = {}
    for key in ["bristle", "pharynx"]:
        table = []
        for slot, i in enumerate(oral["groups"][key]):
            assert i not in loc and oral["cells"][str(i)][0] == body[i]
            for j, n_contacts in links(i):
                if j in (dsog | relays):
                    table.append([slot, body[i], loc[j], n_contacts, float(sign[i])])
        organ[key] = table
    return {"source": "MaleCNS v1", "organ": organ, "threshold": limit, "base": base, "nodes": nodes,
            "dsog": [loc[i] for i in sorted(dsog)],
            "byTarget": {k: [loc[i] for i in sorted(v)] for k, v in paths.items()},
            "shared": shared, "edges": edges, "toExtension": hinge, "toCompression": pump,
            "counts": [[loc[i], body[i], int(den[i])] for i in sorted(dsog | ext | relays)],
            "empty": [[i, body[i], int(den[i])] for i in empty]}


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--instances", type=Path, required=True, help="stdout from tools/frontal_instances.py")
    p.add_argument("--check", action="store_true")
    args = p.parse_args()
    obj = build(args.instances)
    dest = folder / "restraint.json"
    text = json.dumps(obj, separators=(",", ":")) + "\n"
    if args.check:
        if dest.read_text() != text:
            raise SystemExit("DSOG1 changed")
    else:
        dest.write_text(text)
    print(obj["dsog"], obj["shared"])
    for k in ["edges", "toExtension", "toCompression"]:
        print(k, len(obj[k]), sum(w for i,j,w in obj[k]))
