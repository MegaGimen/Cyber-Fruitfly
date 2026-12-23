"""Crosswalk the published SEZ annotations without executing any pickle payload."""
from palate_reference import raw, source, root, cache
from pathlib import Path
import pickletools, hashlib, sys, csv, json
from collections import Counter, defaultdict
import pyarrow.feather as ft
from urllib.request import urlopen

names = "G2N_1 usnea phantom bract Fdg roundup rattle foxglove bluebell".split()


def extract():
    p = raw / "sez_neurons.pickle"
    if not p.exists():
        p = cache / p.name
        if not p.exists():
            p.write_bytes(urlopen(source + p.name, timeout=30).read())
    view = p.read_bytes()
    sha = hashlib.sha256(view).hexdigest()
    assert sha == "2bc5a2a8289924f2de39a8e68bdc07025cb6d6c6c6ddc83a973c0cace7cec2ce"
    byname = {}
    for k, a, _ in pickletools.genops(view):
        if k.name == "SHORT_BINUNICODE":
            assert a not in byname
            name = a
            byname[name] = []
        elif k.name == "LONG1":
            byname[name].append(str(a))
        else:
            assert (
                k.name
                in "MARK APPENDS SETITEMS FRAME EMPTY_LIST APPEND PROTO MEMOIZE STOP EMPTY_DICT".split()
            )
    assert sum(map(len, byname.values())) == 372
    need = set(j for v in byname.values() for j in v)
    fly = root / "results/neural/female.tsv"
    digest = hashlib.file_digest(fly.open("rb"), "sha256").hexdigest()
    assert digest == "b214970b55d2fbe0853bba536fdcb9e28730f4eb7ab06f600491df795da683cd"
    info = {
        row["root_id"]: [row[t] for t in ("cell_type", "side", "top_nt")]
        for row in csv.DictReader(fly.open(), delimiter="\t")
        if row["root_id"] in need
    }
    candidates = set(t[0] for t in info.values() if t[0])
    ann = root / "doomfly/connectome_data/malecns_v1/annotations.feather"
    table = ft.read_table(
        ann,
        columns=["bodyId", "type", "status", "flywireType", "somaSide"],
        use_threads=False,
    )
    locations = {}
    picktypes = set(
        "GNG241 GNG232 GNG143 GNG120 GNG534 GNG353 GNG588 GNG468 GNG108 GNG159 DNg61 DNge055".split()
    )
    traced = 0
    aliases = defaultdict(set)
    for block in table.to_batches(max_chunksize=2048):
        for q in block.to_pylist():
            if q["status"] != "Traced":
                continue
            k = q["flywireType"]
            if (k in candidates or q["type"] in picktypes) and k:
                aliases[k].add(q["type"])
            if q["type"] in picktypes:
                locations.setdefault(q["type"], []).append(
                    [traced, q["bodyId"], k, q["somaSide"]]
                )
            traced += 1
    assert traced == 165122
    tally = sum(i in info for v in byname.values() for i in v)
    result = {}
    for k in names:
        ids = byname[k]
        known = sorted({info[j][0] for j in ids if j in info and info[j][0]})
        for t in known:
            for typ in aliases[t]:
                if typ:
                    picktypes.add(typ)
        result[k] = dict(
            female=[[j, info.get(j)] for j in ids],
            mapped={t: sorted(v for v in aliases[t] if v) for t in known},
        )
        print(k, len(ids), result[k]["mapped"], flush=True)
    assert tally == 308
    alias = result["G2N_1"]["mapped"]
    assert set(alias) == {"CB0616"}
    return dict(
        source=source + p.name,
        sha256=sha,
        annotations=digest,
        labels=len(byname),
        roots=372,
        found=tally,
        byName=result,
        candidates=locations,
    )


if __name__ == "__main__":
    d = extract()
    s = json.dumps(d, ensure_ascii=False, indent=2) + "\n"
    path = root / "results/unified/sap/names.json"
    if "--check" in sys.argv:
        assert path.read_text() == s
    else:
        path.write_text(s)
