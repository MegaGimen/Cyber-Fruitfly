"""Independently identify and enumerate the tarsal subgraph in MaleCNS v1.0.
A path is counted only if every adjacent pair shares the same actual neuron.
"""
from collections import defaultdict, Counter
from pathlib import Path
import numpy as np, sys, json
import pyarrow.feather as ft
import pyarrow.compute as pc

root = Path(__file__).resolve().parents[1]
out = root / "results/unified/palate"
types = "LgLG4 LgAG2 LgLG3 AN01B004 AN05B106 DNge174 DNge173 GNG108 GNG159 GNG134 DNg61 GNG458 DNg60 DNg103 GNG250 DNg100 DNg97 MN9 MN4a MN4b MN6 MN7 MN8 MN11D CEM LB3a LB3b LB3c".split()
diagram = [
    ["LgLG4", "AN01B004"],
    ["AN01B004", "DNge174"],
    ["AN01B004", "DNge173"],
    ["AN01B004", "GNG159"],
    ["AN01B004", "GNG458"],
    ["DNge174", "DNge173"],
    ["DNge173", "DNge174"],
    ["DNge173", "GNG159"],
    ["DNge173", "GNG108"],
    ["GNG159", "GNG108"],
    ["GNG159", "GNG458"],
    ["GNG159", "MN9"],
    ["GNG108", "MN9"],
]
controls = [
    ["GNG458", "DNg100"],
    ["GNG458", "DNg97"],
    ["LgAG2", "AN01B004"],
    ["LgLG3", "AN01B004"],
    ["LgLG4", "AN05B106"],
    ["LgLG4", "DNg103"],
    ["LgAG2", "DNg103"],
    ["DNg103", "LgLG4"],
    ["DNg103", "LgAG2"],
    ["DNg103", "AN01B004"],
    ["AN01B004", "GNG250"],
    ["GNG250", "DNg60"],
    ["GNG108", "MN4a"],
    ["GNG108", "MN4b"],
    ["GNG159", "MN4a"],
    ["GNG159", "MN4b"],
]


def graph():
    path = root / "doomfly/connectome_data/malecns_v1"
    columns = "bodyId type status flywireType synonyms rootSide somaSide entryNerve superclass".split()
    ann = ft.read_table(
        path / "annotations.feather", columns=columns, use_threads=False
    )
    ann = ann.filter(pc.equal(ann["status"], "Traced"))
    ids = ann["bodyId"].to_numpy()
    assert np.array_equal(
        ids,
        np.fromfile(
            root / "fly-brain/public/data/neurons.bin", "<i8", count=165122, offset=8
        ),
    )
    names = ann["type"].to_numpy()
    groups = {k: np.flatnonzero(names == k).tolist() for k in types}
    for k, ix in groups.items():
        assert ix, k
    groups["mouth"] = json.loads((root / "motor/water.json").read_text())["groups"][
        "motor"
    ]
    assert sorted(groups["mouth"]) == sorted(
        [j for k in "MN9 MN4a MN4b MN6 MN7 MN8".split() for j in groups[k]]
    )
    assert (
        groups["GNG458"]
        == json.loads((root / "endocrine/extra.json").read_text())["male"]["halt"][1][
            "dst"
        ]
    )
    r = {}
    for i, nerve in enumerate(["ProLN", "MesoLN", "MetaLN"]):
        for s in "LR":
            key = "T" + str(i + 1) + s
            r[key] = {
                k: [
                    j
                    for j in groups[k]
                    if ann["entryNerve"][j].as_py() == nerve
                    and ann["rootSide"][j].as_py() == s
                ]
                for k in ["LgAG2", "LgLG4", "LgLG3"]
            }
    for k in r["T1L"]:
        assert sorted([j for q in r.values() for j in q[k]]) == groups[k]
    chosen = sorted(set(i for g in groups.values() for i in g))
    targets = set(chosen)
    meta = ft.read_table(
        path / "neurotransmitters.feather",
        columns=["body", "consensus_nt"],
        use_threads=False,
    )
    nttab = meta.filter(
        pc.is_in(meta["body"], value_set=ann["bodyId"].take(chosen).combine_chunks())
    )
    nt = dict(zip(nttab["body"].to_pylist(), nttab["consensus_nt"].to_pylist()))
    del meta
    sign = np.fromfile(root / "fly-brain/public/data/ntsign.bin", "<f4")
    data = root / "native_fly/graph"
    ptr, post, w = [
        np.load(data / (k + ".npy"), mmap_mode="r") for k in ["ptr", "post", "counts"]
    ]
    n = len(ids)
    assert len(ptr) == n + 1 and ptr[-1] == len(post) == len(w) == 25563197
    inputs = np.zeros(n, dtype=np.int64)
    allinputs = np.zeros(n, dtype=np.int64)
    for i in range(0, len(w), 350000):
        s = slice(i, i + 350000)
        allinputs += np.bincount(post[s], weights=w[s], minlength=n).astype(np.int64)
    assert allinputs.sum() == w.sum()

    def cells(i):
        sl = slice(ptr[i], ptr[i + 1])
        return zip(post[sl], w[sl])

    hit = np.isin(names, ["GNG458", "GNG108", "MN9"])
    edges = []
    ic = defaultdict(Counter)
    oc = defaultdict(Counter)
    db = defaultdict(Counter)
    for i in range(n):
        name = names[i] or "?"
        # Query every type for the five entries in Fig. 7A without
        # restricting the set to a putative alias.
        s = slice(ptr[i], ptr[i + 1])
        y = post[s]
        ok = np.flatnonzero(hit[y])
        for j, v in zip(y[ok], w[s][ok]):
            t = names[j]
            oc[name][t] += int(v)
        if i not in targets:
            continue
        for j, v in cells(i):
            j = int(j)
            v = int(v)
            ic[names[j] or "?"][name] += v
            if j in targets:
                edges.append([i, j, v])
                db[i][j] = v
                inputs[j] += v

    def cell(i):
        c = {k: ann[k][i].as_py() for k in columns if k != "status"}
        c.update(
            nt=nt.get(ids[i]),
            sign=float(sign[i]),
            whole=int(allinputs[i]),
            within=int(inputs[i]),
        )
        return c

    cells0 = {i: cell(i) for i in chosen}
    for k, tag in [
        ("DNge173", "Bract 2"),
        ("DNge174", "Bract 1"),
        ("GNG108", "Roundup"),
        ("DNg100", "BDN2"),
        ("DNg97", "oDN1"),
    ]:
        assert all(tag in cells0[i]["synonyms"] for i in groups[k])
    for k, tag in [
        ("GNG458", "CB0890"),
        ("DNg60", "DNg60"),
        ("DNg100", "DNg100"),
        ("DNg97", "DNg97"),
    ]:
        assert all(cells0[i]["flywireType"] == tag for i in groups[k])
    incoming = ["AN01B004", "DNge173"]
    outgoing = ["GNG458", "GNG108", "MN9"]
    choices = {}
    for k in sorted(set(oc) & set(ic)):
        row = [ic[k][name] for name in incoming] + [oc[k][name] for name in outgoing]
        if min(row) > 0 or k == "DNg61":
            choices[k] = row

    def counts(u, v):
        x = [db[i][j] for i in groups[u] for j in groups[v] if db[i][j]]
        assert sum(x) == ic[v][u]
        return dict(
            source=u,
            target=v,
            pairs=len(x),
            weight=sum(x),
            cut2=sum(a for a in x if a >= 2),
            cut5=sum(a for a in x if a >= 5),
            cut10=sum(a for a in x if a >= 10),
        )

    projections = [counts(u, v) for u, v in diagram + controls]
    for t in projections:
        print(t["source"], t["target"], t["pairs"], t["weight"], t["cut5"])
    print(
        "candidates",
        sum(min(v) > 0 for v in choices.values()),
        {k: r for k, r in choices.items() if min(r) >= 20},
    )
    # Simple paths over the figure arrows, no revisit of a cell type.
    path_summary = []

    def walk(chain, count):
        name = chain[-1]
        if name in ["MN9", "GNG458"]:
            path_summary.append(
                dict(
                    route=chain,
                    paths=sum(count.values()),
                    endpoints=[[int(ids[j]), z] for j, z in count.items() if z],
                )
            )
            return
        for u, v in diagram:
            if u != name or v in chain:
                continue
            walk(
                chain + [v],
                {j: sum(q for i, q in count.items() if db[i][j]) for j in groups[v]},
            )

    walk(["LgLG4"], dict.fromkeys(groups["LgLG4"], 1))
    assert all(v["paths"] > 0 for v in path_summary)
    print(len(chosen), len(edges), sum(v[2] for v in edges), len(path_summary))
    result = dict(
        source="MaleCNS v1.0 Traced",
        cells=cells0,
        groups=groups,
        legs=r,
        wiring=edges,
        figure=dict(
            arrows=diagram,
            counts=projections,
            incoming=incoming,
            outgoing=outgoing,
            alternatives=choices,
            chains=path_summary,
        ),
    )
    data = json.dumps(result, separators=(",", ":"), allow_nan=False) + "\n"
    p = out / "wiring.json"
    if "--check" in sys.argv:
        assert data == p.read_text()
    else:
        p.write_text(data)


if __name__ == "__main__":
    graph()
