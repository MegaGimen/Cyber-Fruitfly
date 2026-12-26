"""Build a single deduplicated MaleCNS v1.0 local graph for thirst_circuit.

Outputs thirst_circuit/circuit.json containing one unified MaleCNS subgraph
`unified` with ZERO duplicate node indices or bodyIds, merging:
1. Oral / thirst / feeding-initiation + bilateral sugar-to-DNa02 (121 nodes).
2. Hygrosensory-to-descending (VP5+Z_adPN moist attraction, VP5+VP3_l2PN wet
   avoidance, VP4_vPN/VP4+_vPN dry avoidance, verified bilateral relays,
   DNa03/DNa02/DNg13).
3. Visual central steering from steering/inputs.json (339 projection neurons,
   4 relay neurons incl. shared DNa03, 4 steer neurons incl. shared DNa02 &
   DNa01).
4. Endocrine feeding-regulation cells from endocrine/feeding.json (male):
   ISN (4, shared with oral), PRW004/BiT (1, shared with oral), PRW075 (4),
   IPC (16).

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
VIS_IN = ROOT / "steering/inputs.json"
FEED_IN = ROOT / "endocrine/feeding.json"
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

    # 1. Oral / thirst / feeding-initiation + bilateral sugar-to-DNa02
    oral_types = [
        "ISN", "PRW004", "GNG094", "GNG228", "GNG175", "GNG229",
        "GNG588", "GNG232", "GNG108", "GNG143", "GNG353", "GNG468",
        "GNG089", "GNG054", "DNge173", "DNge174",
        "GNG569", "GNG548", "VES087", "GNG521", "DNa02",
        "GNG508", "GNG090", "PRW046",
        "LgAG2", "LB3a", "LB3b", "LB3c",
        "MN9", "MN4a", "MN4b", "MN6", "MN7",
    ]
    oral_nodes = set()
    for t in oral_types:
        oral_nodes.update(by_type[t])

    # 2. Hygrosensory-to-descending (verified bilateral MaleCNS pathways)
    hygro_types = [
        "HRN_VP4", "HRN_VP5",
        "VP5+Z_adPN", "VP5+VP3_l2PN", "VP4_vPN", "VP4+_vPN",
        "SMP389_b", "SLP330", "AOTU012",
        "WED125", "WED127",
        "SMP245", "AOTU016_a", "LHPD2c1", "LAL030_a",
        "DNa03", "DNa02", "DNg13",
    ]
    hygro_nodes = set()
    for t in hygro_types:
        hygro_nodes.update(by_type[t])

    # 3. Visual central steering nodes from steering/inputs.json
    vis = json.loads(VIS_IN.read_text(encoding="utf-8"))
    vis_proj_list = list(vis["groups"]["projection"])
    vis_relay_list = list(vis["groups"]["relay"])
    vis_steer_list = list(vis["groups"]["steer"])
    vis_proj_set = set(vis_proj_list)
    vis_relay_set = set(vis_relay_list)
    vis_steer_set = set(vis_steer_list)

    # 4. Endocrine feeding-regulation cells from endocrine/feeding.json (male specimen)
    feed = json.loads(FEED_IN.read_text(encoding="utf-8"))
    endo_isn_list = list(feed["male"]["isn"])
    endo_prwin_list = list(feed["male"]["prwIn"])
    endo_prw_list = list(feed["male"]["prw"])
    endo_ipc_list = list(feed["male"]["ipc"])
    endo_nodes = set(endo_isn_list) | set(endo_prwin_list) | set(endo_prw_list) | set(endo_ipc_list)

    # Strict set union of MaleCNS indices across all 4 circuits
    selected = sorted(oral_nodes | hygro_nodes | vis_proj_set | vis_relay_set | vis_steer_set | endo_nodes)
    loc = {idx: k for k, idx in enumerate(selected)}

    # Sensory/input node indices whose dynamics are directly driven by receptors/retina
    # (their incoming recurrent graph edges are never read during stepping).
    sensory_types = {"ISN", "LB3a", "LB3b", "LB3c", "LgAG2", "HRN_VP4", "HRN_VP5"}
    sensory_dst_skip = {
        idx for idx in selected if (types[idx] in sensory_types) or (idx in vis_proj_set)
    }

    nodes = []
    edges = []
    for k, idx in enumerate(selected):
        bid = int(body_ids[idx])
        mods = []
        if idx in oral_nodes:
            mods.append("oral")
        if idx in hygro_nodes:
            mods.append("hygro")
        if idx in vis_proj_set:
            mods.append("visual_proj")
        if idx in vis_relay_set:
            mods.append("visual_relay")
        if idx in vis_steer_set:
            mods.append("visual_steer")
        if idx in endo_nodes:
            mods.append("endocrine")
        # Prefer steering/inputs.json side for visual cells where annotations may lack rootSide
        sd = side_of(idx)
        if sd == "U" and str(idx) in vis["cells"]:
            snum = vis["cells"][str(idx)][2]
            sd = "L" if snum == 1 else "R" if snum == 2 else "U"
        nodes.append({
            "idx": idx,
            "bodyId": bid,
            "type": types[idx],
            "side": sd,
            "sign": float(ntsign[idx]),
            "fw": fw_by_bid.get(bid, ""),
            "mods": mods,
        })
        s, e = int(ptr[idx]), int(ptr[idx + 1])
        for j, wt in zip(post[s:e], counts[s:e]):
            jj = int(j)
            if jj != idx and jj in loc and jj not in sensory_dst_skip and int(wt) >= 1:
                edges.append([k, loc[jj], int(wt)])

    # Hard deduplication & shared-cell assertions
    assert len({nd["idx"] for nd in nodes}) == len(nodes), "duplicate idx in unified graph"
    assert len({nd["bodyId"] for nd in nodes}) == len(nodes), "duplicate bodyId in unified graph"
    for req_bid, req_type in [
        (10360, "DNa02"),
        (523769, "DNa02"),
        (10975, "DNa03"),
        (519624, "DNa03"),
        (10442, "DNa01"),
        (10760, "DNa01"),
    ]:
        matches = [nd for nd in nodes if nd["bodyId"] == req_bid]
        assert len(matches) == 1 and matches[0]["type"] == req_type, f"shared cell mismatch: {req_bid} {matches}"

    # Verify visual_proj mapping preserves exact steering/inputs.json groups.projection order
    vis_proj_local = [loc[idx] for idx in vis_proj_list]
    vis_relay_local = [loc[idx] for idx in vis_relay_list]
    vis_steer_local = [loc[idx] for idx in vis_steer_list]

    # Verify endocrine mapping preserves exact endocrine/feeding.json male order
    endo_isn_local = [loc[idx] for idx in endo_isn_list]
    endo_prwin_local = [loc[idx] for idx in endo_prwin_list]
    endo_prw_local = [loc[idx] for idx in endo_prw_list]
    endo_ipc_local = [loc[idx] for idx in endo_ipc_list]

    # Cross-check endocrine synaptic totals against endocrine/feeding.json signed matrices
    edge_map = {(u, v): w for u, v, w in edges}
    def sum_pair(srcs, dsts):
        return sum(edge_map.get((u, v), 0) for u in srcs for v in dsts)
    signed = feed["signed"]
    checks = [
        ("ISN->PRW004", sum_pair(endo_isn_local, endo_prwin_local), int(sum(abs(x) for r in signed["isn>prwIn"] for x in r))),
        ("PRW075->PRW004", sum_pair(endo_prw_local, endo_prwin_local), int(sum(abs(x) for r in signed["prw>prwIn"] for x in r))),
        ("PRW004->PRW075", sum_pair(endo_prwin_local, endo_prw_local), int(sum(abs(x) for r in signed["prwIn>prw"] for x in r))),
        ("PRW004->IPC", sum_pair(endo_prwin_local, endo_ipc_local), int(sum(abs(x) for r in signed["prwIn>ipc"] for x in r))),
        ("PRW075->IPC", sum_pair(endo_prw_local, endo_ipc_local), int(sum(abs(x) for r in signed["prw>ipc"] for x in r))),
    ]
    for label, got, exp in checks:
        assert got == exp, f"endocrine edge mismatch {label}: got={got} expected={exp}"
        print(f"  endocrine check {label}: {got} == {exp}")

    data = {
        "specimen": "MaleCNS v1.0",
        "unified": {
            "nodes": nodes,
            "edges": edges,
            "visualProjLocal": vis_proj_local,
            "visualRelayLocal": vis_relay_local,
            "visualSteerLocal": vis_steer_local,
            "endocrineLocal": {
                "isn": endo_isn_local,
                "prwIn": endo_prwin_local,
                "prw": endo_prw_local,
                "ipc": endo_ipc_local,
            },
        },
    }
    save(OUT, data)
    print(f"unified: {len(nodes)} unique nodes, {len(edges)} directed edges (no self-loops)")
    print(
        f"  oral={len(oral_nodes)} hygro={len(hygro_nodes)} "
        f"vis_proj={len(vis_proj_set)} vis_relay={len(vis_relay_set)} vis_steer={len(vis_steer_set)} "
        f"endo={len(endo_nodes)} (isn={len(endo_isn_local)} prwIn={len(endo_prwin_local)} prw={len(endo_prw_local)} ipc={len(endo_ipc_local)})"
    )
    shared = [nd for nd in nodes if len(nd["mods"]) >= 2]
    for nd in shared:
        print(f"  shared: {nd['type']}_{nd['side']} #{nd['bodyId']} mods={nd['mods']}")


if __name__ == "__main__":
    main()
