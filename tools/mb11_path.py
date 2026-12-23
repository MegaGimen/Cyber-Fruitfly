"""Match both ends by cell names before comparing the published contact numbers."""
import csv, json, sys, struct
from pathlib import Path
from collections import defaultdict, Counter
from statistics import mean
from mb11_source import save, out, root


def data(p):
    return json.loads((root / p).read_text())


def main():
    authority = data("results/unified/mushroom/electrical.json")["anatomy"]
    known = data("results/unified/contact/contact_cells.json")["cells"]
    mb = data("learning/mushroom.json")
    task = ["MBON11", "PPL101", "CRE021", "AVLP727m"]
    by = {k: [] for k in task}
    d = root / "native_fly/graph"
    names = []
    idx = []
    with (d / "nodes.csv").open() as h:
        rows = csv.reader(h)
        next(rows)
        for i, row in enumerate(rows):
            name = row[3]
            if name in by:
                by[name].append(i)
            names.append(name)
            idx.append(int(row[1]))
    assert len(idx) == 165122
    keep = [i for v in by.values() for i in v]
    assert len(keep) == 11
    for i in by["AVLP727m"]:
        q = known[str(idx[i])]
        assert (
            q["index"] == i
            and "tk-frum" in q["synonyms"].lower()
            and q["dimorphism"] == "male-specific"
        )
    assert [idx[i] for i in by["MBON11"]] == mb["ids"]["mbon"][:2]
    assert [idx[i] for i in by["PPL101"]] == mb["ids"]["dan"][:2]
    assert set(mb["ids"]["kc"]).isdisjoint(idx[i] for i in keep)
    # Read only the relevant CSR rows, retaining every outgoing synapse count.
    sign = memoryview((root / "fly-brain/public/data/ntsign.bin").read_bytes()).cast(
        "f"
    )

    def read(f):
        assert f.read(6) == b"\x93NUMPY" and f.read(2) == b"\x01\0"
        fmt = struct.unpack("<H", f.read(2))[0]
        meta = f.read(fmt).decode()
        assert "False" in meta
        return f.tell()

    entries = []
    with (d / "ptr.npy").open("rb") as f:
        read(f)
        ptr = memoryview(f.read()).cast("q")
        assert len(ptr) == len(idx) + 1 and ptr[-1] == 25563197
    counts = {i: {} for i in keep}
    with (d / "post.npy").open("rb") as post, (d / "counts.npy").open("rb") as val:
        y = read(post)
        z = read(val)
        for i in keep:
            k, n = ptr[i], ptr[i + 1] - ptr[i]
            post.seek(y + 4 * k)
            val.seek(z + 2 * k)
            ends = memoryview(post.read(4 * n)).cast("I")
            weights = memoryview(val.read(2 * n)).cast("H")
            counts[i] = dict(zip(ends, weights))
            assert len(counts[i]) == n
            for j in keep:
                if j in counts[i]:
                    entries.append([i, j, counts[i][j]])

    def total(a, b):
        return sum(counts[i].get(j, 0) for i in by[a] for j in by[b])

    for a, bb, n in authority["maleCNS"]:
        b = "AVLP727m" if bb == "Tk-FruM" else bb
        assert total(a, b) == n
    assert all(sign[i] == -1 for k in ["MBON11", "CRE021"] for i in by[k])
    for j, k in enumerate(by["MBON11"]):
        for i, t in enumerate(by["PPL101"]):
            assert counts[t][k] == dict(mb["dm"][j])[i]
    competing = Counter()
    for i in by["CRE021"]:
        for dest, w in counts[i].items():
            competing[names[dest]] += w
    alternatives = sorted(k for k, n in competing.items() if n == 71)
    assert "AVLP727m" in alternatives
    matrix = {k: {h: total(k, h) for h in by} for k in by}
    paths = [
        [i, j, k, counts[i][j], counts[j][k]]
        for i in by["MBON11"]
        for j in by["CRE021"]
        for k in by["AVLP727m"]
        if j in counts[i] and k in counts[j]
    ]
    assert len(paths) > 0
    targets = Counter()
    for i in by["AVLP727m"]:
        for dest, w in counts[i].items():
            targets[names[dest]] += w
    cells = [
        dict(
            index=i,
            body=idx[i],
            label=names[i],
            sign=sign[i],
            out=sum(counts[i].values()),
        )
        for i in keep
    ]
    selected = {
        k: [
            [idx[i], counts[i][j], idx[j]]
            for i in by[k]
            for j in keep
            if j in counts[i]
        ]
        for k in by
    }
    save(
        out / "native.json",
        dict(
            cells=cells,
            by=by,
            entries=entries,
            matrix=matrix,
            male=authority["maleCNS"],
            alternatives=alternatives,
            paths=paths,
            throughout=selected,
            topTargets=targets.most_common(40),
        ),
    )
    save(root / "mushroom/nodes.json", dict(cells=cells, groups=by))
    print({k: [idx[i] for i in q] for k, q in by.items()})
    print(
        matrix,
        alternatives,
        "two-step paths",
        len(paths),
        "Tk reached",
        len({r[2] for r in paths}),
    )
    print("targets", targets.most_common(8))


if __name__ == "__main__":
    main()
