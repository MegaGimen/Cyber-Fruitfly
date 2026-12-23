"""Cross-check an immunochemical annotation against a male cell-type alias.
Count neural contacts without interpreting them as a behavioural switch."""
from npf_network import froot, group_list
from npf_areas import root, folder, save, writefile
from npf_proximity import emitters
from collections import Counter, defaultdict
import pyarrow.feather as ft
import numpy as np, csv, hashlib, json


def validated_female():
    file = root / "results/neural/female.tsv"
    digest = hashlib.sha256(file.read_bytes()).hexdigest()
    assert digest == "b214970b55d2fbe0853bba536fdcb9e28730f4eb7ab06f600491df795da683cd"
    capture = []
    immuno = []
    for row in csv.DictReader(file.open(), delimiter="\t"):
        hit = "Landayan" in row["known_nt_source"]
        if hit or row["cell_type"] in {"CB0060", "CB0066"}:
            capture.append(
                {
                    k: row[k]
                    for k in (
                        "root_id",
                        "side",
                        "cell_type",
                        "top_nt",
                        "known_nt",
                        "known_nt_source",
                        "supertype",
                    )
                }
            )
        if hit:
            immuno.append(row)
    assert len(immuno) == 2 and {x["cell_type"] for x in immuno} == {"CB0060"}
    assert {x["known_nt"] for x in immuno} == {"allatostatin-a"}
    return dict(sha256=digest, lookup=capture)


def table():
    keys = "bodyId type flywireType supertype somaSide superclass subclass entryNerve receptorType status".split()
    a = ft.read_table(froot / "annotations.feather", columns=keys, use_threads=False)
    a = a.filter(a["status"].to_numpy() == "Traced")
    z = {k: a[k].to_numpy() for k in keys}
    z["type"] = np.array([t or "?" for t in z["type"]], object)
    assert np.array_equal(
        z["bodyId"],
        np.fromfile(
            root / "fly-brain/public/data/neurons.bin", "<i8", offset=8, count=165122
        ),
    )
    z["sign"] = np.fromfile(root / "fly-brain/public/data/ntsign.bin", "<f4")
    for label, male in [("CB0060", "GNG101"), ("CB0066", "SMP745")]:
        f = z["flywireType"] == label
        assert f.sum() == 2 and np.array_equal(f, z["type"] == male)
    return z


class Edges:
    def __init__(self):
        self.a = table()
        self.names = self.a["type"]
        self.ids = self.a["bodyId"]
        self.by = defaultdict(list)
        for i, k in enumerate(self.names):
            self.by[k].append(i)
        self.ptr, self.dst, self.count = [
            np.load(root / "native_fly/graph" / (k + ".npy"), mmap_mode="r")
            for k in ("ptr", "post", "counts")
        ]
        assert self.count.sum(dtype=np.int64) == 124025046
        self.inv = {}

    def gather(self, cells):
        flag = np.zeros(len(self.ids), bool)
        for i in cells:
            if i not in self.inv:
                self.inv[i] = Counter()
                flag[i] = 1
        for x in range(0, len(self.dst), 300000):
            edge = np.flatnonzero(flag[self.dst[x : x + 300000]]) + x
            for i, j, n in zip(
                np.searchsorted(self.ptr, edge, side="right") - 1,
                self.dst[edge],
                self.count[edge],
            ):
                self.inv[int(j)][int(i)] += int(n)

    def out(self, i):
        x = slice(self.ptr[i], self.ptr[i + 1])
        result = Counter()
        for k, c in zip(self.dst[x], self.count[x]):
            result[int(k)] += int(c)
        return result

    def cell(self, i):
        return dict(
            body=int(self.ids[i]),
            name=self.names[i],
            side=self.a["somaSide"][i],
            flywire=self.a["flywireType"][i],
            suptype=self.a["supertype"][i],
            code=round(float(self.a["sign"][i]), 6),
        )

    def routes(self, X, Y):
        # Strong edges are filtered before pooling. One pivot cell, never
        # an upstream/downstream pair of merely similar cells.
        D = []
        L = Counter()
        R = Counter()
        for i in X:
            for j, c in self.out(i).items():
                if j in Y:
                    D.append([int(self.ids[i]), int(self.ids[j]), c])
                if j not in X and j not in Y and c >= 5:
                    L[j] += c
        for j in Y:
            for i, c in self.inv[j].items():
                if i not in X and i not in Y and c >= 5:
                    R[i] += c
        pivots = sorted(
            L.keys() & R.keys(), key=lambda k: (-min(L[k], R[k]), -L[k] - R[k], k)
        )
        return dict(
            total=sum(q[2] for q in D),
            direct=D,
            middle=[
                [
                    int(self.ids[k]),
                    self.names[k],
                    L[k],
                    R[k],
                    round(float(self.a["sign"][k]), 5),
                ]
                for k in pivots
            ],
        )

    def summarize(self, up, emit):
        a = self.a
        counts = Counter()
        sensory = Counter()
        detailed = Counter()
        for i, n in up.items():
            cl = a["superclass"][i] or "?"
            counts[cl] += n
            if "sensory" not in cl:
                continue
            sensory[self.names[i]] += n
            key = (
                cl,
                self.names[i],
                a["subclass"][i] or "-",
                a["entryNerve"][i] or "-",
                a["receptorType"][i] or "-",
                round(float(a["sign"][i]), 6),
            )
            detailed[key] += n
        return dict(
            total=sum(up.values()),
            all=counts,
            sensory=sum(sensory.values()),
            byType=sensory.most_common(),
            sources=[[*k, v] for k, v in detailed.most_common()],
            exits=emit,
        )

    def census(self, name):
        pair = self.by[name]
        together = Counter()
        per = {}
        for i in pair:
            together.update(self.inv[i])
            per[str(self.ids[i])] = self.summarize(self.inv[i], {})
        per["pooled"] = self.summarize(together, {})
        relay = defaultdict(list)
        for i in together:
            if self.a["superclass"][i] == "ascending_neuron":
                relay[self.names[i]].append(i)
        groups = {}
        for typ, ix in relay.items():
            up = Counter()
            exits = {}
            for i in ix:
                up.update(self.inv[i])
                exits[str(self.ids[i])] = [self.inv[j][i] for j in pair]
            groups[typ] = self.summarize(up, exits)
        order = sorted(groups, key=lambda t: (-sum(together[j] for j in relay[t]), t))
        screen = []
        for k in order:
            ix = relay[k]
            rec = groups[k]
            screen.append(
                dict(
                    type=k,
                    count=len(ix),
                    toPair=[sum(self.inv[j][i] for i in ix) for j in pair],
                    all=rec["total"],
                    sensory=rec["sensory"],
                    top=rec["byType"][:6],
                )
            )
        assert sum(sum(x["toPair"]) for x in screen) == per["pooled"]["all"].get(
            "ascending_neuron", 0
        )
        return (
            dict(emitters=[self.cell(j) for j in pair], inputs=per, above=screen),
            groups,
        )


def main():
    female = validated_female()
    g = Edges()
    groups = sorted(set(group_list() + emitters))
    g.gather([j for n in groups for j in g.by[n]])
    g.gather(
        {
            i
            for t in emitters
            for x in g.by[t]
            for i in g.inv[x]
            if g.a["superclass"][i] == "ascending_neuron"
        }
    )
    nfile = ft.read_table(
        froot / "neurotransmitters.feather",
        columns=["body", "predicted_nt", "predicted_nt_confidence", "consensus_nt"],
        use_threads=False,
    )
    candidates = nfile.filter(
        np.isin(nfile["body"].to_numpy(), [g.ids[j] for t in emitters for j in g.by[t]])
    ).to_pylist()
    assert len(candidates) == 6
    maps = {}
    sensory = {}
    for source in emitters:
        s, d = g.census(source)
        sensory[source] = d
        print(source, len(d), s["inputs"]["pooled"]["all"], s["above"][:3], flush=True)
        routes = {}
        for n in groups:
            if n == source:
                continue
            by = g.by
            routes[n] = dict(
                to=g.routes(by[source], by[n]), back=g.routes(by[n], by[source])
            )
        s["routes"] = routes
        maps[source] = s
        for n in (
            "5thsLNv_LNd6",
            "oviIN",
            "SMP712m",
            "SMP714m",
            "SIP128m",
            "ICL010m",
            "NPFL1-I",
        ):
            z = routes[n]
            print(
                n,
                z["to"]["total"],
                z["back"]["total"],
                len(z["to"]["middle"]),
                z["to"]["middle"][:2],
                flush=True,
            )
    save("convergence.json", dict(female=female, maleNT=candidates, labels=maps))
    writefile(
        "afferents.json",
        json.dumps(sensory, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        + "\n",
    )


if __name__ == "__main__":
    main()
