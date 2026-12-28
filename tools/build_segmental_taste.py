"""Trace local leg sugar receptors into the shared segmental motor network.

A relay is eligible on anatomy, not on whether its sign suppresses movement.
Existing cells maintain their own membrane. Alternative peripheral assignments
describe uncertainty of sensillum-to-ID identity, not different controllers.
"""

import csv
import json
import sys
from collections import Counter
from hashlib import sha256
from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.feather as pf

root = Path(__file__).resolve().parents[1]
folder = root / "native_fly/graph"
target = root / "thirst_circuit/segmental_taste.json"


def read(name):
    return json.loads((root / (name + ".json")).read_bytes())


ptr, post, count = [
    np.load(folder / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
]
nt = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f4")


def outgoing(i):
    a, b = int(ptr[i]), int(ptr[i + 1])
    return zip(post[a:b].tolist(), count[a:b].tolist())


def core(name):
    return read("thirst_circuit/" + name)


u = core("circuit")["unified"]
add = core("afferents")
active = u["nodes"] + add["nodes"]
loc = {n["idx"]: j for j, n in enumerate(active)}
taken = set(loc)
for key in (
    "maintenance",
    "court_inputs",
    "engagement",
    "social",
    "display",
    "wing_power",
    "direction",
    "axillary",
):
    taken.update(*core(key)["groups"].values())
taken.update(core("recruitment")["local"])
for key in [
    "motor/initiation",
    "motor/grooming",
    "motor/thoracic-groom",
    "motor/periphery",
    "motor/projections",
    "reproduction/male",
]:
    taken.update(*read(key)["groups"].values())

strides = core("stride")
brake = core("maintenance")["groups"]["brk"]
rhythm = [i for body, t, i in strides["units"]]
halt = {i for i, j in loc.items() if active[j]["type"] in ("GNG458", "DNg60")}
stop = set(brake) | set(rhythm) | halt
legs = read("results/unified/palate/wiring")["legs"]
sites = {
    i: k for k in range(6) for i in legs["T" + str(1 + k // 2) + "LR"[k % 2]]["LgLG4"]
}
assert len(sites) == 43 and set(sites).isdisjoint(taken)
ascending = {i for i, j in loc.items() if active[j]["type"] == "LgAG2"}
assert len(ascending) == 11
receiver = Counter()
for i in sites:
    for j, n in outgoing(i):
        receiver[j] += n
# Direct receptor and motor contacts to this endpoint panel. Include
# previously live ascending cells even if just one synapse is present.
minimum = 20
mid = {
    j
    for j, n in receiver.items()
    if n >= minimum
    and j not in sites
    and sum(w for h, w in outgoing(j) if h in stop) >= minimum
}
# LgAG2 is stimulus driven. Preserve its separate measured input.
existing = (receiver.keys() & loc.keys()) - ascending
new = mid - loc.keys()
assert not new & taken, "Do not construct duplicate neurons"
relays = existing | new
extra = sorted(sites) + sorted(new)
slots = loc | {i: len(active) + j for j, i in enumerate(extra)}
info = {}
need = set(extra) | existing | stop
with open(folder / "nodes.csv") as f:
    for i, r in enumerate(csv.DictReader(f)):
        if i in need:
            info[i] = (int(r["bodyId"]), r["type"], r["superclass"])
assert all(info[i][1] == "LgLG4" for i in sites)
assert all(info[i][2] == "vnc_intrinsic" for i in new)
assert all(info[i][0] == active[loc[i]]["bodyId"] for i in existing)
data = pf.read_table(
    root / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns=["bodyId", "rootSide", "somaSide", "entryNerve", "flywireType"],
    memory_map=True,
    use_threads=False,
)
ann = data.filter(
    pc.is_in(data["bodyId"], value_set=pa.array([info[i][0] for i in extra]))
)
byid = {r["bodyId"]: r for r in ann.to_pylist()}
nodes = []
for i in extra:
    uid, t, kind = info[i]
    row = byid[uid]
    side = row["rootSide"] or row["somaSide"] or "U"
    out = {
        "idx": i,
        "bodyId": uid,
        "type": t,
        "side": side,
        "sign": float(nt[i]),
        "fw": row["flywireType"],
        "mods": ["oral", "legTaste"],
    }
    if i in sites:
        k = sites[i]
        assert (
            row["entryNerve"] == ("ProLN", "MesoLN", "MetaLN")[k // 2]
            and side == "LR"[k % 2]
        )
        out["leg"] = k
    nodes.append(out)
pairs = {(active[i]["idx"], active[j]["idx"]) for i, j, n in u["edges"] + add["edges"]}
pairs.update((i, rhythm[j]) for i, j, n in strides["edges"])
used = set()
edges = []
brk = []
walk = []
for i in sorted(set(sites) | ascending | relays):
    for j, n in outgoing(i):
        if i == j or (i, j) in pairs:
            continue
        if (
            i in sites
            and j in relays
            or i in ascending
            and j in new
            or i in relays
            and j in relays
            and (i in new or j in new)
            or i in new
            and j in halt
        ):
            edges.append([slots[i], slots[j], n])
        elif i in relays and j in brake:
            brk.append([slots[i], brake.index(j), n])
        elif i in relays and j in rhythm:
            walk.append([slots[i], rhythm.index(j), n])
        else:
            continue
        assert (i, j) not in used
        used.add((i, j))
assert not used & pairs

# Preserve the pre-existing T1 assignments exactly. Use the same ordinal
# scheme on T2 and T3, where only the T2 sensilla have recordings.
rates = read("results/unified/palate/rates")["sensilla"]
old_indices = [v[0] for v in read("sap/slice")["cells"]]
old_assignments = read("sap/fibers")
maps = []
for n, rows in enumerate(old_assignments):
    channel = {}
    for x, side, seg, hz in rows:
        i = old_indices[x]
        if i not in sites:
            continue
        assert sites[i] == side
        if seg in (4, 5):
            channel[i] = [seg, hz]
    for k in range(2, 6):
        pad = "T" + str(k // 2 + 1) + "LR"[k % 2]

        def order(i, n=n, pad=pad):
            return sha256(f"MCNS-T1-v1/{n}/{pad}local{i}".encode()).digest()[:4]

        positions = sorted(legs[pad]["LgLG4"], key=order)
        available = [
            v
            for v in rates
            if v["leg"] == "mid" and v["site"] != "f5v" and v["sucrose"][0] >= 5
        ]
        assert len(positions) >= len(available)
        for i, stim in zip(positions, available):
            seg = int(stim["site"][1])
            if seg in (4, 5):
                channel[i] = [seg, round(max(0, stim["net"]), 4)]
    maps.append([[slots[j], sites[j], *channel[j]] for j in sorted(channel)])
assert len(maps) == 8 and all(len(v) == 18 for v in maps)
item = {
    "base": len(active),
    "nodes": nodes,
    "minimum": minimum,
    "known": [[slots[i], info[i][0]] for i in sorted(existing)],
    "brake": brake,
    "rhythm": rhythm,
    "maps": maps,
    "edges": edges,
    "brk": brk,
    "walk": walk,
}
for name, l in [("relay", edges), ("brake", brk), ("rhythm", walk)]:
    print(name, len(l), sum(v[2] for v in l))
print("known", len(existing), "new", len(new), Counter(info[i][1] for i in new))
s = json.dumps(item, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n"
if "--check" in sys.argv:
    assert s == target.read_text()
else:
    target.write_text(s)
