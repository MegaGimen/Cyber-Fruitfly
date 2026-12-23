"""Keep the air, solution and mixed-stimulus measurements on separate axes."""
from pathlib import Path
import os, sys, hashlib, json
from urllib.request import urlopen
from statistics import mean
import fitz
from PIL import Image

local = Path(os.environ.get("CYBER_INR_ODOR", "/tmp/cyber-gr-odor"))
local.mkdir(parents=True, exist_ok=True)
repo = Path(__file__).resolve().parents[1]
src = {
    "study.pdf": (
        "https://pmc-oa-opendata.s3.amazonaws.com/PMC12321263.1/PMC12321263.1.pdf",
        "8a23d7b15bef188e8747bdd55081ac329084cda52fb85983a6cfb3050f054a6d",
    ),
    "banana2.jpg": (
        "https://cdn.elifesciences.org/articles/101440/elife-101440-fig3-figsupp3-v1.jpg",
        "544c3cc50f529034e591bf187c36c46aafcd270ee63f82bf969e188705bba887",
    ),
    "same.jpg": (
        "https://pmc-oa-opendata.s3.amazonaws.com/PMC12321263.1/elife-101440-fig3-figsupp1.jpg",
        "b00427abf392f4fece6882dd768cefe3b5c63b8dea9ffc305d178411afd7472c",
    ),
}


def resources():
    for name, (url, digest) in src.items():
        path = local / name
        if not path.is_file():
            path.write_bytes(urlopen(url, timeout=45).read())
        assert hashlib.sha256(path.read_bytes()).hexdigest() == digest


def vector(page, x, start, end, scale, names):
    # Black mean dots (filled). Grey median lines and ranges are not means.
    pts = []
    axis = set()
    for shape in page.get_drawings():
        r = shape["rect"]
        if (
            r.x0 > x
            and r.y0 > start
            and r.y1 < end
            and 1 < r.width < 6
            and 1 < r.height < 6
            and shape["fill"] == (0.0, 0.0, 0.0)
        ):
            pts.append((round((r.x0 + r.x1) / 2, 3), round((r.y0 + r.y1) / 2, 3)))
        for item in shape["items"]:
            if item[0] != "l":
                continue
            _, p, q = item
            if (
                abs(p.y - q.y) < 0.1
                and abs(p.x - x) < 3
                and abs(q.x - x) < 4
                and start < p.y < end
            ):
                axis.add(round(p.y, 2))
    pts.sort()
    assert len(pts) == len(names)
    top = min(axis)
    zero = max(axis)
    assert 80 < zero - top < 125
    return dict(
        top=top,
        zero=zero,
        scale=scale,
        meanXY=pts,
        rate={
            k: round((zero - z) * scale / (zero - top), 4)
            for k, (u, z) in zip(names, pts)
        },
    )


def save(p, obj):
    t = json.dumps(obj, indent=2) + "\n"
    if "--check" in sys.argv:
        assert p.read_text() == t
    else:
        p.write_text(t)


def read():
    resources()
    d = fitz.open(local / "study.pdf")
    classes = ["control", "MCH1pc", "banana1pc", "sucrose100mM"]
    l = vector(d[7], 418, 75, 175, 120, classes)
    i = vector(d[7], 418, 194, 288, 120, classes)
    combo = vector(d[8], 352, 85, 215, 60, ["sucrose025pc", "banana01pc", "both"])
    # These raster positions were read manually. Retain negative signals.
    x = [1089, 1207, 1324, 1441, 1558]
    y = [471, 472, 371, 316, 188]
    time = [466, 434, 399, 362, 304]
    with Image.open(local / "banana2.jpg") as image:
        for v, u in zip(x, y):
            assert max(image.getpixel((v, u))) < 145
        for v, u in zip([239, 357, 474, 591, 708], time):
            assert max(image.getpixel((v, u))) < 145
    cn = [0.0001, 0.01, 0.1, 0.3, 0.5]
    vapor = dict(
        dilution=cn,
        points=[x, y],
        zero=466,
        upper=82,
        peakDelta=[round((466 - v) * 60 / 384, 4) for v in y],
        durationY=time,
        perS=[round((472 - v) * 0.6 / (472 - 103), 4) for v in time],
        samples=5,
        calcium="Gr5a GCaMP6s",
    )
    # Fig 3 supplement 1I. These are responses to MCH and to sucrose.
    # They do not provide a paired banana-delivery calibration.
    with Image.open(local / "same.jpg") as img:
        points = [(72, 853), (99, 846), (135, 836), (159, 839), (207, 808), (218, 753)]
        for a, b in points:
            assert (
                min(
                    max(img.getpixel((a + u, b + v)))
                    for u in [-1, 0, 1]
                    for v in [-1, 0, 1]
                )
                < 150
            )
    pairs = {
        "pixels": points,
        "sugarMCH": [
            [round(140 + (a - 68) * 120 / 157, 3), round((883 - b) * 120 / 148, 3)]
            for a, b in points
        ],
    }
    x, y = zip(*points)
    p0, p1 = mean(x), mean(y)
    r2 = sum((a - p0) * (b - p1) for a, b in points) ** 2 / (
        sum((a - p0) ** 2 for a in x) * sum((b - p1) ** 2 for b in y)
    )
    print("fit check", r2)
    assert abs(r2 - 0.73) < 0.02
    pairs["r2"] = round(r2, 5)
    table = dict(
        sources=src, fig4L=l, fig4I=i, fig5=combo, air=vapor, correlation=pairs
    )
    save(repo / "results/unified/sap/aroma.json", table)
    print(
        "L", l["rate"], "I", i["rate"], "mix", combo["rate"], "air", vapor["peakDelta"]
    )


if __name__ == "__main__":
    read()
