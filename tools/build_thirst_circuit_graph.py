"""Build compact, verified single-specimen MaleCNS local graphs for thirst_circuit.

Outputs thirst_circuit/circuit.json containing two strictly MaleCNS subgraphs:
1. `hygro`: HRN_VP4/HRN_VP5/ORN_DP1m -> VP/DP1m PNs -> exact 2-hop relays -> DNa02/DNg13/DNa03.
2. `oral`: ISN, PRW004(BiT), GNG094, GNG228(Clavicle), LB3a/b/c, Usnea(GNG175),
           Phantom(GNG229), Fdg(GNG588), G2N-1(GNG232), Roundup(GNG108),
           GNG143, GNG353, GNG468, GNG089, GNG054, MN9, MN4a/b, MN6, MN7.

Never mixes female FlyWire IDs or weights. Reproducible with --check.
"""
import csv
import json
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import pyarrow.feather as pf

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "native_fly/graph"
ANN = ROOT / "doomfly/connectome_data/malecns_v1/annotations.feather"
OUT = ROOT / "thirst_circuit/circuit.json"


def save(path: Path, data: dict):
    txt = json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n"
    if "--check" in sys.argv:
        assert path.read_text(encoding="utf-8") == txt, f"mismatch: {path}"
        print(f"CHECK OK: {path}")
    else:
        path.write_text(txt, encoding="utf-8")
        print(f"WROTE: {path} ({len(txt)} bytes)")


def main():
    ptr = np.load(BASE / "ptr.npy", mmap_mode="r")
    post = np.load(BASE / "post.npy", mmap_mode="r")
    counts = np.load(BASE / "counts.npy", mmap_mode="r")
    ntsign = np.fromfile(ROOT / "fly-brain/public/data/ntsign.bin", dtype="<f4")
    n = len(ptr) - 1
    assert n == 165122

    body_ids = np.zeros(n, dtype=np.int64)
    types = []
    by_type = defaultdict(list)
    with open(BASE / "nodes.csv", encoding="utf-8") as f:
        r = csv.reader(f)
        next(r)
        for i, row in enumerate(r):
            body_ids[i] = int(row[1])
            t = row[3]
            types.append(t)
            by_type[t].append(i)

    tbl = pf.read_table(ANN, columns=["bodyId", "rootSide", "somaSide", "flywireType"])
    side_by_bid = {}
    fw_by_bid = {}
    for b, rs, ss, fw in zip(
        tbl["bodyId"].to_pylist(),
        tbl["rootSide"].to_pylist(),
        tbl["somaSide"].to_pylist(),
        tbl["flywireType"].to_pylist(),
    ):
        if b is not None:
            ib = int(b)
            side_by_bid[ib] = rs or ss or "U"
            if fw:
                fw_by_bid[ib] = fw

    def side_of(idx):
        return side_by_bid.get(int(body_ids[idx]), "U")

    def build_subgraph(node_indices):
        selected = sorted(set(node_indices))
        loc = {idx: k for k, idx in enumerate(selected)}
        nodes = []
        edges = []
        for k, idx in enumerate(selected):
            bid = int(body_ids[idx])
            nodes.append({
                "idx": idx,
                "bodyId": bid,
                "type": types[idx],
                "side": side_of(idx),
                "sign": float(ntsign[idx]),
                "fw": fw_by_bid.get(bid, ""),
            })
            s, e = int(ptr[idx]), int(ptr[idx + 1])
            for j, wt in zip(post[s:e], counts[s:e]):
                jj = int(j)
                if jj in loc and int(wt) >= 1:
                    edges.append([k, loc[jj], int(wt)])
        return {"nodes": nodes, "edges": edges}

    # --- 1. Hygrosensory-to-descending subgraph ---
    hygro_src = ["HRN_VP4", "HRN_VP5", "ORN_DP1m"]
    hygro_pns = [
        "VP4+VL1_l2PN", "VP1d+VP4_l2PN1", "VP1d+VP4_l2PN2", "VP4_vPN", "VP4+_vPN",
        "VP5+VP3_l2PN", "VP1m+VP5_ilPN", "VP5+Z_adPN",
        "DP1m_adPN", "DP1m_vPN",
    ]
    desc = ["DNa02", "DNg13", "DNa03"]

    desc_set = set()
    for t in desc:
        desc_set.update(by_type[t])
    pn_set = set()
    for t in hygro_pns:
        pn_set.update(by_type[t])

    # Collect exact 2-hop relay interneurons linking hygro_pns -> desc (each hop >= 3 synapses)
    mid_candidates = set()
    for i in pn_set:
        s, e = int(ptr[i]), int(ptr[i + 1])
        for j, wt in zip(post[s:e], counts[s:e]):
            if int(wt) >= 3:
                mid_candidates.add(int(j))

    mid_keep = set()
    for m in mid_candidates:
        if m in pn_set or m in desc_set:
            continue
        s, e = int(ptr[m]), int(ptr[m + 1])
        for j, wt in zip(post[s:e], counts[s:e]):
            if int(j) in desc_set and int(wt) >= 3:
                mid_keep.add(m)
                break

    hygro_nodes = set()
    for t in hygro_src:
        hygro_nodes.update(by_type[t])
    hygro_nodes.update(pn_set)
    hygro_nodes.update(mid_keep)
    hygro_nodes.update(desc_set)
    hygro_sub = build_subgraph(hygro_nodes)

    # --- 2. Oral / Thirst / Feeding-initiation + bilateral sugar-to-DNa02 subgraph ---
    oral_types = [
        "ISN", "PRW004", "GNG094", "GNG228", "GNG175", "GNG229",
        "GNG588", "GNG232", "GNG108", "GNG143", "GNG353", "GNG468",
        "GNG089", "GNG054", "DNge173", "DNge174",
        "GNG569", "GNG548", "VES087", "GNG521", "DNa02",
        "LgAG2", "LB3a", "LB3b", "LB3c",
        "MN9", "MN4a", "MN4b", "MN6", "MN7",
    ]
    oral_nodes = set()
    for t in oral_types:
        oral_nodes.update(by_type[t])
    oral_sub = build_subgraph(oral_nodes)

    data = {
        "specimen": "MaleCNS v1.0",
        "hygro": hygro_sub,
        "oral": oral_sub,
    }
    save(OUT, data)
    print(f"hygro: {len(hygro_sub['nodes'])} nodes, {len(hygro_sub['edges'])} edges (mid={len(mid_keep)})")
    print(f"oral:  {len(oral_sub['nodes'])} nodes, {len(oral_sub['edges'])} edges")


if __name__ == "__main__":
    main()
