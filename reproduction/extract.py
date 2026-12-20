"""Subset the v783 female graph. No male row or body ID is reused."""
from pathlib import Path
import csv, json, hashlib
import numpy as np
import pyarrow.parquet as pq

here = Path(__file__).resolve().parent
root = here.parent
table = root / "results/neural/female.tsv"
# Candidates with the pC2l alias in the Reiser cell-type explorer. The
# reporter is not claimed to include every and only these reconstructed cells.
auditory = ["CL313", "AVLP567", "AVLP568", "AVLP569", "AVLP570", "SIP200f", "SIP201f"]
pc = ["pC1" + suffix for suffix in "abcde"]
sets = {
    "pulse": auditory,
    "reject": ["DNp13"],
    "open": ["DNp37"],
    "higher": pc,
    "vpo": ["vpoEN"],
    "ovi": ["oviDNa_a", "oviDNb"],
    "block": ["oviIN"],
    "texture": ["SMP550"],
    "sag": ["AN_SMP_2"],
}
lookup = {n: k for k, names in sets.items() for n in names}
cells = []
groups = {k: [] for k in sets}
with table.open() as f:
    for row in csv.DictReader(f, delimiter="\t"):
        if (t := row["cell_type"]) in lookup:
            groups[lookup[t]].append(len(cells))
            cells.append([row["root_id"], t, row["side"], row["top_nt"]])
ids = np.array([int(c[0]) for c in cells], dtype=np.int64)
w = np.zeros((len(cells), len(cells)), dtype=np.int64)
order = np.argsort(ids)
asc = ids[order]
for block in pq.ParquetFile(
    root / "Drosophila_brain_model/Connectivity_783.parquet"
).iter_batches(
    columns=["Presynaptic_ID", "Postsynaptic_ID", "Excitatory x Connectivity"],
    batch_size=65536,
    use_threads=False,
):
    pre, post, values = (q.to_numpy() for q in block.columns)
    i = np.minimum(np.searchsorted(asc, pre), len(asc) - 1)
    j = np.minimum(np.searchsorted(asc, post), len(asc) - 1)
    ok = (asc[i] == pre) & (asc[j] == post)
    np.add.at(w, (order[j[ok]], order[i[ok]]), values[ok].astype(np.int64))
edges = {}
for key in [
    "pulse>reject",
    "pulse>open",
    "pulse>vpo",
    "vpo>reject",
    "vpo>open",
    "higher>reject",
    "higher>open",
    "sag>higher",
    "higher>block",
    "texture>ovi",
    "block>ovi",
]:
    pre, post = key.split(">")
    t = w[np.ix_(groups[post], groups[pre])]
    idx = np.nonzero(t)
    edges[key] = [int(k) for x, y in zip(*idx) for k in (x, y, t[x, y])]
    print(key, len(idx[0]), abs(t).sum())
for i in groups["pulse"]:
    print(cells[i][1], cells[i][2], w[groups["reject"], i].tolist())
digest = hashlib.sha256(table.read_bytes()).hexdigest()
assert digest == json.load(open(root / "endocrine/extra.json"))["annotationSHA"]
(here / "female.json").write_text(
    json.dumps(
        dict(
            cells=cells, groups=groups, edges=edges, annotationSHA=digest, version=783
        ),
        separators=(",", ":"),
    )
    + "\n"
)
