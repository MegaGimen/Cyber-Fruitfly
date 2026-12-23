"""Digitize registered bar tops on the published panels; no raw observations inferred."""
from pathlib import Path
import hashlib, os, sys, json, subprocess
from urllib.request import urlopen
from PIL import Image

repo = Path(__file__).resolve().parents[1]
out = repo / "results/unified/sap"
folder = Path(os.environ.get("CYBER_INR", "/tmp/cyber-inr"))
folder.mkdir(parents=True, exist_ok=True)
root = "https://pmc-oa-opendata.s3.amazonaws.com/PMC13595129.1/"
files = {
    "ins": (
        "PMC13595129.1.pdf",
        "1ada10b61e2d457df4917a94e76a0cfc55c51c8011738cb2e9b5234814a4e645",
    ),
    "ins-s1": (
        "mmc1.pdf",
        "f9424e5e4c2b19ac4beaec38d1a318de412b15e424461752e464432689644098",
    ),
}
panels = {
    "chart2": ("ins", 6, 225, 465, 509, 1125, 807),
    "chart4": ("ins", 8, 300, 1640, 417, 465, 1154),
    "resting": ("ins-s1", 10, 300, 1700, 1030, 480, 1210),
    "tarsal": ("ins-s1", 6, 300, 547, 1465, 1080, 630),
    "survival": ("ins-s1", 6, 222, 465, 314, 1175, 387),
}
# Manually read y at the top of the filled bar or centre of error whiskers
# when individual points cover the boundary. Measured from rendered panel top.
# identifier, receptor condition, diet, sex, axis y0, ymax, height in plotted
# units, WT tops, manipulation tops, printed main p and adjusted comparisons.
marks = {
    "chart4": [
        (
            "4A",
            "DN",
            "fed",
            "F",
            454,
            134,
            200,
            [438, 364, 308, 237],
            [420, 354, 298, 237],
            0.139,
            ["**", 0.829, 0.957, 0.979],
        ),
        (
            "4B",
            "CA",
            "starved",
            "F",
            1089,
            766,
            250,
            [1063, 974, 908, 856],
            [1079, 973, 936, 894],
            "<0.05",
            ["*", 0.999, 0.072, "*"],
        ),
    ],
    "resting": [
        (
            "S6B",
            "DN",
            "starved",
            "F",
            489,
            122,
            250,
            [460, 366, 294, 242],
            [466, 378, 326, 282],
            0.142,
            [0.975, 0.988, 0.209, 0.052],
        ),
        (
            "S6C",
            "CA",
            "fed",
            "F",
            1131,
            782,
            200,
            [1113, 1040, 948, 890],
            [1119, 1032, 960, 900],
            0.612,
            [0.934, 0.931, 0.888, 0.770],
        ),
    ],
    "chart2": [
        (
            "2A",
            "DN",
            "fed",
            "F",
            303,
            41,
            100,
            [303, 286, 242, 138],
            [279, 221, 165, 64],
            "<0.0001",
            ["**", "**", "**", "***"],
        ),
        (
            "2A",
            "DN",
            "starved",
            "F",
            777,
            516,
            100,
            [709, 639, 566, 516],
            [701, 591, 554, 519],
            0.064,
            [0.982, 0.078, 0.810, 0.999],
        ),
        (
            "2B",
            "CA",
            "fed",
            "F",
            302,
            40,
            100,
            [302, 281, 249, 155],
            [302, 292, 264, 159],
            0.411,
            [0.999, 0.794, 0.932, 0.997],
        ),
        (
            "2B",
            "CA",
            "starved",
            "F",
            777,
            515,
            100,
            [734, 670, 583, 524],
            [734, 626, 565, 518],
            0.251,
            [0.999, 0.402, 0.777, 0.961],
        ),
        (
            "2C",
            "DN",
            "fed",
            "M",
            302,
            40,
            100,
            [260, 213, 124, 73],
            [225, 177, 112, 62],
            "<0.05",
            ["*", 0.085, 0.907, 0.896],
        ),
        (
            "2C",
            "DN",
            "starved",
            "M",
            776,
            515,
            100,
            [682, 623, 553, 515],
            [662, 599, 577, 515],
            0.298,
            [0.462, 0.249, 0.554, 0.999],
        ),
    ],
    "tarsal": [
        (
            "S4C",
            "DN",
            "fed",
            "F",
            535,
            167,
            100,
            [510, 482, 410, 338],
            [515, 491, 381, 342],
            0.767,
            [0.983, 0.968, 0.427, 0.998],
        ),
        (
            "S4C",
            "DN",
            "starved",
            "F",
            535,
            168,
            100,
            [481, 417, 296, 203],
            [458, 406, 267, 193],
            0.816,
            [0.537, 0.956, 0.760, 0.907],
        ),
    ],
    "survival": [
        (
            "S4A",
            "DN",
            "noFood",
            "F",
            322,
            50,
            100,
            [50, 55, 55, 63, 95, 146, 217, 260, 312, 317, 317, 318, 322],
            [50, 52, 55, 70, 95, 138, 231, 285, 304, 311, 318, 322, 322],
            0.777,
            [],
        ),
        (
            "S4A",
            "DN",
            "noFood",
            "M",
            318,
            47,
            100,
            [47, 50, 54, 139, 273, 312, 316, 318],
            [47, 50, 69, 135, 244, 313, 317, 318],
            0.595,
            [],
        ),
    ],
}


def save(p, x):
    text = json.dumps(x, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    if "--check" in sys.argv:
        assert p.read_text() == text, p
    else:
        p.write_text(text)


def main():
    for short, (fn, sha) in files.items():
        path = folder / (short + ".pdf")
        if not path.is_file():
            path.write_bytes(urlopen(root + fn, timeout=60).read())
        assert hashlib.sha256(path.read_bytes()).hexdigest() == sha
    series = {}
    for pane, (pdf, page, dpi, x, y, w, h) in panels.items():
        subprocess.run(
            [
                "pdftoppm",
                "-f",
                str(page),
                "-l",
                str(page),
                "-r",
                str(dpi),
                "-x",
                str(x),
                "-y",
                str(y),
                "-W",
                str(w),
                "-H",
                str(h),
                "-singlefile",
                "-png",
                str(folder / (pdf + ".pdf")),
                str(folder / pane),
            ],
            check=True,
        )
        with Image.open(folder / (pane + ".png")) as im:
            assert im.size == (w, h)
            for label, arm, diet, sex, zero, high, scale, wt, mut, p, q in marks[pane]:
                survival = label == "S4A"
                assert len(wt) == len(mut) and (
                    (len(wt) in [8, 13] and survival) or (len(wt) == len(q) == 4)
                )
                assert max(wt + mut) <= zero and min(wt + mut) >= high
                # Verify the tick rows and the two levels at the axis on the same rendering.
                col = {
                    "4A": 111,
                    "4B": 111,
                    "S6B": 90,
                    "S6C": 92,
                    "2A": 50,
                    "2B": 447,
                    "2C": 839,
                    "S4C": 117 if diet == "fed" else 662,
                    "S4A": 66 if sex == "F" else 651,
                }[label]
                for level in (zero, high):
                    assert all(
                        min(
                            max(im.getpixel((k, n)))
                            for n in range(level - 2, level + 3)
                        )
                        < 210
                        for k in (col - 3, col - 2, col - 1)
                    ), (label, level)
                key = label + "-" + sex + "-" + diet
                measured = lambda a: [
                    round((zero - t) * scale / (zero - high), 2) for t in a
                ]
                data = dict(
                    panel=pane,
                    sex=sex,
                    condition=diet,
                    group=arm,
                    unit="survivalPercent"
                    if survival
                    else "peakDFPercent"
                    if pane in ("chart4", "resting")
                    else "PERPercent",
                    levels=[12 * k for k in range(len(wt))]
                    if survival
                    else [10, 100, 250, 1000],
                    axis=[col, zero, high, scale],
                    ticks=[wt, mut],
                    readingBandPx=6 if pane in ("chart4", "resting") else 3,
                    WT=measured(wt),
                    treated=measured(mut),
                    mainP=p,
                    adjusted=q,
                )
                series[key] = data
                print(key, data["WT"], data["treated"])
    source = {s: dict(url=root + url, sha256=sha) for s, (url, sha) in files.items()}
    save(out / "measures.json", dict(files=source, view=panels, series=series))
    model = {
        k: dict(
            levels=v["levels"],
            control=v["WT"],
            treated=v["treated"],
            state=v["condition"],
            receptor=v["group"],
        )
        for k, v in series.items()
        if v["unit"] == "peakDFPercent"
    }
    assert len(model) == 4
    save(repo / "sap/calcium.json", model)


if __name__ == "__main__":
    main()
