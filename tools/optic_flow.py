"""Directed graded propagation with unmodified MaleCNS contact counts.

The layer in Hoeller et al. Table S1 is a type-level ordering. Keep only
increasing-layer edges, divide by *all* traced input contacts to the receiver.
No inferred R7/R8 connections. Traced R1-R6 have a separate explicit test.
"""
import base64, csv, hashlib, json, re, sys
from collections import defaultdict, Counter
import numpy as np
from scipy.sparse import csr_matrix
from optic_source import Cells, cache, output, read, source, sheet, write

STEMS = ("L1", "L2", "L3", "R7", "R8", "R7d", "R8d", "HBeyelet")
VIEWS = ("L1vsL2", "signed12", "signed123", "signedInner", "tracedOuter", "tracedBoth")


def chart():
    s = source("LC10a_R.html").read_text()
    assert re.search(r"bodyId:\s*21065<", s)
    graphs = [
        json.JSONDecoder().raw_decode(s[m.end() :])[0]
        for m in re.finditer(r'Plotly\.newPlot\(\s*"[^"]+",\s*', s)
    ]

    def unpack(obj):
        return np.frombuffer(base64.b64decode(obj["bdata"]), obj["dtype"])

    vals = {r["name"]: float(unpack(r["y"])[0]) for r in graphs[0]}
    hv = unpack(graphs[1][1]["customdata"]).reshape(-1, 3)
    # The gallery groups R7d next to R7, unlike the spreadsheet order.
    vals["HBeyelet"] = vals.pop("H-B")
    assert len(hv) == 892 and set(vals) == set(STEMS)
    vals = {k: vals[k] for k in STEMS}
    return vals, hv


def maps():
    with (output / "columns.csv").open() as src:
        return {
            int(q["index"]): (int(q["hex1"]), int(q["hex2"]))
            for q in csv.DictReader(src)
            if q["hex1"]
        }


def subset(side):
    rows = sheet("2.xlsx")[1:]
    assert len(rows) == 697 and len(set(r[0][:-2] for r in rows)) == len(rows)
    return {
        k
        if side == "R"
        else k[:-1] + ("L" if k[-1] == "R" else "R"): (n, float(level), int(sign))
        for k, n, sign, _, level, *tail in rows
    }


def strength(c):
    # Avoid copying the full 25.6-million-edge graph as a dense array.
    den = np.zeros(c.n, dtype=np.int64)
    for start in range(0, len(c.post), 350000):
        h = slice(start, start + 350000)
        den += np.bincount(c.post[h], weights=c.counts[h], minlength=c.n).astype(
            np.int64
        )
    assert den.sum() == 124025046
    return den


def map_name(n, side):
    if n in (f"R7p_{side}", f"R7y_{side}", f"R7_unclear_{side}"):
        return "R7_" + side
    if n in (f"R8p_{side}", f"R8y_{side}", f"R8_unclear_{side}"):
        return "R8_" + side
    return n


def forward(c, layers, indices, den, lateral=False):
    # Partition by source so indices remain in CSR order. Identical full
    # denominators also apply if some rows will be silenced after this step.
    n = len(indices)
    index = np.full(c.n, -1, dtype=np.int32)
    index[indices] = np.arange(n)
    indegree = np.zeros(n, np.int32)
    blocks = []
    weights = []
    h = hashlib.sha256()
    totals = 0
    for base in range(0, c.n, 2500):
        edge = slice(c.ptr[base], c.ptr[min(c.n, base + 2500)])
        j = c.post[edge]
        if not len(j):
            continue
        pre = np.repeat(
            np.arange(base, min(c.n, base + 2500), dtype=np.int32),
            np.diff(c.ptr[base : min(c.n, base + 2500) + 1]),
        )
        good = (
            (np.isfinite(layers[pre]) & np.isfinite(layers[j]))
            if lateral
            else layers[pre] < layers[j]
        )
        if good.any():
            dest = j[good]
            pre = pre[good]
            w = c.counts[edge][good]
            h.update(
                np.column_stack((pre, dest, w)).astype("<u4", copy=False).tobytes()
            )
            totals += int(w.sum())
            blocks.append(index[dest])
            weights.append(w / den[dest])
            indegree += np.bincount(index[pre], minlength=n).astype(np.int32)
    ptr = np.r_[0, np.cumsum(indegree, dtype=np.int32)]
    mt = csr_matrix(
        (np.concatenate(weights), np.concatenate(blocks), ptr), shape=(n, n)
    )
    del blocks, weights
    mt.sort_indices()
    assert mt.has_canonical_format
    return mt.T.tocsr(), dict(
        neurons=n, pairs=mt.nnz, contacts=totals, sha256=h.hexdigest()
    )


class Pathways:
    def __init__(self, c, side, den, lateral=False):
        self.c = c
        self.side = side
        self.cols = maps()
        meta = subset(side)
        inst = [map_name(k, side) for k in c.names]
        layers = np.array([meta[k][1] if k in meta else np.nan for k in inst])
        self.gids = np.flatnonzero(np.isfinite(layers))
        self.n = len(self.gids)
        self.types = np.asarray([inst[i][:-2] for i in self.gids], dtype=object)
        self.groups = {}
        g = defaultdict(list)
        for i, k in enumerate(self.types):
            g[k].append(i)
        self.groups = {k: np.asarray(v) for k, v in g.items()}
        self.layer = layers[self.gids]
        self.sign = c.sign[self.gids].astype(np.float64)
        self.bodies = c.ids[self.gids]
        counts = Counter(inst)
        self.mismatches = {
            k: [v[0], counts[k]] for k, v in meta.items() if v[0] != counts[k]
        }
        self.M, self.summary = forward(c, layers, self.gids, den, lateral)
        self.summary.update(differences=self.mismatches, types=len(g))
        self.summary["differentSign"] = dict(
            Counter(inst[i] for i in self.gids if c.sign[i] != meta[inst[i]][2])
        )
        self.local = np.full(c.n, -1, dtype=np.int32)
        self.local[self.gids] = np.arange(self.n)
        self.start = np.concatenate([self.groups[k] for k in STEMS])
        assert set(self.start) == set(np.flatnonzero(self.layer == 0))
        self.columns = [self.cols.get(self.gids[j]) for j in self.start]
        self.valid = np.asarray([xy is not None for xy in self.columns])
        self.outer = []
        r16 = np.zeros(self.n)
        for i, name in enumerate(c.names):
            if name != "R1-R6_" + side or i not in self.cols:
                continue
            links, w = c.out(i)
            for j, count in zip(links, w):
                ix = self.local[j]
                if ix >= 0 and self.types[ix] in STEMS[:3]:
                    self.outer.append((i, ix, int(count), int(den[j])))
                    r16[ix] += c.sign[i] * count / den[j]
        self.r16 = r16
        self.summary["outer"] = dict(
            receptors=len(set(v[0] for v in self.outer)),
            pairs=len(self.outer),
            contacts=sum(v[2] for v in self.outer),
            Lcells=int(np.count_nonzero(r16)),
        )
        self.summary["origins"] = {k: len(self.groups[k]) for k in STEMS}
        self.summary["unlocated"] = dict(Counter(self.types[self.start[~self.valid]]))

    def propagate(self):
        # First eight columns are unsigned anatomy. Signed changes use the
        # presynaptic transmitter annotation of each cell, not a type majority.
        z = np.zeros((self.n, 2 * len(STEMS) + 1))
        for k, name in enumerate(STEMS):
            ix = self.groups[name]
            z[ix, k] = 1
            z[ix, k + len(STEMS)] = 1
        z[:, -1] = self.r16
        # The gross anatomical estimate includes unlocated cells as in the
        # source study. A separate image projection requires a physical direction.
        total = z.copy()
        energy = []
        for k in range(10):
            z[:, len(STEMS) :] *= self.sign[:, None]
            z = self.M @ z
            total += z
            energy.append(
                round(float(np.sum(z[self.groups["LC10a"], : len(STEMS)])), 11)
            )
        self.summary["LC10aPathMass"] = energy
        return total


def polarity(f):
    z = f.propagate()
    labels = sheet("3.xlsx", "contrast selectivity")
    assert labels[0][:2] == ("Neuron type", "Contrast selectivity")
    table = []
    for key, response, *ref in labels[1:]:
        if key in STEMS or response not in ("ON", "OFF"):
            continue
        types = [
            k
            for k in f.groups
            if k == key
            or (key.endswith("*") and k.startswith(key[:-1]) and "unclear" not in k)
        ]
        if not types:
            continue
        # Median within a neuron type, e.g. T4a. Equal weight per type for T4*.
        x = np.stack([np.median(z[f.groups[k]], axis=0) for k in types])
        raw = x[:, :8]
        weight = np.mean(
            raw / np.maximum(1e-12, raw.sum(axis=1, keepdims=True)), axis=0
        )
        v = x[:, 8:-1].mean(axis=0)
        net = x[:, -1].mean()
        vals = [
            weight[0] - weight[1],
            -sum(v[:2]),
            -sum(v[:3]),
            -sum(v[:3]) + sum(v[3:]),
            net,
            net + sum(v[3:]),
        ]
        table.append(
            dict(
                key=key,
                types=types,
                expected=response,
                study=ref[0],
                unsigned=weight.round(9).tolist(),
                signed=v.round(9).tolist(),
                prediction=np.round(vals, 10).tolist(),
            )
        )
    assert len(table) == 54
    results = {}
    for i, k in enumerate(VIEWS):
        pred = [
            np.sign(t["prediction"][i]) * (1 if t["expected"] == "ON" else -1)
            for t in table
        ]
        results[k] = dict(
            correct=pred.count(1),
            silent=[t["key"] for t, r in zip(table, pred) if r == 0],
            reversed=[t["key"] for t, r in zip(table, pred) if r < 0],
        )
    return dict(graph=f.summary, signs=results, measurements=table)


def build():
    c = Cells()
    den = strength(c)
    result = dict(views=VIEWS, origins=STEMS, sides={})
    for side in "RL":
        f = Pathways(c, side, den)
        x = polarity(f)
        result["sides"][side] = x
        print(
            side,
            f.summary["pairs"],
            f.summary["contacts"],
            f.summary["outer"],
            {k: v["correct"] for k, v in x["signs"].items()},
            flush=True,
        )
        del f
    write("flow.json", result)


if __name__ == "__main__":
    build()
