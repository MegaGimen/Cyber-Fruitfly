"""An abdominal block from the published MANC identities, not adult brain IDs.
Run with v1.0 neuron properties, traced connectivity and MaleCNS annotations.
The matched MaleCNS cells form a separate sensitivity analysis.
"""
from pathlib import Path
import json, hashlib, sys, csv
import pyarrow as pa
import pyarrow.ipc as ipc
import numpy as np
from collections import Counter, defaultdict

here = Path(__file__).resolve().parent
root = here.parent


def source(path):
    for base in [root, root.parent]:
        p = base / path
        if p.is_file():
            return p
    raise FileNotFoundError(path)


def hash_file(p):
    with open(p, "rb") as fd:
        return hashlib.file_digest(fd, "sha256").hexdigest()


def rows(p, fields):
    with pa.memory_map(str(p), "r") as data:
        batch = ipc.open_file(data)
        for i in range(batch.num_record_batches):
            yield from batch.get_batch(i).select(fields.split()).to_pylist()


meta = source("connectome-fly-closedloop/neuron-properties.feather")
graph = source("vnc-connectome/downloads/traced-connections.csv")
sources = {p.name: hash_file(p) for p in [meta, graph]}
assert (
    sources["neuron-properties.feather"]
    == "0c4476528906bb0a20e05e1f01e83fc2e5a582761536171ede5463669ca0b891"
)
assert (
    sources["traced-connections.csv"]
    == "4553191e8fd0a198e3588e188b649b7cb39b0550e35d6a11d63b0cd7d8145fda"
)
# Gautham et al. 2024, Extended Data Figs 8a,b and 12a,c.
crz = [11828, 13190, 14161, 16132]
cdn = [14640, 34562, 16090, 18039, 101455, 16410, 101860]
props = {
    x["bodyId"]: x
    for x in rows(
        meta,
        "bodyId group predictedNt ntGabaProb ntAcetylcholineProb ntGlutamateProb class somaNeuromere exitNerve",
    )
}
assert all(props[i]["predictedNt"] == "gaba" for i in cdn)
assert all(props[i]["predictedNt"] == "acetylcholine" for i in crz)
keep = set(crz + cdn)
keys = {str(i) for i in keep}
contacts = defaultdict(Counter)
with open(graph) as f:
    assert f.readline().strip() == "bodyId_pre,bodyId_post,weight"
    for line in f:
        u, v, w = line.split(",")
        if u in keys or v in keys:
            contacts[int(u)][int(v)] += int(w)


# Candidate efferents must travel through the bilateral abdominal trunk
# and receive input from each of the four cells. Keep every such cell.
def terminal(r):
    return "AbNT" in (r["exitNerve"] or "")


duct = [
    i
    for i, r in props.items()
    if r["class"] == "efferent neuron"
    and "AbNT_L" in (r["exitNerve"] or "")
    and "AbNT_R" in r["exitNerve"]
    and all(contacts[j][i] for j in crz)
]
# Motor candidates on either side. Do not select by response in the assay.
motor = [
    i
    for i, r in props.items()
    if r["class"] == "motor neuron" and terminal(r) and any(contacts[j][i] for j in cdn)
]
drive = [
    i
    for i, v in contacts.items()
    if props[i]["class"] == "descending neuron" and any(v[j] for j in cdn)
]
groups = dict(
    crz=crz, cdn=cdn, duct=sorted(duct), motor=sorted(motor), drive=sorted(drive)
)
print({k: len(g) for k, g in groups.items()})
all_ids = set(i for group in groups.values() for i in group)
mcns = root / "doomfly/connectome_data/malecns_v1"
matches = defaultdict(list)
for n in rows(
    mcns / "annotations.feather",
    "status bodyId type mancBodyid somaNeuromere exitNerve",
):
    if n["status"] == "Traced" and n["mancBodyid"] in all_ids:
        key = int(n["mancBodyid"])
        matches[key].append(
            [n["bodyId"], n["type"], n["somaNeuromere"], n["exitNerve"]]
        )
# Ambiguous homologs are shown separately and never expanded into
# duplicated postsynaptic currents. No change to the primary MANC path.
alt = {k: v[0] for k, v in matches.items() if len(v) == 1}
unresolved = {k: matches.get(k, []) for k in sorted(all_ids) if k not in alt}
assert set(keep) <= set(alt)
print("unresolved", unresolved)
nt = mcns / "neurotransmitters.feather"
reverse = {v[0]: k for k, v in alt.items()}
for r in rows(nt, "body consensus_nt predicted_nt predicted_nt_confidence"):
    if r["body"] in reverse:
        alt[reverse[r["body"]]].extend(
            [r["consensus_nt"], r["predicted_nt"], r["predicted_nt_confidence"]]
        )
graph2 = root / "native_fly/graph"
ptr, to, n = [
    np.load(graph2 / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
]
index = {
    int(x["bodyId"]): i
    for i, x in enumerate(csv.DictReader(open(graph2 / "nodes.csv")))
    if int(x["bodyId"]) in reverse
}
indices = {k: index[v[0]] for k, v in alt.items()}
print("mapped", len(alt), "of", len(all_ids), "duct:", groups["duct"])


def entry(k):
    a = props[k]
    return [
        a["somaNeuromere"],
        a["class"],
        a["exitNerve"],
        a["predictedNt"],
        a["ntAcetylcholineProb"],
        a["ntGabaProb"],
        a["ntGlutamateProb"],
    ]


edges = {}
paired = {}
for name in [
    "crz>crz",
    "crz>duct",
    "crz>cdn",
    "cdn>crz",
    "cdn>cdn",
    "cdn>motor",
    "drive>cdn",
]:
    a, b = map(groups.get, name.split(">"))
    x = []
    y = []
    for i, src in enumerate(a):
        for j, dst in enumerate(b):
            z = contacts[src][dst]
            if z:
                x.extend([j, i, z])
            if src in indices and dst in indices:
                u, v = indices[src], indices[dst]
                s = slice(ptr[u], ptr[u + 1])
                z = int(n[s][to[s] == v].sum())
                if z:
                    y.extend([j, i, z])
    edges[name] = x
    paired[name] = y
    print(name, len(x) // 3, sum(x[2::3]), len(y) // 3, sum(y[2::3]))
payload = dict(
    source="MANC v1.0 Traced",
    figures="10.1038/s41586-024-07749-7, Extended Data 8 and 12",
    sha=sources,
    groups=groups,
    nodes={k: entry(k) for k in sorted(all_ids)},
    edges=edges,
    unresolved=unresolved,
    matchedMaleCNS=alt,
    matchedEdges=paired,
)
path = here / "abdominal.json"
raw = json.dumps(payload, separators=(",", ":"), allow_nan=False) + "\n"
if "--check" in sys.argv:
    assert raw == path.read_text()
else:
    path.write_text(raw)
