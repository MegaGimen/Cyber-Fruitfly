"""Measure four LPLC2 input regions, without assigning a layer from type."""
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from collections import defaultdict, Counter
from scipy.sparse import csr_matrix
from malecns_sites import bundle, decode, info, mmh3
from radial_voltage import Data
from radial_data import save, cache
import hashlib


def read_sites(ids):
    sh = next(t["sharding"] for t in info["relationships"] if t["id"] == "body_post")
    groups = defaultdict(list)
    for j, n in enumerate(ids):
        b = int(n)
        h = mmh3.hash64(
            (b >> sh["preshift_bits"]).to_bytes(8, "little"),
            x64arch=False,
            signed=False,
        )[0]
        groups[(h >> sh["minishard_bits"]) & ((1 << sh["shard_bits"]) - 1)].append(
            (j, b)
        )

    def load(tasks):
        pieces = []
        for j, b in tasks:
            data = bundle("post", b)
            v = decode("post", b, data)
            layers = (
                np.frombuffer(data, "<u4", count=16 * len(v["id"]), offset=8).reshape(
                    -1, 16
                )[:, 13]
                & 255
            )
            pieces.append(
                (
                    j,
                    np.column_stack([v["pre"], v["roi"], layers]),
                    hashlib.sha256(data).hexdigest(),
                )
            )
        return pieces

    records = []
    with ThreadPoolExecutor(max_workers=2) as pool:
        for k, output in enumerate(pool.map(load, groups.values())):
            records.extend(output)
            if k % 25 == 0:
                print("post regions", len(records), flush=True)
    assert len(records) == len(ids)
    return sorted(records)


def build():
    assert info["properties"][8]["id"] == "optic_layer"
    assert info["properties"][6]["enum_labels"][45:47] == ["LOP(L)", "LOP(R)"]
    g = Data()
    d = g.d
    ix = np.flatnonzero(d["loomType"] == "LPLC2")
    records = read_sites(d["loomBody"][ix])
    h = hashlib.sha256()
    for j, q, x in records:
        h.update(f"{int(d['loomBody'][ix[j]])} {x}\n".encode())
    report = dict(count=len(records), sha256=h.hexdigest())
    outputs = dict(ids=d["loomBody"][ix])
    for k in ("T", "LPi"):
        bank = dict(zip(d[k + "Body"], range(len(d[k]))))
        data = Counter()
        layers = defaultdict(Counter)
        for j, q, z in records:
            for n, roi, layer in q:
                if n not in bank:
                    continue
                x = bank[n]
                side = d["loomSide"][ix[j]]
                l = (
                    int(layer)
                    if int(roi) == (45 if side == "L" else 46) and 0 < layer <= 4
                    else 0
                )
                data[j, l, x] += 1
                layers[d[k + "Type"][x]][l] += 1
        entries = np.array(
            [(*triple, w) for triple, w in sorted(data.items())], dtype="<u4"
        )
        post, layer, pre, w = entries.T
        full = csr_matrix((w.astype(np.int32), (post, pre)), shape=(len(ix), len(bank)))
        assert (full != g.layer(k + "_loom")[ix]).nnz == 0
        tagged = np.zeros((len(ix), 5), int)
        np.add.at(tagged, (post, layer), w)
        summary = {
            str(name): [v[j] for j in range(5)] for name, v in sorted(layers.items())
        }
        report[k] = dict(
            sites=int(w.sum()),
            byLayer=tagged.sum(0).tolist(),
            columns=summary,
            allFour=int((tagged[:, 1:] > 0).all(1).sum()),
            fingerprint=hashlib.sha256(entries.tobytes()).hexdigest(),
        )
        outputs[k] = entries
        print(
            k,
            report[k]["sites"],
            report[k]["allFour"],
            report[k]["byLayer"],
            flush=True,
        )
    np.savez(cache / "radial_sites.npz", **outputs)
    save("layers.json", report)


if __name__ == "__main__":
    build()
