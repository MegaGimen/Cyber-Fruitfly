"""Enumerate both signed and unsigned candidate sensory feedback paths.
Use the exact original BANC v888 rows and stable IDs from extract_banc.
"""
import sys, json, hashlib
from collections import defaultdict, Counter
from pathlib import Path
import pyarrow as pa, pyarrow.ipc as ipc

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent))
from banc_data import folder, files, verify
from banc_paths import extract, meta


def build():
    raw = json.loads((here.parent / "banc.json").read_text())
    inputs = ["bristle", "ppk"]
    targets = ["oviIN", "oviEN"]
    groups = {name: raw["groups"][name] for name in inputs + targets}
    for file, _, size, sha in (files[0], files[-1]):
        if not verify(folder / file, size, sha):
            raise ValueError(file)
    fn = folder / "pre_post_banc_v888.arrow"
    if not fn.is_file() or "--cached" not in sys.argv:
        extract()
    a = {i for k in inputs for i in groups[k]}
    z = {i for k in targets for i in groups[k]}
    # Selecting one vertex by name would hide other two-step routes.
    forward = set()
    backward = set()
    outgoing = defaultdict(Counter)
    with pa.OSFile(str(fn), "rb") as h:
        r = ipc.open_file(h, options=ipc.IpcReadOptions(use_threads=False))
        for j in range(r.num_record_batches):
            b = r.get_batch(j)
            for x, y, n in zip(*(c.to_pylist() for c in b.columns)):
                if x in a:
                    outgoing[x][y] += n
                    forward.add(y)
                if y in z:
                    backward.add(x)
                    if x not in a:
                        outgoing[x][y] += n
    candidates = forward & backward
    cells = {i: raw["cells"][i] for i in sorted(a | z)}
    excluded = {}
    sign = {"acetylcholine": 1, "glutamate": -1, "gaba": -1}
    matched = 0
    for x in meta():
        i = x["banc_888_id"]
        if i not in candidates:
            continue
        matched += 1
        assert x["root_888"] == i
        if x["super_class"] != "ascending":
            excluded[i] = [x["cell_type"], x["super_class"]]
            continue
        nt = x["neurotransmitter_verified"]
        pred = x["neurotransmitter_predicted"]
        cells[i] = [
            i,
            x["cell_type"],
            x["side"],
            sign.get(nt or pred, 0),
            nt,
            pred,
            x["super_class"],
            x["body_part_effector"] or x["body_part_sensory"],
            x["cell_function"],
        ]
    assert matched == len(candidates)
    groups["ascending"] = sorted(candidates - excluded.keys())
    edges = {}
    for src, dst in (
        [(x, "ascending") for x in inputs]
        + [("ascending", x) for x in targets]
        + [(x, y) for x in inputs for y in targets]
    ):
        e = []
        for j, p in enumerate(groups[src]):
            for i, q in enumerate(groups[dst]):
                if n := outgoing[p][q]:
                    e.extend((i, j, n))
        edges[src + ">" + dst] = e
        print(src, dst, len(e) // 3, sum(e[2::3]))
    for i in groups["ascending"]:
        print(
            cells[i][1:6],
            *[sum(outgoing[x][i] for x in groups[k]) for k in inputs],
            *[sum(outgoing[i][x] for x in groups[k]) for k in targets],
        )
    return dict(
        source=raw["source"],
        files=raw["files"],
        parentSHA256=hashlib.sha256(
            (here.parent / "banc.json").read_bytes()
        ).hexdigest(),
        both=matched,
        excluded=dict(sorted(excluded.items())),
        groups=groups,
        cells=cells,
        edges=edges,
    )


if __name__ == "__main__":
    d = build()
    file = here / "afferents.json"
    if "--check" in sys.argv:
        assert d == json.loads(file.read_text())
    else:
        file.write_text(json.dumps(d, separators=(",", ":")) + "\n")
