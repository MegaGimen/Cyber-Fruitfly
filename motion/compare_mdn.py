"""Compare chemical outputs using the explicit MaleCNS-to-MANC body table."""
from pathlib import Path
from collections import Counter, defaultdict
import csv, hashlib, sys, json
import pyarrow as pa
import pyarrow.ipc as ipc
import numpy as np

here = Path(__file__).resolve().parent
root = here.parent


def locate(name):
    for prefix in (root, root.parent):
        p = prefix / name
        if p.is_file():
            return p
    raise FileNotFoundError(name)


def selected(src, fields):
    with pa.memory_map(str(src), "r") as f:
        schema = ipc.open_file(f).schema
        indexes = [schema.get_field_index(k) for k in fields.split()]
        assert min(indexes) >= 0
        g = ipc.open_file(
            f, options=ipc.IpcReadOptions(included_fields=indexes, use_threads=False)
        )
        for i in range(g.num_record_batches):
            cols = g.get_batch(i).to_pydict()
            for r, j in enumerate(cols["bodyId"]):
                if cols["type"][r] in ("MDN", "IN12B003", "LBL40") or j in wanted:
                    yield {k: v[r] for k, v in cols.items()}


def digest(q):
    with q.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


mc = locate("doomfly/connectome_data/malecns_v1/annotations.feather")
vnc = locate("connectome-fly-closedloop/neuron-properties.feather")
traced = locate("vnc-connectome/downloads/traced-connections.csv")
files = {q.name: digest(q) for q in (mc, vnc, traced)}
assert (
    files[vnc.name]
    == "0c4476528906bb0a20e05e1f01e83fc2e5a582761536171ede5463669ca0b891"
)
assert (
    files[traced.name]
    == "4553191e8fd0a198e3588e188b649b7cb39b0550e35d6a11d63b0cd7d8145fda"
)
wanted = set()
ids = {
    v["bodyId"]: v
    for v in selected(mc, "bodyId somaNeuromere somaSide rootSide type mancBodyid")
    if v["type"] == "MDN" or v["somaNeuromere"] == "T3"
}
assert Counter(r["type"] for r in ids.values()) == {"MDN": 4, "IN12B003": 2, "LBL40": 2}
wanted = {int(x["mancBodyid"]) for x in ids.values()}
assert len(wanted) == len(ids)
other = {
    v["bodyId"]: v
    for v in selected(vnc, "bodyId somaNeuromere somaSide rootSide type instance")
    if v["bodyId"] in wanted
}
assert set(other) == wanted
matched = {n: int(x["mancBodyid"]) for n, x in ids.items()}
mdn = sorted(i for i in ids if ids[i]["type"] == "MDN")
old = {matched[i] for i in mdn}
edges = defaultdict(Counter)
with traced.open() as f:
    next(f)
    for line in f:
        pre, post, count = line.split(",")
        i = int(pre)
        if i in old:
            edges[i][int(post)] += int(count)
graph = root / "native_fly/graph"
ptr, to, w = [
    np.load(graph / (s + ".npy"), mmap_mode="r") for s in ("ptr", "post", "counts")
]
keys = []
with (graph / "nodes.csv").open() as f:
    for row in csv.DictReader(f):
        keys.append(int(row["bodyId"]))
reference = defaultdict(Counter)
for i in mdn:
    j = keys.index(i)
    for k in range(ptr[j], ptr[j + 1]):
        reference[i][keys[to[k]]] += int(w[k])


def overlap(e):
    out = []
    for cutoff in (1, 2, 3, 4, 5, 10, 20):
        hits = Counter()
        for v in e.values():
            for i, m in v.items():
                if m >= cutoff:
                    hits[i] += 1
        counts = [sum(x == k for x in hits.values()) for k in range(1, 5)]
        out.append(
            dict(
                threshold=cutoff,
                total=len(hits),
                receiving=counts,
                fraction=counts[3] / len(hits),
            )
        )
    return out


pairs = []
sums = Counter()
for n in mdn:
    for x in sorted(set(ids) - set(mdn)):
        aa = reference[n][x]
        bb = edges[matched[n]][matched[x]]
        sums["new"] += aa
        sums["old"] += bb
        sums["agree"] += int(bool(aa) == bool(bb))
        pairs.append(
            dict(
                source=n,
                target=x,
                contacts=aa,
                sourceMANC=matched[n],
                targetMANC=matched[x],
                mancContacts=bb,
            )
        )
doc = {
    "source": files,
    "mcns": list(ids.values()),
    "manc": list(other.values()),
    "pairs": pairs,
    "allMANC": overlap(edges),
    "allMaleCNS": overlap(reference),
}
f = here / "mdn-matches.json"
text = json.dumps(doc, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
if "--check" in sys.argv:
    assert text == f.read_text()
else:
    f.write_text(text)
print("MCNS / MANC", sums, len(pairs), "pairs")
print(
    "Overlap per threshold",
    [(x["threshold"], x["total"], x["receiving"][-1]) for x in doc["allMANC"]],
)
