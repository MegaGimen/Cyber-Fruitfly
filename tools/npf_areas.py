"""Candidate anatomy first. No use of chemical partners or behaviour scores
in the ranking. Normalized fractions count synaptic contacts, not boutons.
"""
from optic_source import cache, root
from malecns_sites import mmh3, info, bundle, decode
from collections import defaultdict, Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np, os, csv, io, hashlib, sys, json
import pyarrow.feather as ft
from statistics import median

folder = root / "results/unified/thirst"


def writefile(k, s):
    if "--check" in sys.argv:
        assert (folder / k).read_text() == s, k
    else:
        folder.mkdir(exist_ok=True, parents=True)
        (folder / k).write_text(s)


def save(k, v):
    writefile(k, json.dumps(v, ensure_ascii=False, indent=2, allow_nan=False) + "\n")


def annotation():
    p = root / "doomfly/connectome_data/malecns_v1"
    cols = (
        "bodyId type status dimorphism fruDsx somaSide somaLocation superclass".split()
    )
    a = ft.read_table(p / "annotations.feather", columns=cols, use_threads=False)
    x = ft.read_table(
        p / "neurotransmitters.feather",
        columns=["body", "consensus_nt"],
        use_threads=False,
    )
    code = dict(zip(x.column(0).to_numpy(), x.column(1).to_pylist()))
    a = a.filter(a["status"].to_numpy() == "Traced")
    b = a["bodyId"].to_numpy()
    assert np.array_equal(
        b,
        np.fromfile(
            root / "fly-brain/public/data/neurons.bin", "<i8", count=165122, offset=8
        ),
    )
    out = []
    for j, k in enumerate(a["dimorphism"].to_numpy()):
        ctl = a["type"][j].as_py() in ["AstA1", "oviIN", "NPFL1-I"]
        if not ctl and (
            k not in ["male-specific", "potentially male-specific"]
            or a["superclass"][j].as_py() != "cb_intrinsic"
        ):
            continue
        d = {x: a[x][j].as_py() for x in cols}
        out.append(
            dict(
                row=j,
                body=int(b[j]),
                type=d["type"] or "?",
                side=d["somaSide"] or "?",
                soma=d["somaLocation"],
                nt=code.get(b[j]) or "?",
                fru=d["fruDsx"] or "-",
                category="reference" if ctl else d["dimorphism"],
            )
        )
    assert len(out) == 1166
    return out


def acquire(ids, tag):
    sh = next(k["sharding"] for k in info["relationships"] if k["id"] == "body_" + tag)
    regions = info["properties"][6]["enum_labels"]
    assert regions[69:71] == ["SMP(L)", "SMP(R)"]
    shards = defaultdict(list)
    for i in ids:
        h = mmh3.hash64(
            (int(i) >> sh["preshift_bits"]).to_bytes(8, "little"),
            x64arch=False,
            signed=False,
        )[0]
        shards[(h >> sh["minishard_bits"]) & ((1 << sh["shard_bits"]) - 1)].append(
            int(i)
        )

    def sample(b):
        out = {}
        for i in b:
            try:
                raw = bundle(tag, i)
            except AssertionError:
                # Missing-at-source sites are retained and later cross-checked with the graph.
                out[i] = ({}, None)
                continue
            q = decode(tag, i, raw)
            out[i] = (
                dict(Counter(regions[j] for j in q["roi"])),
                hashlib.sha256(raw).hexdigest(),
            )
        return out

    result = {}
    mark = 0
    with ThreadPoolExecutor(max_workers=2) as pool:
        for d in pool.map(sample, shards.values()):
            result.update(d)
            if len(result) // 100 > mark:
                mark = len(result) // 100
                print(tag, len(result), len(ids), flush=True)
    return result


def main():
    cells = annotation()
    ids = [q["body"] for q in cells]
    for tag in ["pre", "post"]:
        vals = acquire(ids, tag)
        for r in cells:
            c, h = vals[r["body"]]
            r[tag] = c
            r[tag + "hash"] = h
            r[tag + "N"] = sum(c.values())
    print("done", flush=True)
    ptr, q, w = [
        np.load(root / "native_fly/graph" / (n + ".npy"), mmap_mode="r")
        for n in ["ptr", "post", "counts"]
    ]
    den = np.zeros(len(ptr) - 1, np.int64)
    for i in range(0, len(q), 250000):
        den += np.bincount(
            q[i : i + 250000], weights=w[i : i + 250000], minlength=len(den)
        ).astype(np.int64)
    grouped = defaultdict(list)
    for a in cells:
        j = a["row"]
        assert a["preN"] >= w[ptr[j] : ptr[j + 1]].sum() and a["postN"] >= den[j]
        for key in ["pre", "post"]:
            for reg in [
                "SMP(L)",
                "SMP(R)",
                "CRE(L)",
                "CRE(R)",
                "GNG",
                "gL(L)",
                "gL(R)",
            ]:
                a[key + reg] = a[key].get(reg, 0)
        hemi = a["side"]
        active = a["pre"].get("CRE(" + hemi + ")", 0) / max(a["preN"], 1)
        l, r = [a["post"].get(k, 0) / max(a["postN"], 1) for k in ["SMP(L)", "SMP(R)"]]
        a["score"] = round((l * r * active) ** (1 / 3), 9)
        a["left"] = round(l, 9)
        a["right"] = round(r, 9)
        a["cre"] = round(active, 9)
        if a["category"] != "reference":
            grouped[a["type"]].append(a)
    result = []
    for t, rows in grouped.items():
        result.append(
            dict(
                type=t,
                n=len(rows),
                median=round(float(median(q["score"] for q in rows)), 8),
                sides=Counter(q["side"] for q in rows),
                fru=Counter(q["fru"] for q in rows),
                nt=Counter(q["nt"] for q in rows),
            )
        )
    result.sort(key=lambda r: -r["median"])
    for t in result[:10]:
        print(t, flush=True)
    save("ranks.json", result)
    refs = []
    for a in cells:
        if a["category"] == "reference":
            refs.append(a)
    save("reference.json", refs)
    b = io.StringIO()
    rows = [
        {k: v for k, v in r.items() if k not in ["pre", "post"]}
        for r in sorted(cells, key=lambda r: -r["score"])
    ]
    tab = csv.DictWriter(b, fieldnames=list(rows[0].keys()), lineterminator="\n")
    tab.writeheader()
    tab.writerows(rows)
    writefile("areas.csv", b.getvalue())


if __name__ == "__main__":
    main()
