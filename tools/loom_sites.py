"""Which presynaptic cells contact the LC4 dendrites? Independently
reconcile all MaleCNS raw sites in the 126 bundles with the local matrix.
"""
from optic_terminal import postsyn, info
from optic_source import Cells, cache
from radial_data import save
from collections import defaultdict, Counter
import numpy as np, hashlib


def build():
    sites = postsyn("LC4", 126)
    c = Cells()
    roi = info["properties"][6]["enum_labels"]
    joined = Counter()
    groups = Counter()
    expected = Counter()
    sign = hashlib.sha256()
    headers = defaultdict(Counter)
    layers = defaultdict(Counter)
    types = defaultdict(Counter)
    cells = {}
    flags = np.array([s == "LC4" for s in c.types])
    for start in range(0, len(c.post), 250000):
        hit = np.flatnonzero(flags[c.post[start : start + 250000]]) + start
        idx = np.searchsorted(c.ptr, hit, side="right") - 1
        for a, b, v in zip(idx, c.post[hit], c.counts[hit]):
            expected[int(a), int(b)] = int(v)
    for b, (data, digest) in sorted(sites.items()):
        sign.update(f"{b} {digest}\n".encode())
        i = c.index[b]
        s = c.names[i][-1]
        tot = Counter()
        for pre, r, part in data:
            part = int(part)
            tag = roi[r]
            short = tag.split("(")[0]
            loc = short if short in ("LO", "PVLP") else "other"
            headers[s][tag] += 1
            tot["raw"] += 1
            if pre not in c.index:
                continue
            j = c.index[pre]
            joined[j, i] += 1
            groups[j, i, loc, part] += 1
            tot[loc] += 1
            name = c.types[j] or "untyped"
            types[s, loc][name] += 1
            layers[s][f"{loc}:{part}"] += 1
        cells[int(b)] = dict(side=s, **tot)
    assert expected == joined
    collections = {}
    for k in ["LO", "PVLP", "other"]:
        arr = np.array(
            [(j, i, n, q) for (j, i, t, q), n in sorted(groups.items()) if t == k],
            dtype="<u4",
        ).reshape(-1, 4)
        digest = hashlib.sha256(arr.tobytes()).hexdigest()
        np.save(cache / ("LC4_" + k + ".npy"), arr, allow_pickle=False)
        collections[k] = dict(sites=int(arr[:, 2].sum()), sha256=digest)
        print(k, collections[k]["sites"], types["L", k].most_common(12), flush=True)
    x = {
        s: dict(
            regions=headers[s],
            zones=layers[s],
            types={k: types[s, k].most_common(35) for k in collections},
        )
        for s in "LR"
    }
    save(
        "lc4_sites.json",
        dict(
            hash=sign.hexdigest(),
            matrix=collections,
            sides=x,
            cells=cells,
            verified=sum(joined.values()),
            pairs=len(joined),
        ),
    )


if __name__ == "__main__":
    build()
