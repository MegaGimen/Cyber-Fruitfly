"""Check type identity against the two published tables, not just one edge."""
from pathlib import Path
import csv, hashlib, json, os, sys, urllib.request
import numpy as np, openpyxl

repo = Path(__file__).resolve().parents[1]
out = repo / "results/unified/identity"
cache = Path(os.environ.get("CYBER_FLYLIGHT", "/tmp/agg/bridge"))
cache.mkdir(exist_ok=True, parents=True)
source = {}


def get(name, url, digest):
    p = cache / name
    if not p.exists():
        with urllib.request.urlopen(url, timeout=60) as f:
            buf = f.read()
        assert hashlib.sha256(buf).hexdigest() == digest
        p.write_bytes(buf)
    with p.open("rb") as f:
        assert hashlib.file_digest(f, "sha256").hexdigest() == digest
    source[name] = [url, digest]
    return p


def sheet(i, sha):
    url = f"https://ars.els-cdn.com/content/image/1-s2.0-S0960982226010237-mmc{i}.xlsx"
    wb = openpyxl.load_workbook(
        get("rubin%d.xlsx" % i, url, sha), read_only=True, data_only=True
    )
    rows = list(wb.active.values)
    wb.close()
    return rows


published = [
    sheet(2, "bbb6c04aac173798e8c32eea3934e8e7becaca403d73dfafe43d3b662d7f5b72"),
    sheet(3, "2202f3b697fe7500fbe370682cdae8885ec22a9e9c524d198cc994d754a5db40"),
]
meta = json.loads(
    get(
        "split.json",
        "https://janelia-flylight-imagery.s3.amazonaws.com/Rubin%20et%20al%202025/Rubin_et_al_2025.metadata.json",
        "03ceaf562ad914b2512c8453255bc79e613c34cb998357e60cc712425e04db23",
    ).read_text()
)
markers = {
    k: sorted(
        {
            x.get("fragment")
            for x in meta["images"]
            if x["line"] == k and x.get("fragment")
        }
    )
    for k in meta["lines"]
}
geo = repo / "native_fly/graph"
with open(geo / "nodes.csv") as file:
    t = np.array([x["type"] for x in csv.DictReader(file)], dtype=object)
ptr, post, w = [
    np.load(geo / (k + ".npy"), mmap_mode="r") for k in ("ptr", "post", "counts")
]
types, group = np.unique(t, return_inverse=True)
key = {v: k for k, v in enumerate(types)}
group = group.ravel()


def types_from_header(S):
    assert S[2][47:51] == ("a", "b", "c", "d")
    return (
        ["pC1_" + str(k) for k in S[2][2:47]]
        + ["pC1x_" + k for k in S[2][47:51]]
        + [
            "aIPg" + ("_" if str(k).startswith("m") else "") + str(k)
            for k in S[2][51:62]
        ]
    )


columns = types_from_header(published[0])
assert columns == types_from_header(published[1]) and all(k in key for k in columns)
targets = sorted(set([r[1] for r in published[1][3:]] + columns))
keys = [key[x] for x in targets if x in key]
positions = np.full(len(types), -1, dtype=int)
positions[keys] = np.arange(len(keys))
# Accumulate over each segment to keep peak memory low.
agg = np.zeros((len(types), len(keys)), dtype="int64")
for i in range(0, len(post), 300000):
    q = slice(i, min(i + 300000, len(post)))
    b = positions[group[post[q]]]
    ok = b >= 0
    a = group[np.searchsorted(ptr, np.where(ok)[0] + i, side="right") - 1]
    np.add.at(agg, (a, b[ok]), w[q][ok])
# The repository brain uses Traced to Traced only. As a sensitivity
# check, recompute total incoming contacts including other fragments.
import pyarrow as pa, pyarrow.ipc as ipc, pyarrow.compute as pc, pyarrow.feather as ft

p = repo / "doomfly/connectome_data/malecns_v1/edges.feather"
reader = ipc.open_file(pa.memory_map(str(p), "r"))
idx = np.fromfile(repo / "fly-brain/public/data/neurons.bin", "<i8", len(t), offset=8)
sel = {int(idx[i]): positions[group[i]] for i in np.flatnonzero(positions[group] >= 0)}
allIn = np.zeros(len(keys), dtype=np.int64)
ann = ft.read_table(
    p.parent / "annotations.feather", columns=["bodyId", "status"]
).to_pandas()
status = dict(zip(ann.bodyId, ann.status.fillna("Other")))
byStatus = {
    k: np.zeros(len(keys), dtype=np.int64)
    for k in sorted(set(status.values()) | {"missing"})
}
test = pa.array(list(sel), type=reader.schema.field("body_post").type)
for i in range(reader.num_record_batches):
    r = reader.get_batch(i)
    keep = pc.is_in(r["body_post"], value_set=test)
    a = r.filter(keep)
    if a.num_rows:
        cols = np.fromiter((sel[k] for k in a["body_post"].to_pylist()), int)
        np.add.at(allIn, cols, a["weight"].to_numpy().astype("int64"))
        for q, k, x in zip(a["body_pre"].to_pylist(), cols, a["weight"].to_pylist()):
            byStatus[status.get(q, "missing")][k] += int(x)
assert np.array_equal(allIn, sum(byStatus.values()))
assert np.array_equal(byStatus["Traced"], agg.sum(0))


def inputs(src, dst):
    j = positions[key[dst]]
    return int(agg[key[src], j]), int(agg[:, j].sum())


summaries = {}
for i, S in enumerate(published):
    errors = []
    allerrors = []
    pairs = []
    lost = []
    results = []
    within = {}
    model = {}
    for k, vec in byStatus.items():
        if k != "Traced":
            model[k] = []
    for row in S[3:]:
        name = row[1]
        if name not in key:
            lost.append(name)
            continue
        for col, v in zip(columns, row[2:62]):
            src, dst = (name, col) if not i else (col, name)
            num, total = inputs(src, dst)
            x = num * 100 / total
            within.setdefault(dst, []).append((src, num, v))
            for k, vec in model.items():
                vec.append(
                    abs(num * 100 / (total + byStatus[k][positions[key[dst]]]) - v)
                )
            e = abs(x - v)
            allerrors.append(abs(num * 100 / allIn[positions[key[dst]]] - v))
            pairs.append((bool(num), bool(v)))
            errors.append(e)
            if e > 1e-6:
                results.append([src, dst, num, total, round(v, 6), round(x, 6)])
    norm = {}
    # Within a postsynaptic group a shared denominator should cancel.
    # Use this only to flag inconsistencies, never to modify the CSR.
    implied = {}
    outliers = []
    for dst, z in within.items():
        vals = [(k, n * 100 / v) for k, n, v in z if v and n]
        if not vals:
            continue
        centre = float(np.median([x for k, x in vals]))
        implied[dst] = round(centre, 5)
        for k, x in vals:
            if abs(centre / x - 1) > 1e-6:
                outliers.append([k, dst, round(centre / x, 6)])
    for dst, z in within.items():
        L = sum(v for _, _, v in z)
        M = sum(x for _, x, _ in z)
        if not L or not M:
            continue
        norm[dst] = max(abs(x / M - v / L) for _, x, v in z)
    print(
        "submatrix distribution",
        len(norm),
        sum(v < 1e-8 for v in norm.values()),
        sorted(norm.items(), key=lambda v: -v[1])[:4],
    )
    print(
        "Traced plus subset",
        [(k, int(sum(e <= 1e-6 for e in v))) for k, v in model.items()],
    )
    print(
        i,
        len(errors),
        len(results),
        lost,
        np.quantile(errors, [0, 0.5, 0.9, 0.98, 1]),
        results[:2],
    )
    summaries["outputs" if i else "inputs"] = dict(
        pairs=len(errors),
        impliedDenominators=implied,
        ratioOutliers=outliers,
        submatrixTargets=len(norm),
        submatrixMatched=sum(v < 1e-8 for v in norm.values()),
        submatrixWorst=max(norm.values()),
        plusStatus={k: int(sum(e <= 1e-6 for e in v)) for k, v in model.items()},
        presenceMatch=sum(x == y for x, y in pairs),
        totalPublishedPresent=sum(y for x, y in pairs),
        reproducedPresent=sum(x and y for x, y in pairs),
        within001=sum(e <= 0.01 for e in errors),
        allSegmentsExact=int(sum(e <= 1e-6 for e in allerrors)),
        allSegments001=int(sum(e <= 0.01 for e in allerrors)),
        absent=lost,
        discrepant=len(results),
        maxError=max(errors),
        absErrorMedian=float(np.median(errors)),
        examples=sorted(results, key=lambda q: abs(q[-1] - q[-2]), reverse=True)[:10],
    )
smprows = next(row for row in published[1] if row[1] == "SMP333")
smp = {c: [*inputs(c, "SMP333"), x] for c, x in zip(columns[45:49], smprows[47:51])}
print(smp, allIn[positions[key["SMP333"]]])
result = {
    "SMP333byStatus": {
        k: int(v[positions[key["SMP333"]]]) for k, v in sorted(byStatus.items())
    },
    "files": source,
    "markers": markers,
    "SMP333": smp,
    "allSMP333": int(allIn[positions[key["SMP333"]]]),
    "comparison": summaries,
}
dest = out / "tables.json"
if "--check" in sys.argv:
    assert json.loads(dest.read_text()) == result
else:
    dest.write_text(json.dumps(result, indent=2) + "\n")
