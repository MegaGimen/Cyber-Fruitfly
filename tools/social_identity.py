"""Cell-identity audit. Keep ambiguous female/male matches separate from typed lines."""
import hashlib, json, os, sys, time, urllib.request
from collections import Counter
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import pyarrow.feather as ft

root = Path(__file__).resolve().parents[1]
out = root / "results/unified/identity"
raw = root / "doomfly/connectome_data/malecns_v1"
graph = root / "native_fly/graph"
cache = Path(os.environ.get("CYBER_MORPH", "/tmp/agg/morph"))
check = "--check" in sys.argv
ids = np.fromfile(
    root / "fly-brain/public/data/neurons.bin", "<i8", count=165122, offset=8
)
ann = ft.read_table(
    raw / "annotations.feather",
    columns=[
        "bodyId",
        "status",
        "type",
        "somaSide",
        "somaLocation",
        "dimorphism",
        "fruDsx",
        "superclass",
        "flywireType",
        "synonyms",
    ],
).to_pandas()
ann = ann[ann.status == "Traced"].reset_index(drop=True)
assert np.array_equal(ann.bodyId, ids)
t = ann.type.fillna("")
ann["nt"] = (
    ft.read_table(raw / "neurotransmitters.feather", columns=["body", "consensus_nt"])
    .to_pandas()
    .set_index("body")
    .consensus_nt.reindex(ids)
    .fillna("?")
    .to_numpy()
)
ptr, post, w = [
    np.load(graph / (key + ".npy"), mmap_mode="r") for key in ["ptr", "post", "counts"]
]


def save(name, data):
    p = out / name
    if check:
        assert json.loads(p.read_text()) == data, name
    else:
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def get_cached(path, url, digest=None):
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        for i in range(3):
            try:
                with urllib.request.urlopen(url, timeout=35) as r:
                    content = r.read()
                if path.suffix == ".swc":
                    assert content.startswith(b"#")
                if digest:
                    assert hashlib.sha256(content).hexdigest() == digest
                path.write_bytes(content)
                break
            except Exception:
                if i == 2:
                    raise
                time.sleep(1)
    actual = hashlib.sha256(path.read_bytes()).hexdigest()
    if digest:
        assert digest == actual
    return actual


def selected():
    return ann[
        (ann.superclass == "cb_intrinsic")
        & (
            ann.fruDsx.fillna("").str.startswith("dsx")
            | t.str.startswith("pC1")
            | (t == "AVLP727m")
        )
    ]


def classify(q):
    if not str(q.fruDsx).startswith("dsx"):
        return "contrast"
    if q.dimorphism not in ("male-specific", "potentially male-specific"):
        return "shared-search"
    if str(q.type).startswith("pC1_"):
        return "male-search"
    return "other-dsx"


def skeletons():
    def fetch(row):
        q = ann.iloc[row]
        stem = str(q.bodyId) + ".swc"
        hashes = {}
        for sub, space in [("sk", "unisex-template"), ("original", "malecns")]:
            path = cache / sub / stem
            hashes[sub] = get_cached(
                path,
                "https://storage.googleapis.com/flyem-male-cns/v1.0/segmentation/skeletons-"
                + space
                + "/skeletons-swc/"
                + stem,
            )
        return [int(q.bodyId), hashes]

    with ThreadPoolExecutor(max_workers=3) as pool:
        manifest = list(pool.map(fetch, selected().index))
    save("skeleton_hashes.json", manifest)
    print("skeleton pairs", len(manifest))


def connectivity():
    # Rubin et al. use P1 numbers; Traced v1 uses pC1_ for the male-specific types.
    refs = {
        "SS59911": ["pC1x_a", "pC1x_b", "pC1x_d"],
        "SS86900": ["aIPg_m2", "aIPg_m4", "aIPg1"],
        "SS03661": ["pC1_4a", "pC1_4b", "pC1_12b"],
        "SS100769": ["pC1_1a"],
        "SS100895": ["pC1_19"],
        "SS100498": ["pC1_10b", "pC1_10d"],
        "SS100593": ["pC1_2a", "pC1_2b", "pC1_2a/2b"],
        "SS106638": ["pC1_13a", "pC1_14a", "pC1_14b"],
        "SS108135": ["pC1x_a"],
        "SS100944": ["pC1_10c", "pC1_10d"],
        "SS101570": ["pC1x_a"],
        "SS108033": ["pC1x_b"],
        "SS39313": ["pC1x_a", "pC1x_c"],
        "SS01539": ["pC1_12b"],
        "SS100896": ["pC1_15a", "pC1_15b", "pC1_15c", "pC1_16b"],
        "SS100424": ["pC1_17a", "pC1_17b"],
        "SS46542": ["pIP10"],
    }
    singles = [
        "pC1x_a",
        "pC1x_b",
        "pC1x_c",
        "pC1x_d",
        "pC1_18a",
        "pC1_18b",
        "pC1_10c",
        "pC1_10d",
        "pC1_19",
        "SMP054",
        "SMP333",
        "aIPg_m2",
        "aIPg_m4",
        "aIPg1",
        "aIPg2",
        "AVLP727m",
        "DA1_lPN",
        "DL3_lPN",
        "LH003m",
        "AVLP491",
        "AVLP710m",
        "TuTuA_1",
        "TuTuA_2",
        "LC10a",
        "LC16",
        "DNpe050",
        "DNp60",
        "DNp31",
        "dPR1",
        "DNp13",
        "pIP10",
        "pMP2",
        "DNa02",
        "DNg13",
        "vpoEN",
    ]
    groups = {key: ann.index[t.isin(names)].tolist() for key, names in refs.items()}
    for key in singles:
        idx = ann.index[t == key].tolist()
        if idx:
            groups[key] = idx
        else:
            print("not annotated", key)
    groups["AIP"] = ann.index[t.str.startswith("CL062_")].tolist()
    groups["wing"] = sum(
        [
            json.loads((root / "unified/native_ids.json").read_text())["indices"][k]
            for k in ["left", "right"]
        ],
        [],
    )
    # File names from final overlays in Rubin et al. Curr Biol (2026) video S1.
    annotated = {
        "SS99350": [
            31,
            [
                12442,
                20117,
                20803,
                519518,
                522419,
                16719,
                17867,
                13562,
                17089,
                17851,
                18554,
            ],
        ],
        "SS100498": [55, [26153, 30699, 515977, 517519, 19968, 20580, 30546]],
        "SS100593": [73, [15329, 17564, 519297, 524747, 17387, 18913, 19705]],
        "SS100769": [95, [15208, 19085, 20255, 29280, 519914, 524296, 526918]],
        "SS100895": [111, [125721, 127881, 156865, 170209, 68624, 79642, 98113]],
        "SS106638": [
            139,
            [19672, 25204, 23695, 29214, 33553, 44515, 516522, 55986, 25740, 46570],
        ],
        "SS86900": [
            163,
            [
                15807,
                305105,
                555385,
                76910,
                10498,
                12079,
                15464,
                15990,
                16577,
                16665,
                16804,
                17805,
                525455,
                74363,
            ],
        ],
    }
    labeled = {}
    for line, (time, rows) in annotated.items():
        idxs = ann.index[ann.bodyId.isin(rows)].tolist()
        if line == "SS99350":
            groups[line] = idxs
        ref = groups[line]
        found = set(map(int, ids[ref]))
        labeled[line] = dict(
            second=time,
            filenames=rows,
            missing=sorted(set(rows) - found),
            extra=sorted(found - set(rows)),
            types=sorted(set(t[idxs])),
        )
    save(
        "rubin_video.json",
        dict(
            doi="10.1016/j.cub.2026.08.013",
            source="https://ars.els-cdn.com/content/image/1-s2.0-S0960982226010237-mmc4.mp4",
            sha256="5df9d7421e8c1a43062176dee0a1c605575277a75259e21321116e4e19d15008",
            labels=labeled,
        ),
    )
    assert not labeled["SS86900"]["missing"] and not labeled["SS86900"]["extra"]
    assert all(groups.values())
    assert len(groups["SS59911"]) == 6 and len(groups["SS86900"]) == 14
    # Store annotations for every directly presynaptic cell, regardless of
    # firing, so the electrical replays also work with the public graph alone.
    target = groups["wing"] + groups["dPR1"] + groups["DNp31"]
    pres = set()
    for j in range(0, len(post), 250000):
        locations = j + np.flatnonzero(np.isin(post[j : j + 250000], target))
        pres.update(np.searchsorted(ptr, locations, side="right") - 1)
    save(
        "afferent_types.json",
        {str(ids[i]): t.iloc[i] or ann.superclass.iloc[i] for i in sorted(pres)},
    )
    projections = {}

    def inputs(src):
        c = Counter()
        for i in src:
            for k in range(ptr[i], ptr[i + 1]):
                c[int(post[k])] += int(w[k])
        return c

    for k, rows in groups.items():
        c = inputs(rows)
        projections[k] = {
            z: sum(c[v] for v in vec)
            for z, vec in groups.items()
            if any(v in c for v in vec)
        }
    print("SMP054 inputs", [(s, projections[s].get("SMP054", 0)) for s in refs])
    cells = {}
    for i, q in selected().iterrows():
        cells[str(q.bodyId)] = {
            "type": q.type,
            "side": q.somaSide,
            "dimorphism": q.dimorphism or None,
            "fruDsx": q.fruDsx,
            "screen": classify(q),
            "nt": q.nt,
            "female": q.flywireType or None,
        }
    lab = {k: [int(ids[i]) for i in rows] for k, rows in groups.items()}
    save(
        "anatomy.json",
        dict(driverTypes=refs, bodyIds=lab, projections=projections, screen=cells),
    )
    live = [
        "SS59911",
        "SS86900",
        "SMP054",
        "TuTuA_1",
        "TuTuA_2",
        "pIP10",
        "pMP2",
        "dPR1",
        "DNp31",
    ]
    save(
        root / "unified/social_ids.json",
        dict(indices={k: groups[k] for k in live}, ids={k: lab[k] for k in live}),
    )
    print("sample", Counter(x["screen"] for x in cells.values()))
    save(
        "synapses.json",
        [
            [int(ids[i]), int(ids[v]), count]
            for i in selected().index
            for v, count in sorted(inputs([i]).items())
            if str(ids[v]) in cells
        ],
    )


if __name__ == "__main__":
    connectivity()
    if "--skeletons" in sys.argv:
        skeletons()
