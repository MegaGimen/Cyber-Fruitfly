"""Separate lobula, tubercle and other LC10a inputs by their physical sites.
No segmentation data is uploaded. Each traced count is checked against CSR.
"""
from collections import defaultdict, Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib, json, csv, sys
import numpy as np
from optic_source import Cells, cache, graph, write, read
from malecns_sites import bundle, decode, mmh3, info


def postsyn(cell_type="LC10a", cell_count=275):
    sh = next(t["sharding"] for t in info["relationships"] if t["id"] == "body_post")

    def shard(b):
        raw = (b >> sh["preshift_bits"]).to_bytes(8, "little")
        return (
            mmh3.hash64(raw, x64arch=False, signed=False)[0] >> sh["minishard_bits"]
        ) & ((1 << sh["shard_bits"]) - 1)

    todo = defaultdict(list)
    with (graph / "nodes.csv").open() as fp:
        for q in csv.DictReader(fp):
            if q["type"] == cell_type:
                b = int(q["bodyId"])
                todo[shard(b)].append(b)

    def load(bodies):
        result = {}
        for body in bodies:
            buf = bundle("post", body)
            v = decode("post", body, buf)
            n = len(v["pre"])
            raw = np.frombuffer(buf, "<u4", count=n * 16, offset=8).reshape(n, 16)
            rec = np.column_stack([v["pre"], v["roi"], (raw[:, 13] >> 16) & 255])
            result[body] = (rec, hashlib.sha256(buf).hexdigest())
        return result

    rows = {}
    with ThreadPoolExecutor(max_workers=2) as pool:
        for i, x in enumerate(pool.map(load, todo.values())):
            rows.update(x)
            if i % 25 == 0:
                print("postsynaptic cells", len(rows), flush=True)
    assert len(rows) == cell_count
    return rows


def study():
    assert info["properties"][10]["id"] == "compartment_post"
    assert info["properties"][10]["enum_labels"][:3] == ["unknown", "axon", "dendrite"]
    roi = info["properties"][6]["enum_labels"]
    sites = postsyn()
    c = Cells()
    joined = Counter()
    branch_counts = Counter()
    expected = Counter()
    signal = hashlib.sha256()
    targets = np.array([t == "LC10a" for t in c.types])
    for start in range(0, len(c.post), 250000):
        hit = np.flatnonzero(targets[c.post[start : start + 250000]]) + start
        pre = np.searchsorted(c.ptr, hit, side="right") - 1
        expected.update(
            {
                (int(x), int(y)): int(n)
                for x, y, n in zip(pre, c.post[hit], c.counts[hit])
            }
        )
    census = defaultdict(Counter)
    details = defaultdict(Counter)
    headers = defaultdict(Counter)
    table = {}
    priors = read("tuning.json")["dendrites"]
    for b, (points, digest) in sorted(sites.items()):
        i = c.index[b]
        s = c.names[i][-1]
        signal.update(f"{b} {digest}\n".encode())
        local = Counter()
        for neighbor, region, anatomy in points:
            tag = roi[region]
            unit = tag.split("(")[0]
            j = c.index.get(neighbor)
            name = (c.types[j] or "untyped") if j is not None else "untraced"
            branch = unit if unit in ("LO", "AOTU") else "other"
            local["raw"] += 1
            headers[s][tag] += 1
            if j is not None:
                local[branch] += 1
                joined[j, i] += 1
                branch_counts[int(j), int(i), branch] += 1
                census[s][branch] += 1
                census[s]["dendrite"] += int(anatomy == 2)
                census[s]["axon"] += int(anatomy == 1)
                details[s, "traced"][name] += 1
                details[s, branch][name] += 1
                if anatomy == 2:
                    details[s, "dendrite"][name] += 1
            census[s]["raw"] += 1
            details[s, "raw_" + branch][name] += 1
        table[b] = dict(side=s, **local)
    print(
        "traced sites",
        sum(joined.values()),
        sum(expected.values()),
        len(joined),
        flush=True,
    )
    assert joined == expected
    for branch in ["LO", "AOTU", "other"]:
        cols = np.array(
            [
                (j, i, w)
                for (j, i, k), w in sorted(branch_counts.items())
                if k == branch
            ],
            dtype="<u4",
        )
        np.save(cache / ("LC10a_" + branch + ".npy"), cols, allow_pickle=False)
        assert int(cols[:, 2].sum()) == sum(census[s][branch] for s in "RL")
        signal.update(cols.tobytes())
    summary = {}
    for s in "RL":
        comparisons = {}
        for k in ["LO", "AOTU", "other", "dendrite", "traced", "raw_LO", "raw_AOTU"]:
            types = details[s, k]
            total = sum(types.values())
            if not total:
                continue
            ratios = [round(types[p["name"]] / total, 8) for p in priors]
            comparisons[k] = dict(
                sites=total,
                top=types.most_common(18),
                ratios=ratios,
                meanAbsoluteError=round(
                    sum(abs(v["male"] - r) for v, r in zip(priors, ratios))
                    / len(priors),
                    8,
                ),
            )
        summary[s] = dict(census=census[s], areas=headers[s], comparison=comparisons)
    print(summary["R"]["comparison"]["LO"], flush=True)
    write(
        "terminals.json",
        dict(
            bundleHash=signal.hexdigest(), observed=priors, sides=summary, cells=table
        ),
    )


if __name__ == "__main__":
    study()
