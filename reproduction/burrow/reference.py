"""Read the authors' public files, store aggregate timings outside the solver."""
from pathlib import Path
from collections import defaultdict
from statistics import median, fmean
from zipfile import ZipFile
import hashlib, sys, json, os, urllib.request, xml.etree.ElementTree as ET
import numpy as np
from scipy.io import loadmat

here = Path(__file__).resolve().parent
root = here.parents[1]
target = root / "results/reproduction/surface-reference.json"
source = "https://raw.githubusercontent.com/axellaboratory/Cury_and_Axel_2023/"
revision = "85c239b6912b128a4dcf88f68b9f84e0d3691621"
cache = Path(os.environ.get("CYBER_BURROW", root.parent / "Cury_and_Axel_2023/data"))
sha = {
    "CS_firmness.xlsx": "2426b806166261ca9ea380c331f130dad3061d075482bdd03ef20ecd3d09bd94",
    "silenced_firmness.xlsx": "3009795205018bf94c8f5eddb706b7056f5111ec19d5e9badb72f5d34bd1cd20",
    "CS_annotations.mat": "c20744ca82174267b8ddb912d14d9e476cc5782f1751fbf4600adfd5e748e1f6",
    "PU_stim.mat": "60af6cb1828b226b18664e1b0931fa4300df9545944b13af254067a6c263d813",
    "CMU_2photon.mat": "b502abf32f5771a449aed953a766d60170977e0971a4e63c86a90689aef4382c",
}


def local(file):
    p = cache / file
    if not p.is_file():
        cache.mkdir(exist_ok=True, parents=True)
        tmp = p.with_suffix(p.suffix + ".part")
        with urllib.request.urlopen(
            source + revision + "/data/" + file, timeout=60
        ) as stream, tmp.open("wb") as out:
            while data := stream.read(1 << 16):
                out.write(data)
        if hashlib.sha256(tmp.read_bytes()).hexdigest() != sha[file]:
            raise ValueError(file)
        tmp.replace(p)
    if hashlib.sha256(p.read_bytes()).hexdigest() != sha[file]:
        raise ValueError(file)
    return p


def describe(v):
    a = np.array(v, dtype=float)
    if not len(a):
        return dict(n=0)
    assert np.isfinite(a).all()
    return dict(
        n=len(a),
        minimum=float(a.min()),
        q25=float(np.quantile(a, 0.25)),
        median=float(np.median(a)),
        q75=float(np.quantile(a, 0.75)),
        maximum=float(a.max()),
        mean=round(float(a.mean()), 7),
    )


def components(row):
    q = np.diff(np.r_[0, row, 0])
    return list(zip(np.flatnonzero(q == 1), np.flatnonzero(q == -1), strict=True))


def annotations():
    # At 20 Hz, frame 1201 (one-based) marks egg out. Raw channel 3 is
    # an onset marker; channel 4 marks the duration of the entire bout.
    trace = loadmat(local("CS_annotations.mat"))["param_ann"].astype(bool)
    assert trace.shape == (7, 176, 2401)
    assert trace[4, :, 1200].all() and trace[4].sum() == 176
    final = []
    interrupted = []
    gap = []
    reexplore = 0
    censored = 0
    missing = 0
    first_bend = []
    final_bend = []
    detach = []
    recover = []
    rebend = 0
    for rec in range(176):
        moving, per, bend, burrow, egg, groom, drag = trace[:, rec]
        starts = np.flatnonzero(bend[:1200])
        if starts.size:
            first_bend.append((1200 - starts[0]) / 20)
        if drag[1201]:
            detach.append((components(drag)[0][1] - 1201) / 20)
        episodes = components(burrow[:1200])
        if not episodes or episodes[-1][1] != 1200:
            missing += 1
            continue
        for j, (a, b) in enumerate(episodes):
            if a == 0:
                censored += 1
                continue
            if b == 1200:
                final.append((b - a) / 20)
                near = starts[starts <= a]
                if near.size:
                    final_bend.append((a - near[-1]) / 20)
            else:
                interrupted.append((b - a) / 20)
                c = episodes[j + 1][0]
                gap.append((c - b) / 20)
                reexplore += int((moving[b:c] | per[b:c]).any())
                rebend += int(bend[b:c].any())
                subsequent = np.flatnonzero(moving[b:c])
                if subsequent.size:
                    recover.append(subsequent[0] / 20)
    return dict(
        fps=20,
        flies=18,
        events=176,
        missingTerminalBout=missing,
        leftCensoredEpisodes=censored,
        bendToEgg=describe(first_bend),
        lastBendToFinalBurrowing=describe(final_bend),
        completeBurrowing=describe(final),
        earlierBurrowing=describe(interrupted),
        toNextAttempt=describe(gap),
        followedByMotionOrProboscis=reexplore,
        followedByBend=rebend,
        toFirstMotionWithinGap=describe(recover),
        detachment=describe(detach),
    )


def sheet(file, fields):
    with ZipFile(local(file)) as f:
        with f.open("xl/worksheets/sheet1.xml") as h:
            for _, r in ET.iterparse(h):
                if not r.tag.endswith("}row"):
                    continue
                cells = {c.get("r")[0]: c.findtext("{*}v") for c in r}
                v = [cells.get(k) for k in fields]
                if any(x is not None for x in v):
                    assert None not in v
                    yield tuple(map(float, v))
                r.clear()


def embed(rows):
    means = [(i + 0.5 * j) / (i + j + k) for i, j, k in rows if i + j + k >= 1]
    sums = [int(sum(x)) for x in zip(*rows)]
    return dict(
        flies=len(rows),
        none=len(rows) - len(means),
        inside=sums[0],
        partial=sums[1],
        onTop=sums[2],
        meanPerNonemptyFly=round(fmean(means), 5) if means else None,
        pooled=round((sums[0] + 0.5 * sums[1]) / sum(sums), 5) if means else None,
    )


def rigidity():
    groups = defaultdict(list)
    perturbed = defaultdict(list)
    for c, *v in sheet("CS_firmness.xlsx", "ABCD"):
        groups[c].append(v)
    ids = {
        2: "empty-Kir",
        5: "ATB1-Kir",
        11: "ATB1-GFP",
        13: "PU1-Kir",
        14: "PU2-Kir",
        15: "PU1-GFP",
        16: "PU2-GFP",
    }
    for i, c, *v in sheet("silenced_firmness.xlsx", "ABCDE"):
        if i in ids:
            perturbed[(ids[i], c)].append(v)
    return dict(
        CS=[dict(percent=c, **embed(v)) for c, v in sorted(groups.items())],
        experimental=[
            dict(genotype=k, percent=c, **embed(v))
            for (k, c), v in sorted(perturbed.items())
        ],
    )


def stimulation():
    q = loadmat(local("PU_stim.mat"))["PU_stim"]
    assert q.shape == (399, 7)
    return [
        dict(protocolCode=float(x), stopDelay=describe(q[q[:, 0] == x, 2]))
        for x in sorted(set(q[:, 0]))
    ]


def calcium():
    # The published files refer to external GCaMP traces. Only the
    # annotated event frames present in the archive are used.
    records = loadmat(local("CMU_2photon.mat"), simplify_cells=True)["CMU_2p"]
    deltas = []
    for fly in records:
        channels = fly["i"]
        if isinstance(channels, dict):
            channels = [channels]
        dts = [
            (int(fly["expel"]) - int(np.max(t["pre_events"]))) / 10 for t in channels
        ]
        deltas.append(dts)
    return dict(
        fps=10,
        recordings=len(deltas),
        lastMarkedEventBeforeExitSeconds=deltas,
        perFlyMedian=describe([median(x) for x in deltas]),
    )


data = dict(
    article="10.1038/s41593-023-01332-5",
    repository="https://github.com/axellaboratory/Cury_and_Axel_2023/tree/" + revision,
    files=sha,
    behavior=annotations(),
    cmu=calcium(),
    PU=stimulation(),
    byAgarose=rigidity(),
)
text = json.dumps(data, indent=2, allow_nan=False) + "\n"
if "--check" in sys.argv:
    assert json.loads(target.read_text()) == data
else:
    target.write_text(text)
for k, v in data["behavior"].items():
    print(k, v)
print("CMU", data["cmu"])
print("firmness", len(data["byAgarose"]["CS"]), len(data["byAgarose"]["experimental"]))
