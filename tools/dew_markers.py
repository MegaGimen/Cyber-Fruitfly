"""Match two inhibitory candidates, alternative transmitters, and indirect routes."""
from dew_data import base, out, write
from collections import Counter
import json, hashlib
import pyarrow as pa, pyarrow.compute as pc, pyarrow.feather as ft


def main():
    directory = base / "doomfly/connectome_data/malecns_v1"
    lock = json.loads(
        (base / "doomfly/data-provenance/malecns_v1/source.lock.json").read_text()
    )
    sources = {}
    for k in ("annotations.feather", "neurotransmitters.feather"):
        with (directory / k).open("rb") as f:
            digest = hashlib.file_digest(f, "sha256").hexdigest()
        assert digest == lock[k]["sha256"]
        sources[k] = digest
    raw = json.loads((base / "sap/slice.json").read_text())["cells"]
    index = {v[1]: j for j, v in enumerate(raw)}
    tested = json.loads((out / "comparison.json").read_text())
    bridge = json.loads((base / "results/unified/sap/names.json").read_text())["byName"]
    labels = [
        "GNG175",
        "GNG229",
        "GNG087",
        "GNG089",
        "GNG120",
        "GNG054",
        "GNG108",
        "GNG143",
        "GNG232",
        "GNG221",
        "GNG463",
        "GNG036",
        "GNG588",
        "GNG043",
        "GNG116",
        "GNG042",
        "MN7",
        "MN9",
        "MN4a",
        "MN4b",
        "LB3a",
        "LB3b",
        "LB3c",
    ]
    candidates = [q for q in raw if q[2] in labels]
    ids = [q[1] for q in candidates]

    def take(file, key, rest):
        a = ft.read_table(
            directory / file, columns=[key] + rest.split(), use_threads=False
        )
        q = a.filter(pc.is_in(a[key], value_set=pa.array(ids, type=a[key].type)))
        assert len(q) == len(ids)
        return {r.pop(key): r for r in q.to_pylist()}

    annotation = take(
        "annotations.feather", "bodyId", "type flywireType synonyms rootSide somaSide"
    )
    record = take(
        "neurotransmitters.feather",
        "body",
        "predicted_nt predicted_nt_confidence consensus_nt ground_truth celltype_predicted_nt celltype_predicted_nt_confidence total_nt_predictions",
    )
    nt = []
    for i in ids:
        q = raw[index[i]]
        assert q[2] == annotation[i]["type"]
        nt.append(
            {"body": i, "index": q[0], "sign": q[3], **annotation[i], **record[i]}
        )
    for name in ["usnea", "phantom"]:
        f = tested["ids"][name]
        (cb,) = bridge[name]["mapped"].keys()
        (group,) = bridge[name]["mapped"][cb]
        a = [t for t in nt if t["type"] == group]
        assert len(f) == len(a) == 2
        assert all(t["flywireType"] == cb and name in t["synonyms"].lower() for t in a)
        assert all(t["sign"] == -1 and t["consensus_nt"] == "gaba" for t in a)
        assert all(tested["aliases"][i][0] == cb for i in f)
        print(
            name,
            [
                (
                    t["body"],
                    t["predicted_nt"],
                    t["predicted_nt_confidence"],
                    t["ground_truth"],
                )
                for t in a
            ],
        )
    n = Counter()
    for q in candidates:
        for k, v in zip(q[6][::2], q[6][1::2], strict=True):
            if raw[k][2] in labels:
                n[q[2], raw[k][2]] += v
    matrix = {k: {h: n[k, h] for h in labels} for k in labels}
    assert matrix["GNG175"]["LB3a"] == 824 and matrix["LB3a"]["GNG175"] == 486
    assert matrix["LB3a"]["GNG229"] == 481 and matrix["GNG229"]["LB3a"] == 4
    print(
        "Phantom>Scapula>Roundup",
        matrix["GNG229"]["GNG087"],
        matrix["GNG087"]["GNG108"],
    )
    write(
        out / "anatomy.json",
        {"source": sources, "neurons": nt, "selectedLocalContacts": matrix},
    )


if __name__ == "__main__":
    main()
