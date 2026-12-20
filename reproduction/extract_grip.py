"""A deliberately broad MANC v1 proxy. Transmitter + nerve + neuromere
define candidate classes; no cell in the table is labelled dsx by this code.
"""
from pathlib import Path
import hashlib, json, sys
import pyarrow as pa
import pyarrow.ipc as ipc

here = Path(__file__).resolve().parent


def locate(path):
    return next(
        dir / path
        for dir in [here.parents[0], here.parents[1]]
        if (dir / path).is_file()
    )


meta = locate("connectome-fly-closedloop/neuron-properties.feather")
graph = locate("vnc-connectome/downloads/traced-connections.csv")
reference = json.loads((here / "abdominal.json").read_text())
for f in [meta, graph]:
    with f.open("rb") as x:
        assert hashlib.file_digest(x, "sha256").hexdigest() == reference["sha"][f.name]
props = {}
with pa.memory_map(str(meta), "r") as raw:
    db = ipc.open_file(raw)
    for j in range(db.num_record_batches):
        for r in (
            db.get_batch(j)
            .select(
                [
                    "bodyId",
                    "class",
                    "entryNerve",
                    "exitNerve",
                    "somaNeuromere",
                    "predictedNt",
                    "group",
                    "status",
                ]
            )
            .to_pylist()
        ):
            if r["status"] == "Traced":
                props[r["bodyId"]] = r


def caudal(n):
    return n["somaNeuromere"] in ("A7", "A8", "A9", "A10")


sense = {
    i
    for i, n in props.items()
    if n["class"] == "sensory neuron" and "AbNT" in str(n["entryNerve"])
}
inh = {
    i
    for i, n in props.items()
    if n["class"] == "intrinsic neuron" and n["predictedNt"] == "gaba" and caudal(n)
}
glu = {
    i
    for i, n in props.items()
    if n["class"] == "motor neuron"
    and n["predictedNt"] == "glutamate"
    and "AbNT" in str(n["exitNerve"])
    and caudal(n)
}


def compile_data(rows):
    pool = {j for i, j, v in rows if i in sense and j in inh} & {
        i for i, j, v in rows if i in inh and j in glu
    }
    groups = dict(
        sensory=sorted(sense),
        inhibitory=sorted(pool),
        clasp=sorted(glu),
        cdn=reference["groups"]["cdn"],
    )
    assert all(props[k]["predictedNt"] == "acetylcholine" for k in sense)
    edges = {}
    for tag in [
        "sensory>inhibitory",
        "sensory>clasp",
        "inhibitory>clasp",
        "cdn>inhibitory",
        "cdn>clasp",
    ]:
        s, t = tag.split(">")
        src = {k: i for i, k in enumerate(groups[s])}
        dst = {k: j for j, k in enumerate(groups[t])}
        e = []
        for i, j, v in rows:
            if i in src and j in dst:
                e.extend([dst[j], src[i], v])
        edges[tag] = e
        print(tag, len(e) // 3, sum(e[2::3]))
    return dict(source=reference["sha"], groups=groups, edges=edges)


total = {str(i) for i in sense | inh | glu | set(reference["groups"]["cdn"])}
edges = []
with graph.open() as data:
    next(data)
    for row in data:
        u, v, k = row.split(",")
        if u in total and v in total:
            edges.append([int(u), int(v), int(k)])
compiled = json.dumps(compile_data(edges), separators=(",", ":")) + "\n"
file = here / "grip.json"
if "--check" in sys.argv:
    assert file.read_text() == compiled
else:
    file.write_text(compiled)
