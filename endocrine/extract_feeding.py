"""Versioned sensory and endocrine subgraphs for sugar feeding. See essay.md.
Run after tools/data.py --all and native_fly/build.py. No live Codex lookup.
"""

from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import json, sys
import pandas as pd, numpy as np
import pyarrow.parquet as pq

here = Path(__file__).resolve().parent
root = here.parent
sys.path.insert(0, str(root / "ecology"))
from map import group, matrix, typ, nodes, side, sign

# Read exact identifiers as strings from Cui et al. Table 4. Floating-point
# Excel IDs lose precision at this scale. Never join IDs between specimens.
inputs = here / "inputs"


def supplement():
    with ZipFile(inputs / "41586_2026_11315_MOESM5_ESM.xlsx") as z:
        strings = ["".join(s.itertext()) for s in ET.fromstring(z.read("xl/sharedStrings.xml"))]
        rows = ET.fromstring(z.read("xl/worksheets/sheet1.xml")).findall(".//{*}row")
    records = []
    for row in rows[1:]:
        v = []
        for c in row.findall("{*}c")[:3]:
            t = c.findtext("{*}v")
            v.append(strings[int(t)] if c.get("t") == "s" else t)
        assert v[2] == "FlyWire FAFB v.783" and len(v[1]) == 18
        records.append((v[0], int(v[1])))
    return records


s = supplement()
a = pd.read_csv(
    root / "results/neural/female.tsv",
    sep="\t",
    usecols=["root_id", "cell_type", "side", "top_nt"],
    low_memory=False,
).set_index("root_id")
f = {"in1": [i for k, i in s if k.startswith("IN1-")]}
for n in [4, 6]:
    f["stn" + str(n)] = pd.read_csv(inputs / f"set_{n}.csv").root_id.tolist()
for k, names in {
    "cem": ["CEM"],
    "mn10": ["MN10"],
    "mn11": ["CB0700", "CB0708"],
    "mn12": ["CB0914", "CB0915"],
}.items():
    f[k] = a.index[a.cell_type.isin(names)].tolist()
f["pharynx"] = [i for k, i in s if k == "Pharyngeal GRNs" and a.loc[i].cell_type in ("PhG1a", "PhG1b")]
assert len(f["in1"]) == 4 and set(a.loc[f["in1"]].cell_type) == {"CB0704"}
assert len(f["stn6"]) == 17 and set(a.loc[f["stn6"]].cell_type) == {"ENS3"}
assert len(f["stn4"]) == 10 and set(a.loc[f["stn4"]].cell_type) == {"ENS2"}
assert len(set(f["stn6"]) & {i for k, i in s if k == "Putative Enteric Afferents"}) == 16
ix = pd.Index(sum(f.values(), []))
assert ix.is_unique and ix.isin(a.index).all()
n = len(ix)
counts = np.zeros((n, n), dtype=np.int32)
for batch in pq.ParquetFile(root / "Drosophila_brain_model/Connectivity_783.parquet").iter_batches(
    columns=["Presynaptic_ID", "Postsynaptic_ID", "Connectivity"], batch_size=300000
):
    x, y, w = [v.to_numpy() for v in batch.columns]
    i, j = ix.get_indexer(x), ix.get_indexer(y)
    keep = (i >= 0) & (j >= 0)
    np.add.at(counts, (j[keep], i[keep]), w[keep])
fcells = {str(i): [a.loc[i].cell_type, a.loc[i].side, a.loc[i].top_nt] for i in ix}
edges = {}
for src in ["stn4", "stn6", "in1", "pharynx"]:
    for dst in ["mn10", "mn11", "mn12", "in1", "cem", "stn6"]:
        w = counts[np.ix_(ix.get_indexer(f[dst]), ix.get_indexer(f[src]))]
        if w.any():
            print(src, dst, "contacts", w.sum(), "pairs", np.count_nonzero(w))
            edges[src + ">" + dst] = w.tolist()
assert np.count_nonzero(edges["in1>cem"]) == 24
# IPC relays from MaleCNS only. Activity assignment to PRW types remains
# hypothetical. The measured IPC state dependence and their anatomy differ.
pop = {"ipc": group("IPC"), "prw": group("PRW075"), "prwIn": group("PRW004"), "isn": group("ISN")}
ids = np.concatenate(list(pop.values()))
mcells = {str(i): [nodes[i]["bodyId"], typ[i], int(side[i]), float(sign[i])] for i in ids}
m = {}
for src, dst in [("prw", "ipc"), ("prwIn", "ipc"), ("prwIn", "prw"), ("prw", "prwIn"), ("isn", "prwIn")]:
    m[src + ">" + dst] = matrix(pop[src], pop[dst])["w"]
    print(src, dst, "signed", np.sum(m[src + ">" + dst]))
out = dict(
    female={k: list(map(str, v)) for k, v in f.items()},
    femaleCells=fcells,
    contacts=edges,
    male={k: v.tolist() for k, v in pop.items()},
    maleCells=mcells,
    signed=m,
)
(here / "feeding.json").write_text(json.dumps(out, separators=(",", ":"), allow_nan=False) + "\n")
