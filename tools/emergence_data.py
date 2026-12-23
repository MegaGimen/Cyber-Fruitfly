"""Read each vector mark of Seong et al. S4 and deployment measurements from Hadjaje et al."""
from pathlib import Path
from statistics import median, mean, stdev
import fitz
import requests, json, sys, os, hashlib, zipfile, csv, collections, math

root = Path(__file__).resolve().parents[1]
temp = Path(os.environ.get("CYBER_EXPANSION", "/tmp/cyber-ecdy"))
temp.mkdir(parents=True, exist_ok=True)
sources = {
    "su.pdf": (
        "PMC10448111.1/mmc1.pdf",
        "f2dce1438290e9da4f33512dfc83db5da46909b70db1833eebbde9d05301ae78",
    ),
    "source.zip": (
        "PMC11634967.1/41467_2024_54527_MOESM18_ESM.zip",
        "19cf27b3b649de05f9893119fc84dc1e26c5f8e399469f50d64628e462670a15",
    ),
}


def load(name):
    p = temp / name
    src, sha = sources[name]
    if not p.exists():
        r = requests.get("https://pmc-oa-opendata.s3.amazonaws.com/" + src, timeout=60)
        r.raise_for_status()
        assert hashlib.sha256(r.content).hexdigest() == sha
        p.write_bytes(r.content)
    assert hashlib.sha256(p.read_bytes()).hexdigest() == sha
    return p


def records():
    f = fitz.open(load("su.pdf"))
    a = f[4]
    assert "Figure S4" in a.get_text()
    d = a.get_drawings()
    (axis,) = [
        v["rect"] for v in d if v["rect"].width < 0.01 and v["rect"].height > 240
    ]
    tick = sorted(
        v["rect"].y0
        for v in d
        if abs(v["rect"].x1 - axis.x0) < 0.01
        and 5 < v["rect"].width < 8
        and v["rect"].height < 0.01
    )
    assert len(tick) == 5 and all(
        abs(y - (tick[0] + k * (tick[-1] - tick[0]) / 4)) < 0.005
        for k, y in enumerate(tick)
    )
    centre = sorted(
        v["rect"].x0
        for v in d
        if abs(v["rect"].y0 - axis.y1) < 0.01
        and 5 < v["rect"].height < 8
        and v["rect"].width < 0.01
    )
    assert len(centre) == 3
    marks = {n: dict(M=[], F=[]) for n in ["CS", "OrR", "w1118"]}
    error = 0
    for path in d:
        if len(path["items"]) != 4 or not path["fill"]:
            continue
        rect = path["rect"]
        assert abs(rect.width - rect.height) < 0.005 and 3 < rect.width < 6
        x, y = (rect.x0 + rect.x1) / 2, (rect.y0 + rect.y1) / 2
        code = tuple(round(a, 2) for a in path["fill"])
        sex = {(0.31, 0.63, 1.0): "M", (1.0, 0.17, 0.05): "F"}[code]
        j = min(range(3), key=lambda i: abs(centre[i] - x))
        assert abs(centre[j] - x) < 26 and ((x < centre[j]) == (sex == "M"))
        age = 240 * (tick[-1] - y) / (tick[-1] - tick[0])
        error = max(error, abs(age - round(age)))
        marks[list(marks)[j]][sex].append(round(age))
    assert error < 0.13
    for group, expected in zip(marks.values(), [(12, 11), (12, 12), (12, 10)]):
        assert tuple(map(len, group.values())) == expected
        for v in group.values():
            v.sort()
    return marks, dict(
        ticks=[round(x, 4) for x in tick],
        centres=[round(x, 4) for x in centre],
        largestDeviationMin=round(error, 4),
    )


def isotonic(y):
    blocks = []
    for v in y:
        blocks.append([v, 1])
        while len(blocks) > 1 and blocks[-1][0] < blocks[-2][0]:
            b, m = blocks.pop()
            a, n = blocks.pop()
            blocks.append([(a * n + b * m) / (n + m), m + n])
    return [x for x, n in blocks for i in range(n)]


def measurements():
    with zipfile.ZipFile(load("source.zip")) as f:

        def table(k, names):
            v = list(
                csv.reader(f.read("source_data/" + k + ".txt").decode().splitlines())
            )
            assert v[0] == names
            return [list(map(float, x)) for x in v[1:]]

        pressure = table("fig1d/fig1d", ["t_s", "P_Pa"])
        assert [x for x, y in pressure] == list(range(-611, 1790))
        # Peak and consecutive samples above 90% of the observed one-minute
        # plateau median. Report pressure only as a separate physical control.
        blocks = [
            (t, median([p for x, p in pressure if t <= x < t + 60]))
            for t in range(-600, 1740, 60)
        ]
        peak = max(p for t, p in blocks)
        plateau = [t for t, p in blocks if p >= 0.9 * peak]
        assert plateau == list(range(plateau[0], plateau[-1] + 1, 60))
        stats = dict(
            n=len(pressure),
            start=plateau[0],
            end=plateau[-1] + 60,
            medianPa=round(
                median([y for x, y in pressure if plateau[0] <= x < plateau[-1] + 60]),
                3,
            ),
            block60s=[[t, round(v, 3)] for t, v in blocks],
        )
        original = []
        curves = []
        for k in ["F1", "F2", "F3"]:
            samples = table("fig2b/fig2b_" + k, ["t_min", "Lambda"])
            t, y = zip(*samples)
            assert all(x < z for x, z in zip(t, t[1:]))
            v = isotonic(y)
            curve = [
                [int(round((x - t[-1]) * 60)), round(a / v[-1], 10)]
                for x, a in zip(t, v)
            ]
            assert curve[-1] == [0, 1] and 0.3 < curve[0][1] < 0.4
            assert all(abs((x - t[-1]) * 60 - z[0]) < 1e-6 for x, z in zip(t, curve))
            original.append(
                dict(
                    name=k,
                    points=len(t),
                    length0=curve[0][1],
                    endRatio=round(v[-1], 8),
                    maxFitChange=round(max(abs(r - a) for r, a in zip(v, y)), 7),
                    pointsMinRatio=samples,
                )
            )
            curves.append(curve)
        assert sum(map(len, curves)) == 53
    return original, curves, stats


def write(p, d):
    s = json.dumps(d, separators=(",", ":"), ensure_ascii=False, allow_nan=False) + "\n"
    if "--check" in sys.argv:
        assert p.read_text() == s, p
    else:
        p.write_text(s)


def run():
    marks, axes = records()
    reported = {}
    for k, g in marks.items():
        a = sorted(g["M"] + g["F"])
        reported[k] = [
            len(a),
            min(a),
            median(a),
            max(a),
            round(mean(a), 3),
            round(stdev(a), 3),
        ]
    original, curves, stats = measurements()
    default = sorted(marks["CS"]["M"] + marks["CS"]["F"])
    assert len(default) == 23 and min(default) * 60 > max(-u[0][0] for u in curves)
    write(
        root / "results/unified/emergence/measured.json",
        dict(
            source=sources,
            figure="Seong Fig S4",
            minutes=marks,
            axis=axes,
            summary=reported,
            pressure=stats,
            wing=original,
        ),
    )
    write(root / "emergence/curves.json", dict(minutes=default, curves=curves))
    print(
        reported,
        stats["start"],
        stats["end"],
        stats["medianPa"],
        [k["length0"] for k in original],
    )


if __name__ == "__main__":
    run()
