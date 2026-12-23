"""Contacts of every female MxLbN afferent with LB3, by annotated subtype.

labial_female.py matched only cells labelled exactly LB3. Its output is kept
unchanged. This table adds LB3a, LB3b, LB3c and LB3d. The female annotation is
not proof of a one-to-one match with a male subtype.
"""

from labial_survey import out, root
from bitter_source import save
from collections import Counter, defaultdict
import csv, hashlib, json
import pyarrow as pa, pyarrow.compute as pc, pyarrow.parquet as pq

kinds = ["LB3", "LB3a", "LB3b", "LB3c", "LB3d"]


def main():
    pa.set_cpu_count(1)
    old = json.loads((out / "female.json").read_text())
    male = json.loads((out / "paths.json").read_text())
    names = json.loads((out / "afferents.json").read_text())["rows"]
    tsv = root / "results/neural/female.tsv"
    with tsv.open("rb") as f:
        assert hashlib.file_digest(f, "sha256").hexdigest() == old["annotations"]
    graph = root / "Drosophila_brain_model/Connectivity_783.parquet"
    with graph.open("rb") as f:
        assert hashlib.file_digest(f, "sha256").hexdigest() == old["table"]
    pool, taste, supers, types = {}, {}, {}, {}
    with tsv.open() as f:
        for r in csv.DictReader(f, delimiter="\t"):
            i = int(r["root_id"])
            supers[i] = r["super_class"]
            types[i] = r["cell_type"]
            if r["nerve"] == "MxLbN" and r["super_class"] == "sensory":
                pool[i] = r["cell_type"]
            if r["cell_type"] in kinds:
                taste[i] = [
                    r["cell_type"],
                    r["cell_sub_class"],
                    r["side"],
                    r["top_nt"],
                ]
    assert sorted(map(str, pool)) == sorted(old["neurons"])
    assert set(taste) <= set(pool)
    size = Counter(v[0] for v in taste.values())
    pair = [i for i, t in pool.items() if t == "CB4211"]
    assert len(pair) == 2
    # Autapses, if any, are listed as contacts but never used as relays.
    direct, reverse = defaultdict(Counter), defaultdict(Counter)
    first, second = defaultdict(Counter), defaultdict(Counter)
    ids = pa.array(list(pool), type=pa.int64())
    ends = pa.array(list(taste), type=pa.int64())
    two = pa.array(pair, type=pa.int64())
    rows = 0
    for b in pq.ParquetFile(graph).iter_batches(
        columns=["Presynaptic_ID", "Postsynaptic_ID", "Connectivity"],
        batch_size=100000,
        use_threads=False,
    ):
        rows += b.num_rows
        pre, post, _ = b.columns
        toTaste = pc.is_in(post, value_set=ends)
        keep = pc.or_(toTaste, pc.is_in(pre, value_set=two))
        keep = pc.or_(
            keep,
            pc.and_(pc.is_in(pre, value_set=ends), pc.is_in(post, value_set=ids)),
        )
        for i, j, n in zip(*(v.to_pylist() for v in b.filter(keep).columns)):
            assert n > 0 and n == int(n)
            n = int(n)
            if j in taste:
                if i in pool:
                    direct[i][j] += n
                second[i][j] += n
            if i in taste and j in pool:
                reverse[j][i] += n
            if i in pair:
                first[i][j] += n
    assert rows == old["rows"]

    def group(edges, least=1):
        c = Counter()
        for j, n in edges.items():
            if n >= least:
                c[taste[j][0]] += n
        return {k: c[k] for k in kinds}

    # The three unsplit LB3 cells must reproduce the original table exactly.
    for i in pool:
        before = {
            j: n
            for j, n in old["pairs"].get(str(i), [])
            if old["readout"][j][1] == "LB3"
        }
        now = {str(j): n for j, n in direct[i].items() if taste[j][0] == "LB3"}
        assert before == now, i
    cells = {}
    for i in pair:
        relay = {}
        for j, n in sorted(first[i].items()):
            if supers.get(j) in (None, "") or j == i:
                continue
            if any(k in supers[j] for k in ("sensory", "motor")):
                continue
            hit = group(second[j])
            if any(hit.values()):
                relay[str(j)] = [types[j], supers[j], n, hit, group(second[j], 5)]
        cells[str(i)] = dict(
            direct=group(direct[i]),
            directAtLeast5=group(direct[i], 5),
            reverse=group(reverse[i]),
            partners=len(first[i]),
            relays=relay,
            relayCount={k: sum(v[3][k] > 0 for v in relay.values()) for k in kinds},
            relayCount5={
                k: sum(v[2] >= 5 and v[4][k] > 0 for v in relay.values()) for k in kinds
            },
        )
        print(i, {k: v for k, v in cells[str(i)].items() if k != "relays"}, flush=True)
    byType = {}
    for t in sorted(set(pool.values())):
        members = [i for i in pool if pool[i] == t]
        total = Counter()
        for i in members:
            total.update(group(direct[i]))
        if sum(total.values()):
            byType[t] = [
                len(members),
                sum(any(group(direct[i]).values()) for i in members),
                {k: total[k] for k in kinds},
            ]
    maleCells = {}
    for i, r in names.items():
        if r[1] != "GNG654":
            continue
        q = male["rows"][i]
        maleCells[str(r[0])] = dict(
            direct={
                k: sum(n for _, n in q["direct"].get(k, [])) for k in ("LB3b", "LB3c")
            },
            reverse={
                k: sum(n for _, n in q["reverse"].get(k, [])) for k in ("LB3b", "LB3c")
            },
            relayCount={k: q["relayCount"].get(k, 0) for k in ("LB3b", "LB3c")},
        )
    print("male", maleCells, "sizes", dict(size), flush=True)
    save(
        out / "female-taste.json",
        dict(
            annotations=old["annotations"],
            table=old["table"],
            rows=rows,
            fields=["type", "subclass", "side", "topNT"],
            sizes={k: size[k] for k in kinds},
            cells={str(i): v for i, v in sorted(taste.items())},
            pair=cells,
            afferentTypes=byType,
            male=maleCells,
        ),
    )


if __name__ == "__main__":
    main()
