"""Batch extract reproductive input/output partners from the released female CNS.
No neuron identifier comes from an aligned specimen; keep all IDs as strings.
"""
from pathlib import Path
from banc_data import folder, files
import json, csv, hashlib, os
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.ipc as ipc
import pyarrow.feather as feather

typed = {
    "spsn": ["SPSN"],
    "ppk": ["SNabg97f"],
    "cmu": ["CMU"],
    "uterus": ["EFFabg95f"],
    "sag": ["ANXXX983"],
    "feedback": ["ANXXX982", "ANXXX981"],
    "asc": ["ANXXX410"],
    "pC1": ["pC1" + s for s in "abcde"],
    "vpoEN": ["vpoEN"],
    "vpo": ["DNp37"],
    "pC2l": ["CL313", "AVLP567", "AVLP568", "AVLP569", "AVLP570", "SIP200f", "SIP201f"],
    "reject": ["DNp13"],
    "oviIN": ["oviIN"],
    "oviEN": ["SMP550"],
    "dorsal": ["oviDNa_a", "oviDNa_b", "oviDNb"],
    "related": ["DNpe034", "DNpe044", "DNpe046", "DNpe047"],
    "oaIN": ["INXXX968_f"],
    "local": ["INXXX951_f"],
}
fields = "banc_888_id root_888 root_id cell_type super_class cell_sub_class side body_part_sensory body_part_effector cell_function neurotransmitter_predicted neurotransmitter_verified neuropeptide_verified".split()


def meta():
    tbl = feather.read_table(
        folder / files[0][0], columns=fields, use_threads=False, memory_map=False
    )
    for section in tbl.to_batches(max_chunksize=2048):
        yield from section.to_pylist()


def groups():
    select = {name: k for k, lines in typed.items() for name in lines}
    kept = {k: [] for k in [*typed, "bristle", "tractOA"]}
    for n in meta():
        label = n["cell_type"]
        kind = select.get(label)
        if n["cell_sub_class"] == "abdominal_terminalia_bristle":
            kind = "bristle"
        if (
            n["body_part_effector"] == "reproductive_tract"
            and n["cell_function"] == "ovulation"
        ):
            kind = "tractOA"
        if kind:
            assert n["banc_888_id"] == n["root_888"]
            kept[kind].append(n["banc_888_id"])
    for a in kept.values():
        a.sort()
    return kept


def extract():
    g = groups()
    print({k: len(v) for k, v in g.items()}, flush=True)
    assert len(set(i for v in g.values() for i in v)) == sum(map(len, g.values()))
    ids = pa.array(sorted(set(i for v in g.values() for i in v)))
    filename = folder / "pre_post_banc_v888.arrow"
    opts = ipc.IpcReadOptions(use_threads=False)
    rows = n = 0
    # Use explicit reads (not a map of the entire edge file). A 64k-row
    # record batch is discarded before the next batch is read.
    with pa.OSFile(str(folder / files[2][0]), "rb") as fd, pa.OSFile(
        str(filename) + ".part", "wb"
    ) as f:
        batches = ipc.open_file(fd, options=opts)
        with ipc.new_file(
            f, pa.schema([batches.schema.field(k) for k in ("pre", "post", "count")])
        ) as sink:
            for k in range(batches.num_record_batches):
                b = batches.get_batch(k).select(["pre", "post", "count"])
                take = pc.or_(
                    pc.is_in(b.column(0), value_set=ids),
                    pc.is_in(b.column(1), value_set=ids),
                )
                matched = b.filter(take)
                if matched.num_rows:
                    sink.write_batch(matched)
                n += b.num_rows
                rows += matched.num_rows
                if k % 50 == 0:
                    print(k, n, rows, flush=True)
    (folder / "banc-groups.json").write_text(
        json.dumps(dict(groups=g, n=n, rows=rows, source=files[2][3]), sort_keys=True)
    )
    Path(str(filename) + ".part").replace(filename)
    print(n, rows)


if __name__ == "__main__":
    extract()
