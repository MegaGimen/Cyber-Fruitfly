"""Screen all traced MxLbN afferents, not just the named taste groups."""

from bitter_contacts import header, vectors, names, src
from bitter_source import root, save
from collections import Counter, defaultdict
from pathlib import Path
import hashlib, sys, json, csv

out = root / "results/unified/labial"
targets = ["LB3b", "LB3c", "MN4a", "MN4b", "MN6", "MN9", "MN7", "MN8"]


def annotations():
    import pyarrow as pa, pyarrow.feather as ft, pyarrow.compute as pc

    pa.set_cpu_count(1)
    raw = "doomfly/connectome_data/malecns_v1/annotations.feather"
    source = json.loads((root / "tools/inputs.json").read_text())[raw]
    with (root / raw).open("rb") as f:
        assert hashlib.file_digest(f, "sha256").hexdigest() == source["sha256"]
    cols = [
        "bodyId",
        "superclass",
        "type",
        "status",
        "entryNerve",
        "synonyms",
        "receptorType",
        "instance",
        "class",
        "rootSide",
        "flywireType",
        "subclass",
        "matchingNotes",
    ]
    a = ft.read_table(root / raw, columns=cols, memory_map=True, use_threads=False)
    a = a.filter(pc.equal(a["status"], "Traced"))
    a = a.append_column("index", pa.array(range(a.num_rows)))
    assert a.num_rows == 165122
    a = a.filter(
        pc.and_(
            pc.match_substring(a["superclass"], "sensory"),
            pc.equal(a["entryNerve"], "MxLbN"),
        )
    )
    assert a.num_rows == 1393
    hits = {}
    for key in ["type", "instance", "synonyms", "matchingNotes", "flywireType"]:
        tag = pc.match_substring_regex(
            a[key],
            "(?i)(?:^|[^a-z])(?:[sm]d[- _]L(?:$|[^a-z])|single.dendritic|sdLabell|labellar organ)",
        )
        hits[key] = a["bodyId"].filter(tag).to_pylist()
    ptr, body, nt, sign = vectors()
    selected = {}
    for q in a.to_pylist():
        i = q["index"]
        assert q["bodyId"] == body[i] and "sensory" in q["superclass"]
        selected[i] = [
            body[i],
            q["type"],
            q["class"],
            q["subclass"],
            q["rootSide"],
            q["flywireType"],
            names[nt[i]],
            sign[i],
        ]
    print("MxLbN", len(selected), hits, Counter(x[-2] for x in selected.values()))
    save(
        out / "afferents.json",
        dict(
            source=source,
            labels=hits,
            fields=[
                "body",
                "type",
                "class",
                "subclass",
                "side",
                "flywireType",
                "predictedNT",
                "modelSign",
            ],
            rows=selected,
        ),
    )


def contacts():
    import numpy as np

    raw = json.loads((out / "afferents.json").read_text())
    panel = {int(i): r for i, r in raw["rows"].items()}
    ptr, body, nt, sign = vectors()
    p = np.asarray(ptr)
    ends = defaultdict(list)
    valid = np.zeros(len(body), dtype=bool)
    with (src / "nodes.csv").open() as f:
        for i, r in enumerate(csv.DictReader(f)):
            assert int(r["bodyId"]) == body[i]
            typ = r["type"]
            if typ in targets:
                ends[typ].append(i)
            if i in panel:
                assert typ == (panel[i][1] or "")
            valid[i] = not ("sensory" in r["superclass"] or "motor" in r["superclass"])
    assert all(ends[k] for k in targets)
    assert all(not valid[i] for ids in ends.values() for i in ids)
    targetOf = {i: k for k, ids in ends.items() for i in ids}
    take = np.zeros(len(body), dtype=np.uint8)
    for i in targetOf:
        take[i] = 1
    via = defaultdict(lambda: defaultdict(list))
    direct = defaultdict(lambda: defaultdict(list))
    reverse = defaultdict(lambda: defaultdict(list))
    initial = defaultdict(list)
    with (
        (src / "post.npy").open("rb") as dest,
        (src / "counts.npy").open("rb") as counts,
    ):
        assert header(dest, "<i4") == header(counts, "<u2") == ptr[-1]
        dpos = dest.tell()
        cpos = counts.tell()
        # One forward pass for all possible intermediates. Each pair is unique.
        for first in range(0, ptr[-1], 262144):
            n = min(262144, ptr[-1] - first)
            dst = np.fromfile(dest, "<i4", count=n)
            w = np.fromfile(counts, "<u2", count=n)
            hits = np.flatnonzero(take[dst])
            origins = np.searchsorted(p, first + hits, side="right") - 1
            for q, j in zip(hits.tolist(), origins.tolist()):
                end = int(dst[q])
                v = int(w[q])
                key = targetOf[end]
                if valid[j]:
                    via[j][key].append([end, v])
                if j in panel:
                    direct[j][key].append([end, v])
        for j in sorted(set(panel) | set(ends["LB3b"]) | set(ends["LB3c"])):
            n = ptr[j + 1] - ptr[j]
            dest.seek(dpos + 4 * ptr[j])
            counts.seek(cpos + 2 * ptr[j])
            u = np.fromfile(dest, "<i4", count=n)
            w = np.fromfile(counts, "<u2", count=n)
            if j in panel:
                check = Counter()
                for k, num in zip(u.tolist(), w.tolist()):
                    if k in via:
                        initial[j].append([k, num])
                    if k in targetOf:
                        check[targetOf[k]] += num
                assert check == Counter(
                    {key: sum(t for _, t in arr) for key, arr in direct[j].items()}
                )
            if j in targetOf:
                for k, num in zip(u.tolist(), w.tolist()):
                    if k in panel:
                        reverse[k][targetOf[j]].append([j, num])
    used = {k for data in initial.values() for k, num in data}
    info = {}
    with (src / "nodes.csv").open() as f:
        for i, r in enumerate(csv.DictReader(f)):
            if i in used:
                info[i] = [body[i], r["type"], names[nt[i]], sign[i], via[i]]
    rows = {}
    for i in panel:
        linked = Counter()
        for j, _ in initial[i]:
            assert j != i and j in info
            linked.update(via[j].keys())
        rows[i] = {
            "direct": direct[i],
            "reverse": reverse[i],
            "first": initial[i],
            "relayCount": dict(linked),
        }
    print("interneurons", len(info), "initial pairs", sum(map(len, initial.values())))
    save(out / "paths.json", dict(endpoints=ends, rows=rows, intermediates=info))


if __name__ == "__main__":
    out.mkdir(parents=True, exist_ok=True)
    if "--contacts" in sys.argv:
        contacts()
    else:
        annotations()
