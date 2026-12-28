"""Crossings of live sensory/descending cells with the MaleCNS leg oscillator.

Keep the original oscillator matrix and the section-specific forebrain,
halting, grooming and display projections. Add only missing directed
synapses across that boundary. Group matching uses the global CSR index.
"""
from collections import Counter
from pathlib import Path
import argparse
import csv
import json
import numpy as np

parser = argparse.ArgumentParser()
parser.add_argument("--check", action="store_true")
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
raw = root / "native_fly/graph"


def read(name):
    return json.loads((root / name).read_text())


ptr, post, counts = [
    np.load(raw / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
]
polarity = np.fromfile(root / "fly-brain/public/data/ntsign.bin", dtype="<f4")
cells = [(int(q["bodyId"]), q["type"]) for q in csv.DictReader((raw / "nodes.csv").open())]
core = read("thirst_circuit/circuit.json")["unified"]
mot = read("motor/projections.json")
leg = mot["groups"]
launch = read("thirst_circuit/recruitment.json")
show = read("thirst_circuit/display.json")
groom = read("thirst_circuit/maintenance.json")
base = [n["idx"] for n in core["nodes"]]
oscillator = leg["cpg"] + leg["rhythmDN"] + leg["rhythmIN"]
assert len(oscillator) == len(mot["rhythm"]["size"]) == len(set(oscillator))
dn = [base[i] for i in core["locoLocal"]["dng100"]]
assert oscillator[:2] == dn
assert all(cells[i][1] == "DNb08" for i in oscillator[20:24])
slot = {i: k for k, i in enumerate(oscillator)}
# GNG458, DNg60 and LAL073 reach the segmental solver through the shared
# core. Source of truth for lesioning a particular anatomical projection.
owned = {
    base[i] for key in ("gng458", "dng60", "lal") for i in core["locoLocal"][key]
}
for edge in show["edges"]:
    key, target = edge.split(">")
    if target == "DNg100":
        owned.update(show["groups"][key])
for edge in groom["edges"]:
    key, target = edge.split(">")
    if target == "walk":
        owned.update(groom["groups"][key])
# Duplicates that have already been handled within the thoracic CPG are
# never projected again. Store the two exceptional touch readouts by ID.
seen = set(oscillator)
source = {}
links = []
spans = Counter()
signed = Counter()
for route, data in [
    ("brain", base), ("init", launch["local"]),
    *(("display." + k, show["groups"][k]) for k in show["local"]),
    ("brk", groom["groups"]["brk"]),
    ("mdn", leg["mdn"]), ("lbl", leg["lbl"]),
    ("cross", leg["reverseIN"]), ("tla", leg["tla"]),
]:
    for pos, i in enumerate(data):
        if i in seen:
            continue
        seen.add(i)
        lo, hi = int(ptr[i]), int(ptr[i + 1])
        for dst, n in zip(post[lo:hi].tolist(), counts[lo:hi].tolist()):
            if dst not in slot or (dst in dn and i in owned):
                continue
            # Forebrain afferents go into the six DNs. The local VNC
            # also has direct MDN/LBL and reversing interneuron contacts.
            if slot[dst] not in (0, 1, 20, 21, 22, 23) and route not in {"mdn", "lbl", "cross", "tla", "brk"}:
                continue
            source[i] = [cells[i][0], cells[i][1], float(polarity[i]), route, pos]
            links.append([i, slot[dst], n])
            spans[route] += n
            signed[route] += n * float(polarity[i])
touch = [[j, slot[i]] for j, i in enumerate(leg["touchIN"]) if i in slot]
assert not set(j for j, _ in touch).intersection(j for j, _ in launch["touch"])
assert len(links) == len({(i, j) for i, j, _ in links})
for i, k, _ in links:
    if k<2: assert i not in owned
out = dict(specimen="MaleCNS v1.0", units=[[*cells[i],i] for i in oscillator],
           sources=source, edges=links, touch=touch)
path = root / "thirst_circuit/stride.json"
body = json.dumps(out, separators=(",", ":"), allow_nan=False) + "\n"
if args.check:
    assert body == path.read_text(), path
else:
    path.write_text(body)
print(len(source), "upstream cells", len(links), "crossings", sum(spans.values()), "contacts", touch)
print("raw and signed contact counts", [(k, v, signed[k]) for k,v in spans.items()])
