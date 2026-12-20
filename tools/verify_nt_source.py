"""Audit presynaptic labels by bodyId. Do not infer postsynaptic receptor effects."""
from pathlib import Path
import csv, hashlib, struct, sys, json
import numpy as np
import pyarrow as pa
import pyarrow.ipc as ipc

root = Path(__file__).resolve().parents[1]
src = root / "fly-brain/public/data"
rawdir = next(
    d
    for d in [
        root / "doomfly/connectome_data/malecns_v1",
        root.parent / "doomfly/connectome_data/malecns_v1",
    ]
    if (d / "neurotransmitters.feather").is_file()
)
raw = rawdir / "neurotransmitters.feather"
with raw.open("rb") as f:
    digest = hashlib.file_digest(f, "sha256").hexdigest()
assert (
    digest
    == json.loads(
        (root / "doomfly/data-provenance/malecns_v1/source.lock.json").read_text()
    )[raw.name]["sha256"]
)
with (src / "neurons.bin").open("rb") as f:
    n, unused = struct.unpack("<II", f.read(8))
body = np.memmap(src / "neurons.bin", mode="r", dtype="<i8", offset=8, shape=(n,))
labels = np.memmap(
    src / "neurons.bin", mode="r", dtype="u1", offset=8 + n * 30, shape=(n,)
)
sign = np.memmap(src / "ntsign.bin", mode="r", dtype="<f4")
assert n == len(sign) == 165122
order = np.argsort(body)
sortedids = body[order]
assert np.all(np.diff(sortedids) > 0)
names = [
    "unknown",
    "acetylcholine",
    "gaba",
    "glutamate",
    "dopamine",
    "serotonin",
    "octopamine",
    "histamine",
]
policy = np.array([np.nan, 1, -1, -1, 1, 1, 1, -1])


def decode(raw):
    if not raw:
        return 0
    return names.index(raw) if raw in names else 0


known = np.zeros(n, dtype=bool)
rawNT = np.zeros(n, dtype="u1")
byModel = np.zeros(n, dtype="u1")
with pa.memory_map(str(raw), "r") as stream:
    schema = ipc.open_file(stream).schema
    keys = ["body", "consensus_nt"]
    if "predicted_nt" in schema.names:
        keys.append("predicted_nt")
    idx = [schema.get_field_index(k) for k in keys]
    assert min(idx) >= 0
    f = ipc.open_file(
        stream, options=ipc.IpcReadOptions(included_fields=idx, use_threads=False)
    )
    for i in range(f.num_record_batches):
        b = f.get_batch(i)
        indices = b.column("body").to_numpy(zero_copy_only=False)
        matches = np.searchsorted(sortedids, indices)
        selected = order[np.minimum(matches, n - 1)]
        rows = np.flatnonzero(body[selected] == indices)
        target = selected[rows]
        assert not known[target].any() and len(np.unique(target)) == len(target)
        known[target] = True
        columns = b.column("consensus_nt").to_pylist()
        rawNT[target] = np.fromiter((decode(columns[i]) for i in rows), dtype="u1")
        if "predicted_nt" in keys:
            pred = b.column("predicted_nt").to_pylist()
            byModel[target] = np.fromiter((decode(pred[i]) for i in rows), dtype="u1")
mismatch = np.flatnonzero(rawNT != labels)
specified = rawNT > 0
different = np.flatnonzero(specified & (sign != policy[rawNT]))
assert np.all(np.isfinite(sign)) and np.max(abs(sign)) <= 1
table = []
fields = ["MDN", "LBL40", "IN12B003", "DNge107", "DNp28", "DNp07", "DNp10", "DNa10"]
with open(root / "native_fly/graph/nodes.csv") as f:
    for j, row in enumerate(csv.DictReader(f)):
        assert int(row["bodyId"]) == body[j]
        key = row["type"]
        if key.startswith("OCG01") or key in fields:
            table.append(
                dict(
                    id=int(body[j]),
                    name=key,
                    nt=names[rawNT[j]],
                    label=names[labels[j]],
                    sign=float(sign[j]),
                    automatic=names[byModel[j]] if "predicted_nt" in keys else None,
                )
            )
    assert j + 1 == n
seen = []
for q in ["motion/retreat.json", "ocelli/projection.json", "night/power.json"]:
    g = json.loads((root / q).read_bytes())
    for i, c in g["cells"].items():
        assert int(body[int(i)]) == int(c[0]) and abs(float(sign[int(i)]) - c[3]) < 1e-6
    indices = np.array(list(map(int, g["cells"])))
    seen.append(
        dict(
            source=q,
            total=len(indices),
            unknown=int(sum(labels[indices] == 0)),
            different=int(sum(labels[indices] != rawNT[indices])),
        )
    )
report = dict(
    sha=digest,
    inputs=keys,
    n=n,
    covered=int(sum(known)),
    unlabeled=int(sum(~specified)),
    tableDifference=len(mismatch),
    signDifference=len(different),
    names={name: int(sum(labels == k)) for k, name in enumerate(names)},
    examples=table,
    circuits=seen,
)
if "predicted_nt" in keys:
    overlap = specified & (byModel > 0)
    report.update(
        automatic=dict(
            both=int(sum(overlap)),
            labelDisagree=int(sum(overlap & (byModel != rawNT))),
            signDisagree=int(sum(overlap & (policy[byModel] != policy[rawNT]))),
        )
    )
target = root / "results/night/nt-source.json"
text = json.dumps(report, indent=2, ensure_ascii=False) + "\n"
print({k: v for k, v in report.items() if k not in ("examples", "sha", "names")})
assert len(mismatch) == len(different) == 0
if "--check" in sys.argv:
    assert target.read_text() == text
else:
    target.write_text(text)
