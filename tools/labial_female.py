"""Independent FAFB v783 replication. No male synapse is copied into the female table."""

from labial_survey import out, root, targets
from bitter_source import save
import csv, json, hashlib
from collections import defaultdict, Counter
import pyarrow as pa, pyarrow.parquet as pq, pyarrow.compute as pc


def main():
    pa.set_cpu_count(1)
    original = root / "results/unified"
    wires = json.loads((original / "palate/wiring.json").read_text())
    male = json.loads((out / "afferents.json").read_text())["rows"]
    keys = targets[2:]
    cross = {}
    for k in keys:
        (key,) = {wires["cells"][str(i)]["flywireType"] for i in wires["groups"][k]}
        assert key and key not in cross
        cross[key] = k
    assert {v[5] for v in male.values() if v[1] == "GNG654"} == {"CB4211"}
    assert {v[5] for v in male.values() if v[1] in ("LB3a", "LB3b", "LB3c")} == {"LB3"}
    cross["LB3"] = "LB3"
    tsv = root / "results/neural/female.tsv"
    with tsv.open("rb") as f:
        anno = hashlib.file_digest(f, "sha256").hexdigest()
    assert anno == "b214970b55d2fbe0853bba536fdcb9e28730f4eb7ab06f600491df795da683cd"
    with tsv.open() as f:
        pool = {}
        targetsHere = {}
        for row in csv.DictReader(f, delimiter="\t"):
            k = int(row["root_id"])
            t = row["cell_type"]
            if row["nerve"] == "MxLbN" and row["super_class"] == "sensory":
                pool[k] = [
                    t,
                    row["side"],
                    row["cell_class"],
                    row["top_nt"],
                    row["known_nt"],
                ]
            if t in cross:
                targetsHere[k] = [t, cross[t], row["side"], row["super_class"]]
    assert sum(r[0] == "CB4211" for r in pool.values()) == 2
    assert set(cross) == {v[0] for v in targetsHere.values()}
    print("rows", len(pool), Counter(v[1] for v in targetsHere.values()), flush=True)
    graph = root / "Drosophila_brain_model/Connectivity_783.parquet"
    with graph.open("rb") as f:
        key = hashlib.file_digest(f, "sha256").hexdigest()
    assert key == json.loads((original / "thirst/female.json").read_text())["sha256"]
    read = pq.ParquetFile(graph)
    candidates = pa.array(list(pool), type=pa.int64())
    terminal = pa.array(list(targetsHere), type=pa.int64())
    events = Counter()
    visible = set()
    downstream = set()
    rows = 0
    for batch in read.iter_batches(
        columns=["Presynaptic_ID", "Postsynaptic_ID", "Connectivity"],
        batch_size=100000,
        use_threads=False,
    ):
        pre, post, strength = batch.columns
        a = pc.is_in(pre, value_set=candidates)
        b = pc.is_in(post, value_set=terminal)
        visible.update(pc.unique(pc.filter(pre, a)).to_pylist())
        downstream.update(pc.unique(pc.filter(post, b)).to_pylist())
        block = batch.filter(pc.and_(a, b))
        for j, k, n in zip(*(v.to_pylist() for v in block.columns)):
            assert n > 0 and n == int(n)
            events[j, k] += int(n)
        rows += batch.num_rows
    assert rows == read.metadata.num_rows
    found = defaultdict(list)
    for (i, j), cnt in sorted(events.items()):
        found[i].append([str(j), cnt])
    counts = {}
    for i in pool:
        if pool[i][0] != "CB4211":
            continue
        assert i in visible
        by = Counter()
        for j, n in found[i]:
            by[targetsHere[int(j)][1]] += n
        counts[str(i)] = dict(by)
        print(pool[i], i, dict(by), flush=True)
    payload = dict(
        annotations=anno,
        table=key,
        rows=rows,
        map=cross,
        fields=["cellType", "side", "class", "topNT", "knownNT"],
        neurons=pool,
        readout=targetsHere,
        missingSource=[str(i) for i in sorted(set(pool) - visible)],
        missingTarget=[str(i) for i in sorted(set(targetsHere) - downstream)],
        pairs=found,
        totals=counts,
    )
    save(out / "female.json", payload)


if __name__ == "__main__":
    main()
