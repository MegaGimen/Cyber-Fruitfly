"""Audit the traced MaleCNS release, exporting IDs, not model weights."""
import csv, json, re, sys
from pathlib import Path
import numpy as np
import pyarrow.feather as ft

root = Path(__file__).resolve().parents[1]
folder = root / "native_fly/graph"
raw = root / "doomfly/connectome_data/malecns_v1"
cells = list(csv.DictReader((folder / "nodes.csv").open()))
ids = np.array([int(c["bodyId"]) for c in cells])
assert np.array_equal(
    ids,
    np.fromfile(root / "fly-brain/public/data/neurons.bin", "<i8", len(ids), offset=8),
)
ann = ft.read_table(
    raw / "annotations.feather",
    columns=[
        "bodyId",
        "type",
        "instance",
        "synonyms",
        "matchingNotes",
        "receptorType",
        "status",
    ],
).to_pandas()
ann = ann[ann.status == "Traced"]
assert np.array_equal(ann.bodyId, ids)
labels = (
    ann.drop(columns=["bodyId", "status"]).fillna("").astype(str).agg(" ".join, axis=1)
)


def matches(pat):
    return np.where(labels.str.contains(pat, case=False))[0].tolist()


def types(*names):
    return [i for i, row in enumerate(cells) if row["type"] in names]


pools = {
    k: types(k)
    for k in [
        "ORN_DA1",
        "ORN_DL3",
        "DA1_lPN",
        "DL3_lPN",
        "DA1_vPN",
        "LC10a",
        "DNpe050",
        "DNp60",
        "AVLP491",
        "AVLP710m",
    ]
}
pools["Tk"] = matches("TK-FruM")
pools["AIP"] = [i for i, c in enumerate(cells) if c["type"].startswith("CL062_")]
assert (
    pools["Tk"] == types("AVLP727m")
    and len(pools["Tk"]) == 5
    and len(pools["AIP"]) == 10
)
assert len(pools["DNpe050"]) == len(pools["DNp60"]) == 2
body = json.loads((root / "fly-brain/public/data/bodymap.json").read_text())
pools["tactile"] = [
    i
    for s in body["sensors"]
    if s["kind"] == "contact" and "T1" in s["name"]
    for i in s["idx"]
]
for side in ["left", "right"]:
    pools[side] = body["wing"]["unfold_" + side]
ptr, post, w = [
    np.load(folder / (n + ".npy"), mmap_mode="r") for n in ["ptr", "post", "counts"]
]


def links(src):
    for u in src:
        for j in range(ptr[u], ptr[u + 1]):
            yield int(post[j]), int(w[j])


from collections import Counter

counts = {}
for name, group in pools.items():
    counter = Counter()
    for k, n in links(group):
        counter[k] += n
    counts[name] = {
        q: sum(counter[i] for i in target)
        for q, target in pools.items()
        if any(counter[i] for i in target)
    }
core = set(pools["Tk"] + pools["AIP"])
routes = {}
for n in ["DA1_lPN", "DL3_lPN", "LC10a", "tactile"]:
    relays = set(v for v, _ in links(pools[n])) - core - set(pools[n])
    routes[n] = {}
    for i in sorted(relays):
        for v, c in links([i]):
            if v in core:
                routes[n].setdefault("Tk" if v in pools["Tk"] else "AIP", set()).add(
                    int(ids[i])
                )
    routes[n] = {k: sorted(v) for k, v in routes[n].items()}
output = {"indices": pools, "ids": {k: ids[v].tolist() for k, v in pools.items()}}
audit = {
    "source": "MaleCNS v1.0 Traced",
    "n": len(cells),
    "annotationHits": {
        pat: ids[matches(pat)].tolist()
        for pat in [r"\bCAP\b", r"\bMAP\b", r"Gr32a", r"R60G08", r"TK-FruM"]
    },
    "contacts": counts,
    "candidateRelays": routes,
}
for f, v in [
    ("unified/native_ids.json", output),
    ("results/unified/native/anatomy.json", audit),
]:
    file = root / f
    if "--check" in sys.argv:
        assert json.loads(file.read_text()) == v
    else:
        file.write_text(json.dumps(v, indent=2) + "\n")
print(
    audit["annotationHits"],
    counts["Tk"],
    counts["AIP"],
    {n: {k: len(a) for k, a in rows.items()} for n, rows in routes.items()},
)
