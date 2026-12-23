"""A morphology and annotation census independent of any taste targets."""

import csv, hashlib, json, os, sys
from pathlib import Path
from collections import Counter

root = Path(__file__).resolve().parents[1]
out = root / "results/unified/dopa"


def write(key, value):
    file = out / (key + ".json")
    data = (
        json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        + "\n"
    )
    if "--check" in sys.argv:
        assert data == file.read_text(), file
    else:
        out.mkdir(parents=True, exist_ok=True)
        file.write_text(data)


def load(key):
    return json.loads((out / (key + ".json")).read_text())


def identify():
    import pyarrow as pa, pyarrow.compute as pc, pyarrow.feather as ft

    pa.set_cpu_count(1)
    folder = root / "doomfly/connectome_data/malecns_v1"
    inputs = json.loads((root / "tools/inputs.json").read_text())

    def raw(name, cols):
        p = folder / (name + ".feather")
        with open(p, "rb") as f:
            assert (
                hashlib.file_digest(f, "sha256").hexdigest()
                == inputs[str(p.relative_to(root))]["sha256"]
            )
        return ft.read_table(p, columns=cols, use_threads=False, memory_map=True)

    no = raw("neurotransmitters", ["body", "consensus_nt"])
    a = raw(
        "annotations",
        [
            "bodyId",
            "type",
            "superclass",
            "status",
            "somaSide",
            "somaNeuromere",
            "instance",
            "synonyms",
            "matchingNotes",
            "flywireType",
        ],
    )
    a = a.filter(pc.equal(a["status"], "Traced"))
    n = a.num_rows
    assert n == 165122
    nt = pc.take(no["consensus_nt"], pc.index_in(a["bodyId"], value_set=no["body"]))
    assert pc.sum(pc.equal(nt, "dopamine")).as_py() == 392
    g = pc.match_substring_regex(a["type"], "^(DNg|GNG)")
    medial = pc.equal(a["somaSide"], "M")
    near = pc.is_in(a["somaNeuromere"], value_set=pa.array(["GNG", "MD", "MX", "LB"]))
    local = pc.equal(a["superclass"], "cb_intrinsic")
    selection = pc.or_kleene(
        pc.or_kleene(g, pc.match_substring_regex(a["type"], "(?i)VUM")),
        pc.or_kleene(
            pc.is_in(nt, value_set=pa.array(["dopamine", "octopamine"])),
            pc.and_kleene(local, pc.or_kleene(near, medial)),
        ),
    )
    assert pc.sum(g).as_py() == 2508
    hits = set()
    for field in ["instance", "type", "synonyms", "matchingNotes", "flywireType"]:
        mask = pc.match_substring_regex(
            a[field],
            "(?i)(TH.?VUM|DA.?VUM|VUM.?TH|VUM.?DA|DA.?GNG|GNG.?DA|DAN.?SEZ|DAN.?GNG|SOG.?DAN)",
        )
        hits.update(a["bodyId"].filter(mask).to_pylist())
    rows = []
    idx = pc.indices_nonzero(selection).to_pylist()
    old = {
        r["body"]: r
        for r in json.loads((root / "results/unified/palate/panel.json").read_text())
    }
    for i in idx:
        body = a["bodyId"][i].as_py()
        name = a["type"][i].as_py() or "?"
        if body in old:
            assert old[body]["index"] == i and old[body]["name"] == name
        rows.append(
            dict(
                body=body,
                index=i,
                name=name,
                nt=nt[i].as_py(),
                side=a["somaSide"][i].as_py(),
                area=a["somaNeuromere"][i].as_py(),
                category=a["superclass"][i].as_py(),
            )
        )
    assert set(old) <= set(r["body"] for r in rows)
    with open(root / "native_fly/graph/nodes.csv") as f:
        lookup = {q["index"]: q for q in rows}
        for i, r in enumerate(csv.DictReader(f)):
            if i in lookup:
                assert lookup[i]["body"] == int(r["bodyId"])
    print(
        "selected",
        len(rows),
        len(rows) - len(old),
        "literal matches",
        len(hits),
        Counter(r["nt"] for r in rows),
        flush=True,
    )
    write("panel", dict(size=n, literal=sorted(hits), rows=rows))


def skeletons():
    from npf_skeleton import prepare
    from concurrent.futures import ThreadPoolExecutor

    panel = load("panel")["rows"]
    fixed = {
        x["body"]: x
        for x in json.loads((root / "results/unified/palate/panel.json").read_text())
    }
    with ThreadPoolExecutor(max_workers=2) as pool:
        for j, (r, v) in enumerate(
            zip(panel, pool.map(prepare, (q["body"] for q in panel)))
        ):
            r.update(v)
            if r["body"] in fixed:
                z = fixed[r["body"]]
                assert (v["sha"], v["bins"]) == (z["sha"], z["bins"])
            if j % 250 == 0:
                print(j, r["body"], flush=True)
    print("included", len(panel), sum(t["bins"] > 0 for t in panel), flush=True)
    write("cables", [[r["body"], r["bins"], r["sha"]] for r in panel])


if __name__ == "__main__":
    if "--skeletons" in sys.argv:
        skeletons()
    else:
        identify()
