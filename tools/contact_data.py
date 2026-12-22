"""Map plausible pheromone inputs and independently check P1 molecular evidence."""
import gzip, hashlib, json, sys, tarfile, re
from collections import Counter
from pathlib import Path
import numpy as np
import pyarrow.feather as ft
from openpyxl import load_workbook
from contact_table import repo, out, save, obtain, meta


def expression():
    raw = obtain(
        "GSE223552_RAW.tar",
        "https://ftp.ncbi.nlm.nih.gov/geo/series/GSE223nnn/GSE223552/suppl/GSE223552_RAW.tar",
        "0e24d440a18ecbe4b89d5154371b6445cd361f23ede8822a9ead99b7e163bb76",
    )
    official = obtain(
        "peer2.xlsx",
        "https://static-content.springer.com/esm/art%3A10.1038%2Fs41598-026-60767-5/MediaObjects/41598_2026_60767_MOESM2_ESM.xlsx",
        "e04ac6a99ffd7d5831d06e20484fcf31b6a062c531de75fdb6455755a23c5f9e",
    )
    workbook = load_workbook(official, read_only=True, data_only=True)
    genes = {}
    for v in workbook["P1 Wholehead DiffExp"].values:
        name = str(v[2])
        if not re.match(
            "^(Nmdar|GluR|GluCl|mGluR|GABA-B|Rdl$|nAChR|Dop[12]R|Oamb$|TkR|VGlut$|fru$|Gad1$|ChAT$)",
            name,
        ):
            continue
        genes[name] = dict(id=v[3], foldLog2=v[6], padj=v[10], counts=[], cpm=[])
    samples = {}
    with tarfile.open(raw, "r") as z:
        for item in z:
            table = (
                gzip.decompress(z.extractfile(item).read())
                .decode()
                .strip()
                .splitlines()
            )
            sample = item.name[:-7]
            counts = {}
            for line in table[1:]:
                k, a, b, total = line.split()
                assert int(a) + int(b) == int(total) and k not in counts
                counts[k] = int(total)
            reads = sum(v for k, v in counts.items() if k.startswith("FBgn"))
            samples[sample] = reads
            for row in genes.values():
                n = counts.get(row["id"])
                row["counts"].append(n)
                row["cpm"].append(None if n is None else round(n * 1e6 / reads, 3))
    assert len(samples) == 8
    for k in ["Nmdar1", "Nmdar2", "GluClalpha", "GluRIA", "GluRIB", "Rdl"]:
        assert all(genes[k]["counts"])
    save(out / "p1_expression.json", dict(samples=samples, genes=genes))
    tables = {}
    for file, tag, digest in [
        (
            "s3.xlsx",
            "genotype",
            "a9df39bb4732ad6bee5472fb81820a37531f699fd0f6586a2a5348e9e94e4ff2",
        ),
        (
            "s4.xlsx",
            "comparisons",
            "45bec81857ec066678a182a4eefef56a5998003f9fb5d66ee3e2db0b31ac1fac",
        ),
    ]:
        book = load_workbook(
            obtain(file, meta + file[1:], digest), read_only=True, data_only=True
        )
        if tag == "genotype":
            tables[tag] = [
                list(v[:3])
                for v in book.active.values
                if any(
                    s in str(v[2])
                    for s in ["71G01", "25E04", "VGlut", "Ppk23", "ppk23"]
                )
            ]
        else:
            tables[tag] = {}
            for page in ["B", "C", "D", "G"]:
                q = list(book[page].values)
                selected = []
                for j, r in enumerate(q):
                    for i, v in enumerate(r):
                        if not isinstance(v, str):
                            continue
                        k = v.lower().replace("\u00a0", " ")
                        if (
                            k.startswith("fig.")
                            or "p value" in k
                            or k.startswith("number of pairs")
                        ):
                            selected.append(
                                [j + 1, i + 1, v, r[i + 1] if i + 1 < len(r) else None]
                            )
                tables[tag][page] = selected
    save(out / "experimental.json", tables)


def trace():
    raw = repo / "doomfly/connectome_data/malecns_v1"
    ann = ft.read_table(
        raw / "annotations.feather",
        columns=[
            "type",
            "bodyId",
            "status",
            "entryNerve",
            "rootSide",
            "synonyms",
            "somaSide",
            "fruDsx",
            "dimorphism",
        ],
    ).to_pandas()
    d = (
        ann[ann.status == "Traced"]
        .reset_index(drop=True)
        .astype(object)
        .where(lambda z: z.notna(), "")
    )
    nt = (
        ft.read_table(
            raw / "neurotransmitters.feather",
            columns=[
                "body",
                "ground_truth",
                "celltype_predicted_nt",
                "consensus_nt",
                "predicted_nt",
            ],
        )
        .to_pandas()
        .set_index("body")
    )
    sign = np.fromfile(repo / "fly-brain/public/data/ntsign.bin", "<f4")
    assert np.array_equal(
        d.bodyId,
        np.fromfile(
            repo / "fly-brain/public/data/neurons.bin", "<i8", len(d), offset=8
        ),
    )
    keys = set(
        [
            "LgAG1",
            "LgLG1a",
            "LgLG1b",
            "LgLG2",
            "AN05B023a",
            "AN05B102a",
            "AVLP727m",
            "pIP10",
            "dPR1",
            "DNp06",
            "AVLP243",
            "DNp31",
            "ORN_VA1v",
            "VA1v_adPN",
        ]
    )
    keys.update("LgLG" + str(i) for i in range(5, 9))
    keys.update("AN09B017" + s for s in "abcdefg")
    keys.update(v for v in set(d.type) if v.startswith(("mAL_m", "pC1_")))
    groups = {k: d.index[d.type == k].tolist() for k in sorted(keys)}
    assert all(groups.values())
    for k in ["LgLG5", "LgLG6", "LgLG7", "LgLG8"]:
        for s in ["L", "R"]:
            z = groups[k + "_" + s] = [i for i in groups[k] if d.rootSide[i] == s]
            assert all(d.entryNerve[i] == "ProLN" for i in z)
        assert len(groups[k]) == len(groups[k + "_L"]) + len(groups[k + "_R"])
    for side in ["L", "R", "unknown"]:
        groups["ORN_VA1v_" + side] = [
            i for i in groups["ORN_VA1v"] if d.rootSide[i] == side
        ]
    assert (
        sum(len(v) for k, v in groups.items() if k.startswith("ORN_VA1v_"))
        == len(groups["ORN_VA1v"])
        == 130
    )
    z = sorted({i for q in groups.values() for i in q})
    meta = nt.reindex(d.bodyId[z]).astype(object).where(lambda z: z.notna(), "")
    cells = {}
    for i in z:
        q = d.iloc[i]
        body = int(q.bodyId)
        cells[str(body)] = {
            **q.to_dict(),
            **meta.loc[body].to_dict(),
            "index": int(i),
            "sign": float(sign[i]),
        }
    folder = repo / "native_fly/graph"
    ptr, post, w = [
        np.load(folder / (key + ".npy"), mmap_mode="r")
        for key in ["ptr", "post", "counts"]
    ]
    types = d.type.to_numpy()
    table = {}
    pairs = {}
    watch = set(z)
    for k, g in groups.items():
        c = Counter()
        for i in g:
            if str(d.bodyId[i]) in pairs:
                continue
            pairs[str(d.bodyId[i])] = [
                [int(d.bodyId[post[j]]), int(w[j])]
                for j in range(ptr[i], ptr[i + 1])
                if int(post[j]) in watch
            ]
        for i in g:
            for j in range(ptr[i], ptr[i + 1]):
                c[types[post[j]]] += int(w[j])
        table[k] = {k: int(v) for k, v in c.items() if k in keys}
    save(out / "contact_cells.json", dict(cells=cells, table=table))
    save(out / "contact_pairs.json", pairs)
    selected = [
        k
        for k in groups
        if k.startswith(
            (
                "AN09B017",
                "ORN_VA1v",
                "VA1v_adPN",
                "mAL_m",
                "pC1_",
                "LgLG5",
                "LgLG6",
                "LgLG7",
                "LgLG8",
                "DNp06",
                "AVLP243",
            )
        )
    ]
    result = {k: groups[k] for k in selected}
    save(
        repo / "unified/foreleg_ids.json",
        dict(indices=result, ids={k: d.bodyId[v].tolist() for k, v in result.items()}),
    )
    print(len(z), "cells", sum(len(v) for v in pairs.values()), "pairs")


if __name__ == "__main__":
    expression()
    trace()
