"""Store the complete L1 and L2 projections and their optical axes.
A second matrix enumerates measured chemical relays from LC4/LPLC2 to GF.
"""
from collections import Counter, defaultdict
from radial_data import save, root, cache, report
from optic_flow import strength
from optic_source import Cells, read
from radial_voltage import Data
import numpy as np
import hashlib, json, base64, sys


def write(name, obj):
    p = root / "radial" / (name + ".json")
    raw = json.dumps(obj, separators=(",", ":"), allow_nan=False) + "\n"
    if "--check" in sys.argv:
        assert p.read_text() == raw
    else:
        p.write_text(raw)


def profile(d):
    scale = json.loads((report / "lc4.json").read_text())
    ref = next(x for x in scale if x["input"] == dict(az=-45, rv=40, mode="dark"))
    generated = json.loads((report / "velocity.json").read_text())
    specs = {}
    for k, v in read("lamina.json")["cells"].items():
        specs[k] = [v[key] for key in ["tauV", "tauY", "w", "g", "dark", "bright"]]
    names = []
    for off, side in [(0, "L"), (879, "R")]:
        z = np.load(cache / f"LC4_{side}.npz")
        assert (
            generated[side]["sha256"]
            == hashlib.sha256(z["terms"].astype("<f4").tobytes()).hexdigest()
        )
        array = z["terms"][:2].transpose(1, 0, 2).astype("<f4").tobytes()
        names.append(
            dict(
                side=side,
                start=off,
                n=len(z["angles"]),
                cells=z["gid"].tolist(),
                hash=hashlib.sha256(array).hexdigest(),
                data=base64.b64encode(array).decode(),
            )
        )
    assert sorted(names[0]["cells"] + names[1]["cells"]) == sorted(
        d["loom"][d["loomType"] == "LC4"]
    )
    write(
        "velocity",
        dict(units=specs, profile=names, scale=ref["result"]["both"]["maximum"]),
    )


def bridge(c, data):
    # All one-interneuron paths, with and without previously represented
    # interneurons tagged separately. Never count the same direct edge twice.
    den = strength(c)
    ix = np.isin(data["loomType"], ["LC4", "LPLC2"])
    src = data["loom"][ix]
    target = data["gf"]
    ends = {i: j for j, i in enumerate(target)}
    tag = np.zeros(c.n, bool)
    tag[target] = True
    intermediate = defaultdict(list)
    for j in range(0, len(c.post), 270000):
        hit = np.flatnonzero(tag[c.post[j : j + 270000]]) + j
        send = np.searchsorted(c.ptr, hit, side="right") - 1
        for i, p in zip(send, hit):
            intermediate[i].append((ends[c.post[p]], int(c.counts[p])))
    receivers = defaultdict(list)
    for j, i in enumerate(src):
        pp, n = c.out(i)
        for h, w in zip(pp, n):
            if h in intermediate:
                receivers[h].append((j, int(w)))
    known = json.loads((root / "motor/projections.json").read_text())["groups"]
    exclude = set(known["gf"] + known["gfDrive"] + known["axo"] + known["loom"])
    rows = []
    pre = defaultdict(Counter)
    post = defaultdict(Counter)
    mass = defaultdict(Counter)
    for k, recv in sorted(receivers.items()):
        name = c.types[k] or "untyped"
        used = int(k) not in exclude
        side = (c.names[k] or "?")[-1]
        row = dict(
            gid=int(k),
            body=int(c.ids[k]),
            type=name,
            side=side,
            sign=float(c.sign[k]),
            available=int(den[k]),
            include=used,
            inputs=recv,
            outputs=intermediate[k],
        )
        rows.append(row)
        for i, w in recv:
            pre[name][c.names[src[i]]] += w
            for j, q in intermediate[k]:
                strength0 = float(w * q * c.sign[k] / den[k])
                mass[name][c.names[src[i]] + ">" + c.names[target[j]][-1]] += strength0
        for j, q in intermediate[k]:
            post[name][c.names[target[j]][-1]] += q
    stat = {}
    for typ in sorted(mass):
        stat[typ] = dict(
            pre=pre[typ],
            post=post[typ],
            paths={k: round(v, 7) for k, v in sorted(mass[typ].items())},
        )
    save(
        "relays.json",
        dict(direct=target.tolist(), relays=rows, types=stat),
        compact=True,
    )
    selected = [r for r in rows if r["include"]]
    print("eligible", len(selected), "of", len(rows))
    matrix = np.zeros((2, len(src)))
    sums = defaultdict(lambda: np.zeros_like(matrix))
    for r in selected:
        for j, n in r["outputs"]:
            for i, w in r["inputs"]:
                x = r["sign"] * n * w / r["available"]
                matrix[j, i] += x
                sums[r["type"]][j, i] += x
    for k in ["PVLP151", "AMMC-A1", "PVLP122", "DNp11"]:
        print(k, stat.get(k), flush=True)
    part = dict(
        all=matrix.tolist(),
        **{k: sums[k].tolist() for k in ["PVLP151", "PVLP122", "AMMC-A1", "DNp11"]},
    )
    write("relays", dict(src=src.tolist(), dst=target.tolist(), map=part))


if __name__ == "__main__":
    d = Data().d
    profile(d)
    bridge(Cells(), d)
