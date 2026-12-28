"""Extract ascending input to female song-sensitive cells in BANC v888.
The optional cache stores only the output of the first two IO passes.
Without --cache the release graph is read from scratch in bounded batches.
"""

import argparse
import hashlib
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.feather as pf
from pyarrow import ipc

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "reproduction"))
from banc_data import files, folder, verify

parser = argparse.ArgumentParser()
parser.add_argument("--check", action="store_true")
parser.add_argument("--cache", type=Path)
args = parser.parse_args()


def read(path):
    return json.loads((root / path).read_text())


for name, _, size, checksum in (files[0], files[2]):
    if not verify(folder / name, size, checksum):
        raise ValueError("Different BANC release " + name)
core = read("reproduction/banc.json")
reference = read("reproduction/burrow/afferents.json")
raw = folder / files[2][0]
orig = {k: [core["cells"][i][0] for i in v] for k, v in core["groups"].items()}
reserved = set().union(*orig.values(), *reference["groups"].values())
owners = ["vpo", "vpoEN", "pC2l", "reject", "pC1"]
groups = {k: orig[k] for k in owners}
nominated = {
    "AVLP007",
    "AVLP008",
    "AVLP009",
    "vpoIN",
    "vpoEN",
    "AVLP011,AVLP012",
    "SMP286",
}


def metadata():
    cols = [
        "banc_888_id",
        "cell_type",
        "side",
        "super_class",
        "neurotransmitter_verified",
        "neurotransmitter_predicted",
    ]
    t = pf.read_table(
        folder / files[0][0], columns=cols, memory_map=True, use_threads=False
    )
    for b in t.to_batches(max_chunksize=2048):
        for key, tpe, side, region, measured, predicted in zip(
            *(c.to_pylist() for c in b.columns)
        ):
            if key:
                yield str(key), (tpe or "?", side, region or "?", measured, predicted)


meta = dict(metadata())
for key in ["JO-A", "JO-B"]:
    groups[key] = sorted(i for i, v in meta.items() if v[0] == key)
jo = set(groups["JO-A"] + groups["JO-B"])
end = set().union(*(groups[k] for k in owners[:-1]))
aud = {i for i, v in meta.items() if v[0] in nominated}
targets = end | aud
assert not jo & reserved and not (aud - end) & reserved
groups["parallel"] = sorted(aud - end)
print(
    "Receptors",
    len(jo),
    "existing targets",
    len(end),
    "other partners",
    len(aud - end),
    flush=True,
)


def rows(keys, phase, upstream, downstream):
    sets = [pa.array(sorted(k)) for k in keys]
    path = (
        args.cache / ("s" + str(phase) + ".arrow") if args.cache and phase < 3 else None
    )
    cached = path and path.exists()
    opts = ipc.IpcReadOptions(use_threads=False)
    with pa.OSFile(str(path if cached else raw), "rb") as fd:
        reader = ipc.open_file(fd, options=opts)
        schema = pa.schema([reader.schema.field(k) for k in ("pre", "post", "count")])
        writer = None
        if path and not cached:
            path.parent.mkdir(parents=True, exist_ok=True)
            writer = ipc.new_file(str(path.with_suffix(".part")), schema)
        try:
            for j in range(reader.num_record_batches):
                b = reader.get_batch(j).select(["pre", "post", "count"])
                if not cached:
                    classifier = pc.and_ if phase == 3 else pc.or_
                    keep = classifier(
                        pc.is_in(b.column(0), value_set=sets[0]),
                        pc.is_in(b.column(1), value_set=sets[1]),
                    )
                    b = b.filter(keep)
                if b.num_rows:
                    if writer:
                        writer.write_batch(b)
                    for a, c, n in zip(*(v.to_pylist() for v in b.columns)):
                        if a in keys[0]:
                            downstream[c] += n
                        if c in keys[1]:
                            upstream[a] += n
                        yield a, c, n
        finally:
            if writer:
                writer.close()
    if writer:
        path.with_suffix(".part").replace(path)


def internal(j):
    return (
        meta.get(j, [None, None, None])[2]
        not in (
            "sensory",
            "motor",
            "efferent",
            "optic_lobe_intrinsic",
            "optic",
            "visual",
        )
        and j not in jo
        and j not in targets
    )


def pick(counter):
    return {i for i, n in counter.items() if n >= 20 and internal(i)}


def bridges():
    d1, u1 = Counter(), Counter()
    for _ in rows([jo, targets], 1, u1, d1):
        pass
    f = pick(d1)
    b = pick(u1)
    print("Frontiers", len(f), len(b), flush=True)
    d2, u2 = Counter(), Counter()
    for a, c, n in rows([f, b], 2, u2, d2):
        pass
    mids = (f & b) | (f & pick(u2)) | (b & pick(d2))
    # Retain anatomically substantial two- and three-edge paths and the
    # strongest convergent four-edge paths. No transmitter sign selection.
    m = {i for i in pick(d2) & pick(u2) if min(d2[i], u2[i]) >= 100}
    first, last = Counter(), Counter()
    for a, c, n in rows([f, b], 2, Counter(), Counter()):
        if c in m and a in f:
            first[a] += n
        if a in m and c in b:
            last[c] += n
    return (mids | m | pick(first) | pick(last)) - reserved, f, b, m


relays, f, b, m = bridges()
# No inference of identity from morphology here. Only labelled central
# cells are eligible and existing oviposition cells are never copied.
groups["relay"] = sorted(
    i
    for i in relays
    if i in meta
    and meta[i][0] != "?"
    and meta[i][2]
    in (
        "central_brain_intrinsic",
        "ascending",
        "descending",
        "visual_projection",
        "ventral_nerve_cord_intrinsic",
    )
)
loc = {i: (k, j) for k, v in groups.items() for j, i in enumerate(v)}
print("Nodes", len(loc), "relays", len(groups["relay"]), "mids", len(m), flush=True)
assert len(loc) == sum(map(len, groups.values()))
assert len(groups["relay"]) < 1800
edges = defaultdict(list)
accepted = {"vpo", "reject", "vpoEN", "pC2l", "parallel", "relay"}
for a, c, n in rows([set(loc)] * 2, 3, Counter(), Counter()):
    src, j = loc[a]
    dst, i = loc[c]
    if a == c or dst not in accepted or src in ("vpo", "reject"):
        continue
    edges[src + ">" + dst].extend([i, j, n])
cell = {}
for ident in loc:
    label, side, region, known, pred = meta[ident]
    sign = {"acetylcholine": 1, "gaba": -1, "glutamate": -1}.get(known or pred, 0)
    cell[ident] = [
        ident,
        label,
        {"left": 1, "right": 2}.get(side, 0),
        sign,
        known,
        pred,
    ]


def weights(matrix):
    return {k: sum(r[2::3]) for k, r in matrix.items()}


print(
    "edges",
    sum(len(r) // 3 for r in edges.values()),
    "contacts",
    sum(weights(edges).values()),
)
for k in ["pC1>vpo", "vpoEN>vpo", "pC2l>vpo", "vpoEN>reject", "pC2l>reject"]:
    print(k, weights(edges)[k], weights(core["edges"])[k])

    def table(r):
        return Counter(zip(r[::3], r[1::3], r[2::3]))

    assert table(edges[k]) == table(core["edges"][k]), k
print("to VPO", [(k, n) for k, n in weights(edges).items() if k.endswith(">vpo")])
print("Auditory", [(k, n) for k, n in weights(edges).items() if k.startswith("JO-")])
rawout = {
    "source": "BANC v888",
    "provenance": {
        s: [gen, size, digest] for s, gen, size, digest in (files[0], files[2])
    },
    "groups": groups,
    "cells": cell,
    "edges": dict(edges),
    "partnerTypes": sorted(nominated),
    "frontiers": [len(f), len(b)],
    "minimumInput": 20,
    "convergence": 100,
}
data = json.dumps(rawout, separators=(",", ":"), allow_nan=False) + "\n"
file = root / "thirst_circuit/auditory.json"
print("digest", hashlib.sha256(data.encode()).hexdigest(), len(data))
if args.check:
    assert data == file.read_text()
else:
    file.write_text(data)
