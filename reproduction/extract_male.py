"""Recover DNa12 input and all direct and two-step cord paths to posterior abdominal MNs.
No outcome-based cell selection. The terminal nerve does not specify a muscle."""
from pathlib import Path
import csv, json, hashlib
import numpy as np
import pyarrow as pa
import pyarrow.ipc as ipc

here = Path(__file__).resolve().parent
root = here.parent
graph = root / "native_fly/graph"
nodes = list(csv.DictReader(open(graph / "nodes.csv")))
ptr, to, w = [
    np.load(graph / (s + ".npy"), mmap_mode="r") for s in ("ptr", "post", "counts")
]
nt = np.memmap(root / "fly-brain/public/data/ntsign.bin", mode="r", dtype="<f4")
source = ipc.open_file(
    pa.memory_map(
        str(root / "doomfly/connectome_data/malecns_v1/annotations.feather"), "r"
    )
)
target = {}
for j in range(source.num_record_batches):
    b = source.get_batch(j)
    names = ["status", "bodyId", "superclass", "somaNeuromere", "exitNerve"]
    for row in b.select(names).to_pylist():
        if (
            row["status"] == "Traced"
            and row["superclass"] == "vnc_motor"
            and row["somaNeuromere"] in ("A7", "A8", "A9", "A10")
            and row["exitNerve"] == "AbNT"
        ):
            target[int(row["bodyId"])] = row["somaNeuromere"]
groups = {}


def typed(*types):
    return [i for i, n in enumerate(nodes) if n["type"] in types]


peripheral = json.loads((root / "motor/periphery.json").read_text())
for k in ["pmp", "pip", "tn", "dpr", "vpr"]:
    groups[k] = peripheral["groups"][k]
    for i in groups[k]:
        assert int(nodes[i]["bodyId"]) == peripheral["cells"][str(i)][0]
groups["pc"] = typed("pC1_16a", "pC1_16b")
groups["an"] = typed("AN08B074", "AN08B084")
groups["engage"] = typed("aSP22")
groups["ppm"] = typed("PPM1201", "PPM1202", "PPM1203", "PPM1204", "PPM1205")
groups["lc16"] = typed("LC16")
groups["pmpd"] = typed("5-HTPMPD01")
groups["pcAll"] = peripheral["groups"]["pcSong"]
groups["motor"] = [i for i, n in enumerate(nodes) if int(n["bodyId"]) in target]


def destinations(x):
    return to[ptr[x] : ptr[x + 1]]


ends = set(groups["motor"])
out = set(int(k) for i in groups["engage"] for k in destinations(i))
groups["relay"] = sorted(
    i
    for i in out
    if nodes[i]["superclass"] == "vnc_intrinsic"
    and not ends.isdisjoint(destinations(i))
)
screen = set(int(k) for i in groups["lc16"] for k in destinations(i))
to_serotonin = set(groups["pmpd"])
groups["lcRelay"] = sorted(
    i
    for i in screen
    if nodes[i]["superclass"] == "cb_intrinsic"
    and not to_serotonin.isdisjoint(destinations(i))
)
print({k: len(g) for k, g in groups.items()})
print("lcRelay", [nodes[i]["type"] for i in groups["lcRelay"]])
cells = {}
for group in groups.values():
    for i in group:
        n = nodes[i]
        k = int(n["bodyId"])
        cells[i] = [k, n["type"], float(nt[i]), target.get(k)]
edges = {}
for key in [
    "pmp>an",
    "pip>an",
    "tn>an",
    "vpr>an",
    "dpr>an",
    "pc>engage",
    "an>engage",
    "engage>engage",
    "engage>relay",
    "relay>motor",
    "engage>motor",
    "engage>pmp",
    "engage>pip",
    "ppm>lc16",
    "lc16>pmpd",
    "pmpd>pcAll",
    "pmpd>pip",
    "pmpd>pc",
    "pcAll>ppm",
    "engage>ppm",
    "pip>ppm",
    "an>ppm",
    "lc16>lcRelay",
    "lcRelay>pmpd",
]:
    a, b = key.split(">")
    post = {k: j for j, k in enumerate(groups[b])}
    hits = []
    for col, i in enumerate(groups[a]):
        for u in range(ptr[i], ptr[i + 1]):
            if (dst := post.get(to[u])) is not None:
                hits.extend([dst, col, int(w[u])])
    edges[key] = hits
    print(key, len(hits) // 3, sum(hits[2::3]))
(here / "male.json").write_text(
    json.dumps(
        dict(
            cells=cells,
            groups=groups,
            edges=edges,
            source="MaleCNS v1.0 Traced",
            nodesSHA=hashlib.sha256((graph / "nodes.csv").read_bytes()).hexdigest(),
        ),
        separators=(",", ":"),
    )
    + "\n"
)
