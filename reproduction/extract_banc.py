"""Induced paths for female reproduction in one BANC v888 specimen.

The v888 graph is keyed to the stable release ID, not the mutable root ID.
Only VNC-intrinsic cells on two-hop oviDN -> CMU paths enter the relay pool.
"""
from pathlib import Path
from collections import Counter, defaultdict
import json, sys, csv
import pyarrow as pa
import pyarrow.ipc as ipc
from banc_data import folder, files, verify
from banc_paths import meta, extract

here = Path(__file__).resolve().parent


def build():
    src = folder / "pre_post_banc_v888.arrow"
    for name, _, size, digest in files:
        if not verify(folder / name, size, digest):
            raise ValueError("Unexpected input " + name)
    if not src.is_file() or "--cached" not in sys.argv:
        extract()
    subset = json.loads((folder / "banc-groups.json").read_text())
    assert subset["source"] == files[2][3]
    g = subset["groups"]
    g["oviDN"] = g.pop("dorsal")
    out = defaultdict(Counter)
    inc = defaultdict(Counter)
    with pa.memory_map(str(src), "r") as f:
        b = ipc.open_file(f)
        for j in range(b.num_record_batches):
            r = b.get_batch(j)
            for a, z, count in zip(*(c.to_pylist() for c in r.columns)):
                out[a][z] += count
                inc[z][a] += count
    choices = set().union(*(out[i].keys() for i in g["oviDN"])) & set().union(
        *(inc[i].keys() for i in g["cmu"])
    )
    interest = choices | {i for v in g.values() for i in v}
    all_meta = {}
    total = 0
    for n in meta():
        total += 1
        i = n["banc_888_id"]
        if i in interest:
            assert i not in all_meta and n["root_888"] == i
            all_meta[i] = n
    assert total == 188508
    original = {i for ids in g.values() for i in ids}
    assert original <= all_meta.keys()
    bridges = [
        i
        for i in sorted(choices)
        if i in all_meta
        and all_meta[i]["super_class"] == "ventral_nerve_cord_intrinsic"
    ]
    g["interneuron"] = bridges
    print("candidate VNC interneurons", len(bridges), "of", len(choices))
    print("unmapped two-hop candidates", len(choices - all_meta.keys()))
    # Keep the metadata prediction separately from verified transmitter and
    # the sign used in the model. A negative sign on glutamate is provisional.
    sign = {"gaba": -1, "glutamate": -1, "acetylcholine": 1}
    cells = {}
    for k in sorted(original | set(bridges)):
        v = all_meta[k]
        observed = v["neurotransmitter_verified"]
        predicted = v["neurotransmitter_predicted"]
        cells[k] = [
            k,
            v["cell_type"],
            v["side"],
            sign.get(observed or predicted, 0),
            observed,
            predicted,
            v["super_class"],
            v["body_part_effector"] or v["body_part_sensory"],
            v["cell_function"],
        ]
    pairs = [
        "spsn>sag",
        "sag>pC1",
        "pC1>pC1",
        "pC1>oviIN",
        "pC1>oviDN",
        "oviIN>oviEN",
        "oviIN>oviDN",
        "oviEN>oviIN",
        "oviEN>oviDN",
        "oviDN>oviIN",
        "oviDN>oaIN",
        "oviDN>interneuron",
        "interneuron>cmu",
        "oviDN>cmu",
        "ppk>cmu",
        "bristle>cmu",
        "ppk>interneuron",
        "bristle>interneuron",
        "pC1>vpo",
        "pC2l>reject",
        "vpoEN>reject",
        "vpoEN>vpo",
        "pC2l>vpo",
        "spsn>tractOA",
        "ppk>tractOA",
        "oaIN>uterus",
        "related>tractOA",
        "related>cmu",
        "oviDN>tractOA",
    ]
    edges = {}
    for name in pairs:
        a, b = name.split(">")
        indices = {v: i for i, v in enumerate(g[b])}
        e = []
        for i, src_id in enumerate(g[a]):
            for dest, w in sorted(out[src_id].items()):
                if dest in indices:
                    e.extend([indices[dest], i, w])
        edges[name] = e
        print(name, len(e) // 3, sum(e[2::3]))
    assert len(g["cmu"]) == 2 and len(g["oviDN"]) == 6 and len(g["spsn"]) == 6
    assert not edges["oviDN>cmu"] and len(bridges) > 0
    return dict(
        source="BANC v888 v3 simple edgelist",
        files=[(k, md5) for k, _, _, md5 in files[:1] + files[2:]],
        nrows=subset["n"],
        nmeta=total,
        incident=subset["rows"],
        both=len(choices),
        unannotated=sorted(choices - all_meta.keys()),
        groups=g,
        cells=cells,
        edges=edges,
    )


if __name__ == "__main__":
    v = build()
    raw = json.dumps(v, separators=(",", ":")) + "\n"
    out = here / "banc.json"
    if "--check" in sys.argv:
        assert raw == out.read_text()
    else:
        out.write_text(raw)
