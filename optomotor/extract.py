"""Extract chemical contacts in the same adult MaleCNS as the wing circuit."""
from pathlib import Path
from collections import Counter
import csv, json, sys, numpy as np

root = Path(__file__).resolve().parents[1]
g = root / "native_fly/graph"
p = root / "fly-brain/public/data"
with (g / "nodes.csv").open() as f:
    rows = [(int(r["bodyId"]), r["type"]) for r in csv.DictReader(f)]
side = np.fromfile(
    p / "neurons.bin", dtype="u1", offset=8 + len(rows) * 32, count=len(rows)
)
sign = np.fromfile(p / "ntsign.bin", dtype="<f4")
ptr, post, count = [
    np.load(g / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
]


def ids(*k):
    return [j for j, (_, t) in enumerate(rows) if t in k]


def edges(a, b):
    local = {v: i for i, v in enumerate(b)}
    weights = []
    for i, u in enumerate(a):
        for k in range(ptr[u], ptr[u + 1]):
            v = local.get(int(post[k]))
            if v is not None:
                weights.append([i, v, int(count[k])])
    return weights


motor = json.loads((root / "motor/projections.json").read_bytes())["groups"]
groups = dict(
    motion=ids("T4a", "T5a", "T4b", "T5b"),
    optic=ids("HSE", "HSN", "HSS", "H2"),
    dn=ids("DNp15"),
    chin=motor["chin"],
    steerMN=motor["steerMN"],
)
assert [len(groups[k]) for k in ["optic", "dn"]] == [8, 2]


# All chemical one-interneuron paths from HS/H2 to DNp15 and DNp15
# to the two pre-existing motor populations. Direct edges stay separate.
def between(x, y):
    src = set(int(j) for i in x for j in post[ptr[i] : ptr[i + 1]]) - set(
        sum(groups.values(), [])
    )
    return sorted(j for j in src if edges([j], y))


groups["brain"] = between(groups["optic"], groups["dn"])
groups["cord"] = between(groups["dn"], groups["chin"] + groups["steerMN"])
links = {}
for key in [
    "motion>optic",
    "optic>optic",
    "optic>dn",
    "optic>brain",
    "brain>dn",
    "dn>cord",
    "dn>chin",
    "dn>steerMN",
    "cord>chin",
    "cord>steerMN",
]:
    x, y = key.split(">")
    links[key] = edges(groups[x], groups[y])
    print(key, len(links[key]), sum(z for i, j, z in links[key]))
cells = {
    k: [[i, *rows[i], int(side[i]), float(sign[i])] for i in ids]
    for k, ids in groups.items()
}
obj = dict(
    columns=["index", "bodyId", "type", "side", "sign"], cells=cells, links=links
)
f = Path(__file__).with_name("contacts.json")
s = json.dumps(obj, separators=(",", ":")) + "\n"
if "--check" in sys.argv:
    assert f.read_text() == s
else:
    f.write_text(s)
print(cells["optic"], cells["dn"])
