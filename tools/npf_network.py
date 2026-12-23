"""Connectivity controls for the area-only ranking. Counts are contact
totals, not functional measurements or peptide release weights."""
from npf_areas import folder, root, save, acquire, bundle, decode
import numpy as np, json, csv, hashlib
from collections import Counter, defaultdict
from pathlib import Path
import pyarrow.feather as ft

froot = root / "doomfly/connectome_data/malecns_v1"


def annotation():
    c = ft.read_table(
        froot / "annotations.feather",
        columns=[
            "status",
            "bodyId",
            "type",
            "instance",
            "superclass",
            "somaSide",
            "dimorphism",
            "fruDsx",
        ],
        use_threads=False,
    )
    c = c.filter(c["status"].to_numpy() == "Traced")
    a = {k: c[k].to_numpy() for k in c.column_names[1:]}
    a["type"] = np.array([x or "?" for x in a["type"]], object)
    assert np.array_equal(
        a["bodyId"],
        np.fromfile(
            root / "fly-brain/public/data/neurons.bin", "<i8", count=165122, offset=8
        ),
    )
    return a


def group_list():
    data = (
        json.loads((folder / "ranks.json").read_text())[:10]
        + json.loads((folder / "ring_groups.json").read_text())[:8]
    )
    return [
        "oviIN",
        "5thsLNv_LNd6",
        "NPFL1-I",
        "AstA1",
        "SIP128m",
        *sorted(set(a["type"] for a in data)),
    ]


class Graph:
    def __init__(self):
        self.a = annotation()
        self.types = self.a["type"]
        self.names = group_list()
        ptr, q, w = [
            np.load(root / "native_fly/graph" / (k + ".npy"), mmap_mode="r")
            for k in ["ptr", "post", "counts"]
        ]
        self.ptr = ptr
        self.post = q
        self.count = w
        n = len(ptr) - 1
        num = np.full(n, -1, int)
        for k, s in enumerate(self.names):
            num[self.types == s] = k
        self.n = n
        self.outgoing5 = np.zeros(n, int)
        self.incoming5 = np.zeros(n, int)
        self.ascending5 = np.zeros(n, int)
        self.incoming = np.zeros(n, int)
        self.outgoing = np.zeros(n, int)
        self.partners = np.zeros((n, len(self.names)), np.int32)
        self.ascending = self.a["superclass"] == "ascending_neuron"
        for z in range(0, n, 2000):
            stop = min(n, z + 2000)
            sl = slice(ptr[z], ptr[stop])
            pre = np.repeat(np.arange(z, stop), np.diff(ptr[z : stop + 1]))
            after = q[sl]
            ct = w[sl]
            ok = ct >= 5
            self.incoming5 += np.bincount(after[ok], minlength=n)
            self.outgoing5 += np.bincount(pre[ok], minlength=n)
            self.ascending5 += np.bincount(after[ok & self.ascending[pre]], minlength=n)
            self.incoming += np.bincount(after, weights=ct, minlength=n).astype(int)
            self.outgoing += np.bincount(pre, weights=ct, minlength=n).astype(int)
            col = num[after]
            inc = col >= 0
            np.add.at(self.partners, (pre[inc], col[inc]), ct[inc])
        assert sum(self.incoming) == sum(self.outgoing) == 124025046

    def cell(self, j):
        return dict(
            index=int(j),
            body=int(self.a["bodyId"][j]),
            name=self.a["instance"][j],
            type=self.types[j],
            className=self.a["superclass"][j],
            side=self.a["somaSide"][j],
            fru=self.a["fruDsx"][j],
            category=self.a["dimorphism"][j],
            into5=int(self.incoming5[j]),
            out5=int(self.outgoing5[j]),
            up5=int(self.ascending5[j]),
            synapses=dict(zip(self.names, self.partners[j].tolist())),
        )

    def summary(self):
        a = self.a
        pc = np.array([k.startswith("pC1") for k in self.types])
        o = self.partners[:, 0]
        clock = self.partners[:, 1]
        tie = np.flatnonzero((o > 0) & (clock > 0))
        common = [self.cell(i) for i in tie]
        up = self.ascending5 / np.maximum(self.incoming5, 1)
        ratio = np.abs(np.log((self.incoming5 + 1) / 18)) + np.abs(
            np.log((self.outgoing5 + 1) / 59)
        )
        active = (a["superclass"] == "cb_intrinsic") & (a["dimorphism"] == None)
        # No connection to a male-specific putative NPF type enters this
        # search. Retain a second list without assuming the clock partner.
        first = np.flatnonzero(active & ((clock + o) > 0) & (up > 0.50))
        second = np.flatnonzero(active & (o >= 5) & (self.ascending5 > 0))
        sets = {}
        for name, ix in [("majority", first), ("noClock", second)]:
            subset = sorted(ix, key=lambda j: (float(ratio[j]), int(j)))
            sets[name] = dict(
                n=len(ix),
                first=[
                    dict(self.cell(j), deviation=round(float(ratio[j]), 6))
                    for j in subset[:40]
                ],
            )
        stream = {}
        for i, k in enumerate(self.names):
            old = np.flatnonzero(self.types == k)
            upstream = self.partners[:, i]
            pre = Counter()
            down = Counter()
            for j in np.flatnonzero(upstream):
                pre[self.types[j]] += int(upstream[j])
            for j in old:
                p = slice(self.ptr[j], self.ptr[j + 1])
                for h, c in zip(self.post[p], self.count[p]):
                    down[self.types[h]] += int(c)
            stream[k] = dict(
                count=len(old),
                input=int(self.incoming[old].sum()),
                output=int(self.outgoing[old].sum()),
                pC1=int(upstream[pc].sum()),
                fruMarked=int(
                    upstream[
                        pc
                        & np.array(
                            [
                                "fru" in str(x) or "coexpress" in str(x)
                                for x in a["fruDsx"]
                            ]
                        )
                    ].sum()
                ),
                toPAM=sum(v for tag, v in down.items() if tag.startswith("PAM")),
                toPPL=sum(v for tag, v in down.items() if tag.startswith("PPL1")),
                toMBON=sum(v for tag, v in down.items() if tag.startswith("MBON")),
                strongPre=pre.most_common(24),
                strongPost=down.most_common(24),
                fromTypes={t: pre[t] for t in self.names},
                toTypes={t: down[t] for t in self.names},
                toDNa02=down["DNa02"],
            )
            p = stream[k]
            print(
                k,
                len(old),
                p["pC1"],
                p["toPAM"],
                p["toPPL"],
                p["toMBON"],
                p["toTypes"]["oviIN"],
                pre.most_common(3),
                flush=True,
            )
        print("anchors", len(common), "filters", len(first), len(second), flush=True)
        for key, v in sets.items():
            print(
                key,
                [(z["name"], z["into5"], z["up5"], z["out5"]) for z in v["first"][:10]],
            )
        record = dict(pC1Count=int(pc.sum()), both=common, screen=sets, streams=stream)
        save("network.json", record)


if __name__ == "__main__":
    Graph().summary()
