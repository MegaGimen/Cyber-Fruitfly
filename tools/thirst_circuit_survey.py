"""MaleCNS-only connectome audit for Priority 1 (feeding/water) and Priority 2 (hygrotaxis).

Reads strictly from the single male specimen in native_fly/graph/ and
doomfly/connectome_data/malecns_v1/annotations.feather plus predicted NT signs
from fly-brain/public/data/ntsign.bin. Never mixes female FlyWire IDs or weights.
"""
import csv
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import pyarrow.feather as pf

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "native_fly/graph"
ANN = ROOT / "doomfly/connectome_data/malecns_v1/annotations.feather"
OUT = ROOT / "results/thirst_circuit/connectome_survey.json"


def save(path: Path, data: dict):
    path.parent.mkdir(parents=True, exist_ok=True)
    txt = json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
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
    assert n == 165122 and len(ntsign) == n

    # Load graph node table (male CNS indices)
    body_ids = np.zeros(n, dtype=np.int64)
    node_types = []
    superclasses = []
    by_type = defaultdict(list)
    with open(BASE / "nodes.csv", encoding="utf-8") as f:
        r = csv.reader(f)
        next(r)
        for i, row in enumerate(r):
            bid = int(row[1])
            body_ids[i] = bid
            superclasses.append(row[2])
            t = row[3]
            node_types.append(t)
            by_type[t].append(i)

    # Load MaleCNS annotations (strictly male specimen)
    tbl = pf.read_table(
        ANN, columns=["bodyId", "type", "rootSide", "somaSide", "flywireType", "superclass", "class", "subclass"]
    )
    ann_bid = tbl["bodyId"].to_pylist()
    ann_side = tbl["rootSide"].to_pylist()
    ann_soma = tbl["somaSide"].to_pylist()
    ann_fw = tbl["flywireType"].to_pylist()
    ann_cls = tbl["class"].to_pylist()
    ann_sub = tbl["subclass"].to_pylist()
    ann_by_bid = {
        int(b): {
            "rootSide": ann_side[k] or ann_soma[k],
            "flywireType": ann_fw[k],
            "class": ann_cls[k],
            "subclass": ann_sub[k],
        }
        for k, b in enumerate(ann_bid)
    }

    def side_of(idx):
        return ann_by_bid.get(int(body_ids[idx]), {}).get("rootSide")

    def fw_of(idx):
        return ann_by_bid.get(int(body_ids[idx]), {}).get("flywireType")

    def sign_summary(idxs):
        if not idxs:
            return {"n": 0, "signs": {}}
        c = Counter(round(float(ntsign[i]), 2) for i in idxs)
        return {"n": len(idxs), "signs": dict(sorted(c.items()))}

    def outgoing_by_type(idxs, top=15):
        tot = Counter()
        for i in idxs:
            s, e = int(ptr[i]), int(ptr[i + 1])
            for j, wt in zip(post[s:e], counts[s:e]):
                tot[node_types[int(j)]] += int(wt)
        return [{"type": k, "synapses": v, "n_cells": len(by_type[k]), "mean_sign": round(float(np.mean([ntsign[x] for x in by_type[k]])), 3) if by_type[k] else 0.0} for k, v in tot.most_common(top)]

    def matrix_between(src_types, dst_types):
        dst_set = {}
        for dt in dst_types:
            for j in by_type[dt]:
                dst_set[j] = dt
        mat = {}
        for st in src_types:
            c = Counter()
            for i in by_type[st]:
                s, e = int(ptr[i]), int(ptr[i + 1])
                for j, wt in zip(post[s:e], counts[s:e]):
                    dt = dst_set.get(int(j))
                    if dt is not None:
                        c[dt] += int(wt)
            if c:
                mat[st] = dict(c.most_common())
        return mat

    # 1. Feeding / Taste sensory -> SEZ relays -> motor
    sensory_types = [f"LgAG{k}" for k in range(1, 10)] + ["LB3a", "LB3b", "LB3c", "LB3d"]
    relay_types = [
        "GNG175", "GNG229", "GNG228", "GNG094", "GNG087", "GNG588", "GNG232", "GNG241",
        "GNG108", "GNG143", "GNG353", "GNG468", "GNG132", "GNG089",
        "GNG054", "GNG266", "GNG510", "GNG195", "GNG016", "GNG452", "GNG042",
        "DNge173", "DNge174",
        "MN9", "MN4a", "MN4b", "MN6", "MN7", "MN8",
    ]
    # Historical CB0501 query for GNG228. For Clavicle use the verified
    # ANXXX462a synonym in build_oral_motifs.py.
    crosswalk_hits = defaultdict(list)
    for i in range(n):
        fw = fw_of(i)
        if fw and any(tag in str(fw) for tag in ["CB0501", "SEZ-501", "Clavicle", "CB4203", "CB0008", "CB0062", "CB0038", "CB0553", "CB0616", "CB0499"]):
            crosswalk_hits[f"{node_types[i]}|{fw}"].append(int(body_ids[i]))

    taste_matrix = matrix_between(sensory_types, relay_types)

    # Check LgAG5 specifically and all tarsal GRNs -> GNG087/GNG175/GNG229/GNG588/GNG232/MN9
    lgag_detail = {t: {"count": len(by_type[t]), "sides": dict(Counter(side_of(i) for i in by_type[t])), "signs": sign_summary(by_type[t])["signs"], "top_out": outgoing_by_type(by_type[t], 10)} for t in [f"LgAG{k}" for k in range(1, 10)]}

    # Check LB3a/b/c/d
    lb3_detail = {t: {"count": len(by_type[t]), "sides": dict(Counter(side_of(i) for i in by_type[t])), "signs": sign_summary(by_type[t])["signs"], "top_out": outgoing_by_type(by_type[t], 10)} for t in ["LB3a", "LB3b", "LB3c", "LB3d"]}

    # 2. Thirst interoceptive & peptidergic hubs
    thirst_types = ["ISN", "PRW004", "GNG094", "GNG228", "AstA1", "NPFL1-I", "SMP108", "MBON35", "IPC", "PRW075", "DNd01", "oviIN"]
    thirst_detail = {}
    for t in thirst_types:
        idxs = by_type[t]
        thirst_detail[t] = {
            "count": len(idxs),
            "bodyIds": [int(body_ids[i]) for i in idxs],
            "sides": dict(Counter(side_of(i) for i in idxs)),
            "signs": sign_summary(idxs)["signs"],
            "top_out": outgoing_by_type(idxs, 12),
        }

    # Check 1-hop and 2-hop connections from ISN/PRW004/AstA1/NPFL1-I into sap/slice feeding nodes
    sap_slice = json.loads((ROOT / "sap/slice.json").read_text(encoding="utf-8"))
    sap_ids = set(row[0] for row in sap_slice["cells"])
    def to_sap(src_list):
        c = Counter()
        for i in src_list:
            s, e = int(ptr[i]), int(ptr[i + 1])
            for j, wt in zip(post[s:e], counts[s:e]):
                jj = int(j)
                if jj in sap_ids:
                    c[node_types[jj]] += int(wt)
        return dict(c.most_common(20))

    thirst_to_sap = {t: to_sap(by_type[t]) for t in ["ISN", "PRW004", "AstA1", "NPFL1-I", "SMP108", "MBON35", "IPC", "DNd01", "oviIN"]}

    # 3. Hygrosensory pathway: HRN_VP4, HRN_VP5, ORN_DP1m -> VP/DP1m PNs -> 2nd order -> DNa02 / DNg13 / DNa03 / LAL
    hygro_src = ["HRN_VP4", "HRN_VP5", "ORN_DP1m"]
    hygro_pns = [
        "VP1d+VP4_l2PN1", "VP1d+VP4_l2PN2", "VP4+VL1_l2PN", "VP4+_vPN", "VP4_vPN",
        "VP1m+VP5_ilPN", "VP5+VP3_l2PN", "VP5+Z_adPN",
        "DP1m_adPN", "DP1m_vPN",
    ]
    desc_targets = ["DNa02", "DNg13", "DNa03"]

    def hemi_matrix(src_list, dst_list):
        # Returns counts split by (src_side, dst_side)
        m = Counter()
        dst_map = {j: side_of(j) for j in dst_list}
        for i in src_list:
            si = side_of(i)
            s, e = int(ptr[i]), int(ptr[i + 1])
            for j, wt in zip(post[s:e], counts[s:e]):
                dj = dst_map.get(int(j))
                if dj is not None:
                    m[f"{si}->{dj}"] += int(wt)
        return dict(m)

    hygro_pn_detail = {}
    pn_all_idxs = []
    for t in hygro_pns:
        idxs = by_type[t]
        pn_all_idxs.extend(idxs)
        hygro_pn_detail[t] = {
            "count": len(idxs),
            "sides": dict(Counter(side_of(i) for i in idxs)),
            "signs": sign_summary(idxs)["signs"],
            "top_out": outgoing_by_type(idxs, 10),
        }

    # Find strong 2-hop paths: PN -> intermediate -> {DNa02, DNg13, DNa03}
    desc_idxs = {}
    for dt in desc_targets:
        desc_idxs[dt] = {j: side_of(j) for j in by_type[dt]}

    # Build reverse incoming map for desc targets only (fast linear scan over post is unnecessary; use ptr/post once)
    desc_all = {}
    for dt, dmap in desc_idxs.items():
        for j, sd in dmap.items():
            desc_all[j] = (dt, sd)

    # First collect all direct targets of hygro PNs
    pn_to_mid = defaultdict(Counter)  # (pn_type, pn_side) -> Counter((mid_idx))
    mid_set = set()
    pn_to_desc = defaultdict(Counter)
    for pt in hygro_pns:
        for i in by_type[pt]:
            ps = side_of(i)
            s, e = int(ptr[i]), int(ptr[i + 1])
            for j, wt in zip(post[s:e], counts[s:e]):
                jj = int(j)
                if wt < 3:
                    continue
                if jj in desc_all:
                    dt, ds = desc_all[jj]
                    pn_to_desc[f"{pt}|{ps}->{dt}|{ds}"]["syn"] += int(wt)
                else:
                    pn_to_mid[(pt, ps)][jj] += int(wt)
                    mid_set.add(jj)

    # Check outgoing of those mid neurons to DNa02/DNg13/DNa03
    mid_to_desc = defaultdict(list)
    for mi in mid_set:
        s, e = int(ptr[mi]), int(ptr[mi + 1])
        for j, wt in zip(post[s:e], counts[s:e]):
            jj = int(j)
            if jj in desc_all and wt >= 3:
                dt, ds = desc_all[jj]
                mid_to_desc[mi].append((dt, ds, int(wt)))

    two_hop = defaultdict(list)
    for (pt, ps), mcounter in pn_to_mid.items():
        for mi, w1 in mcounter.items():
            if mi not in mid_to_desc:
                continue
            for dt, ds, w2 in mid_to_desc[mi]:
                two_hop[f"{pt}->{dt}"].append({
                    "pn_side": ps,
                    "mid_type": node_types[mi],
                    "mid_bodyId": int(body_ids[mi]),
                    "mid_side": side_of(mi),
                    "mid_sign": round(float(ntsign[mi]), 3),
                    "w1": w1,
                    "dst_side": ds,
                    "w2": w2,
                })

    # Summarize net signed 2-hop laterality for each (src_channel, dst_type)
    # Using normalized product (w1 * mid_sign * w2) grouped by same-side vs cross-side
    two_hop_summary = {}
    for key, paths in two_hop.items():
        paths.sort(key=lambda x: -(x["w1"] * x["w2"]))
        same_signed = sum(p["w1"] * p["mid_sign"] * p["w2"] for p in paths if p["pn_side"] == p["dst_side"])
        cross_signed = sum(p["w1"] * p["mid_sign"] * p["w2"] for p in paths if p["pn_side"] != p["dst_side"])
        two_hop_summary[key] = {
            "n_paths": len(paths),
            "same_side_signed_prod": round(same_signed, 1),
            "cross_side_signed_prod": round(cross_signed, 1),
            "net_ipsi_minus_contra": round(same_signed - cross_signed, 1),
            "top_5": paths[:5],
        }

    # Direct HRN -> PN connectivity check
    hrn_to_pn = matrix_between(hygro_src, hygro_pns)
    hrn_detail = {t: {"count": len(by_type[t]), "sides": dict(Counter(side_of(i) for i in by_type[t])), "signs": sign_summary(by_type[t])["signs"], "top_out": outgoing_by_type(by_type[t], 8)} for t in hygro_src}

    data = {
        "specimen": "MaleCNS v1.0 (single male; 165,122 graph nodes)",
        "flywire_type_crosswalk_in_male": dict(sorted(crosswalk_hits.items())),
        "taste_matrix_to_relays_and_motors": taste_matrix,
        "lgag_detail": lgag_detail,
        "lb3_detail": lb3_detail,
        "thirst_detail": thirst_detail,
        "thirst_to_sap_slice_direct": thirst_to_sap,
        "hygro_receptors": hrn_detail,
        "hygro_to_pns": hrn_to_pn,
        "hygro_pns": hygro_pn_detail,
        "hygro_pn_direct_to_desc": {k: dict(v) for k, v in sorted(pn_to_desc.items())},
        "hygro_pn_2hop_to_desc": dict(sorted(two_hop_summary.items())),
    }
    save(OUT, data)

    # Print compact summary
    print("\n=== MaleCNS flywireType crosswalk ===")
    for k, v in sorted(crosswalk_hits.items()):
        print(f"  {k}: {v}")
    print("\n=== Thirst -> sap/slice direct synapses ===")
    for k, v in thirst_to_sap.items():
        if v:
            print(f"  {k}: {v}")
    print("\n=== Hygro PN -> DNa02 / DNg13 / DNa03 direct ===")
    for k, v in sorted(pn_to_desc.items()):
        print(f"  {k}: {dict(v)}")
    print("\n=== Hygro PN 2-hop -> DNa02 / DNg13 / DNa03 (ipsi - contra signed) ===")
    for k, v in sorted(two_hop_summary.items()):
        print(f"  {k}: n={v['n_paths']} same={v['same_side_signed_prod']} cross={v['cross_side_signed_prod']} ipsi-contra={v['net_ipsi_minus_contra']}")


if __name__ == "__main__":
    main()
