"""Extract TH-VUM recording limits and paired Gr5a terminal measurements.
Folds of integrated fluorescence are not rates or synaptic conductances.
"""

from dopa_panel import write, root
from urllib.request import urlopen
from xml.etree import ElementTree
from pathlib import Path
from PIL import Image
import fitz, hashlib, os, io, sys
from statistics import mean

work = Path(os.getenv("CYBER_TH", "/tmp/cyber-th"))
sources = {}


def fetch(name, url, sha):
    p = work / name
    work.mkdir(parents=True, exist_ok=True)
    if not p.exists():
        raw = urlopen(url, timeout=60).read()
        assert hashlib.sha256(raw).hexdigest() == sha
        p.write_bytes(raw)
    b = p.read_bytes()
    assert hashlib.sha256(b).hexdigest() == sha
    sources[name] = {"url": url, "sha256": sha}
    return b


def text(name, pmcid, pmid, sha):
    x = ElementTree.fromstring(
        fetch(
            name,
            f"https://pmc-oa-opendata.s3.amazonaws.com/{pmcid}.1/{pmcid}.1.xml",
            sha,
        )
    )
    assert str(pmid) in [q.text for q in x.findall(".//article-id")]
    return " ".join(" ".join("".join(p.itertext()).split()) for p in x.findall(".//p"))


def tonic():
    paper = text(
        "Marella.xml",
        "PMC3310174",
        22405204,
        "6a9974af70ea971632863f25c0a5602b7ebc76c87224d27824a1238cd14760b6",
    )
    for s in [
        "tonic firing rate (1 Hz)",
        "highest rate (25 Hz)",
        "food-deprived for 24 hours",
        "5 animals per condition",
        "3-10 day-old females",
        "interval of 0-30 seconds",
        "did not respond to 1 M sucrose",
    ]:
        assert s in paper, s
    raw = fetch(
        "nihms-352063-f0006.jpg",
        "https://cdn.ncbi.nlm.nih.gov/pmc/blobs/f48d/3310174/434928dd6dc5/nihms-352063-f0006.jpg",
        "509fc4a5d2a3f5abe661e8da551e23e0c9cf93ed7f87f86e8932b16d56fd26d7",
    )
    img = Image.open(io.BytesIO(raw))
    assert img.mode == "L" and img.size == (517, 601)

    def regions(x, y0, y1):
        parts = []
        for y in range(y0, y1):
            if sum(img.getpixel((a, y)) < 120 for a in range(x - 4, x + 5)) < 2:
                continue
            if not parts or y > parts[-1][-1] + 1:
                parts.append([])
            parts[-1].append(y)
        return parts

    ticks = [mean(v) for v in regions(359, 20, 190)]
    assert len(ticks) == 4
    hz = lambda q: 60 * (ticks[-1] - mean(q)) / (ticks[-1] - ticks[0])
    assert all(abs(hz([k]) - val) < 0.4 for k, val in zip(ticks, [60, 40, 20, 0]))
    dots = []
    for x, y in [(389, 100), (446, 130), (504, 52)]:
        parts = regions(x, y, 189)
        dots.append([round(hz(z), 2) for z in parts if 5 <= len(z) <= 8])
    assert list(map(len, dots)) == [0, 4, 5]
    assert abs(mean(dots[2]) - 25) < 1
    return dict(
        pmid=22405204,
        sex="F",
        animalsPerCondition=5,
        seconds=30,
        starvedHours=[0, 12, 24],
        paperAverageHz=[1, None, 25],
        axis=ticks,
        isolatedDotsHz=dots,
    )


def calcium():
    s = text(
        "DopEcR.xml",
        "PMC3295637",
        22304923,
        "fdab8439f13503fb17add8a94f54b7d97a106376a255121ae49a4d2e8fdb6b9e",
    )
    for key in [
        "Adult female Drosophila melanogaster",
        "5 min exposure",
        "1mM DA",
        "6 hours of",
        "24 hrs or more",
        "Fold increase",
    ]:
        assert key in s, key
    b = fetch(
        "inagaki.pdf",
        "https://www.barnealab.com/_files/ugd/71272d_5118afb0c32c402880741d5e50b75c42.pdf",
        "3d3e36896c5c031a24623b55d25929d1171ecb0f0800ca18b52024c09db9194e",
    )
    with fitz.open(stream=b, filetype="pdf") as pdf:
        page = pdf[9]
        assert "Figure 6. Starvation" in page.get_text()
        graph = page.get_drawings()
    ticks = sorted(
        (
            d["rect"].y0
            for d in graph
            if abs(d["rect"].x0 - 82.40) < 0.05
            and abs(d["rect"].x1 - 84.03) < 0.05
            and d["type"] == "s"
            and d["rect"].height < 0.01
        ),
        reverse=True,
    )
    assert len(ticks) == 10 and all(
        abs(ticks[j - 1] - ticks[j] - 9.85) < 0.04 for j in range(1, 10)
    )
    y1, y18 = ticks[1], ticks[9]

    def fold(y):
        return round(1 + (y1 - y) * 0.8 / (y1 - y18), 5)

    levels = [0, 25, 100, 400]
    arms = ["saline", "dopamine", "DopEcR-RNAi"]

    def ismedian(d):
        r = d["rect"]
        return (
            d["type"] == "fs"
            and 88 <= r.x0 <= 235
            and 7 < r.width < 7.3
            and r.height < 0.001
            and 600 < r.y0 < 660
        )

    mid = sorted((d for d in graph if ismedian(d)), key=lambda d: d["rect"].x0)
    assert len(mid) == 12
    measures = []
    for i, q in enumerate(mid):
        r = q["rect"]
        assert max(range(3), key=q["color"].__getitem__) == [2, 0, 1][i % 3]
        boxes = [
            d["rect"]
            for d in graph
            if d["type"] == "s"
            and abs(d["rect"].x0 - r.x0) < 0.01
            and abs(d["rect"].x1 - r.x1) < 0.01
            and d["rect"].y0 <= r.y0 <= d["rect"].y1
            and d["rect"].height > 0.01
        ]
        assert len(boxes) == 1
        box = boxes[0]
        measures.append(
            dict(
                mM=levels[i // 3],
                condition=arms[i % 3],
                x=round(r.x0, 3),
                y=round(r.y0, 3),
                mid=fold(r.y0),
                lower=fold(box.y1),
                upper=fold(box.y0),
            )
        )
    return dict(
        pmid=22304923,
        sex="F",
        condition="integral F after / before, Gr5a axons, figure 6G",
        minutes=5,
        bathMM=1,
        ticks=[round(t, 4) for t in ticks],
        table=measures,
    )


if __name__ == "__main__":
    a = tonic()
    print(a)
    b = calcium()
    print([(q["mM"], q["condition"], q["mid"]) for q in b["table"]])
    write("measured", dict(sources=sources, firing=a, terminal=b))
