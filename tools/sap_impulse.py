"""Re-read a projected dose plot and the time course of sugar responses.
The camera fit uses only tick locations. No motor output is imported.
"""
from pathlib import Path
from urllib.request import urlopen
from PIL import Image
import sys, os, hashlib, json, subprocess, statistics
import numpy as np

root = Path(__file__).resolve().parents[1]
folder = Path(os.environ.get("CYBER_INR", "/tmp/cyber-inr"))
folder.mkdir(parents=True, exist_ok=True)
sources = {
    "type": (
        "https://cris.ucr.edu/sites/default/files/2019-02/2007_dahanukar_et_al.pdf",
        "657823871c3da187a7dee2244033faf03802aba23059363b1b1b21aa2451aaf1",
    ),
    "habituate": (
        "https://pmc-oa-opendata.s3.amazonaws.com/PMC11100615.1/PMC11100615.1.pdf",
        "d1c0f1d189343f9034ed0f300bb64a87ba5dd5e6fa58383201d5b397c6f1fa71",
    ),
}
panels = {
    "matrix": ("type", 2, 350, 1330, 2455, 970, 761),
    "dosage": ("type", 2, 320, 1210, 1015, 815, 1266),
    "first": ("habituate", 11, 400, 2270, 662, 528, 553),
    "adaptation": ("habituate", 9, 300, 416, 1773, 701, 454),
}


def write(p, x):
    t = json.dumps(x, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    if "--check" in sys.argv:
        assert p.read_text() == t, p
    else:
        p.write_text(t)


def load():
    for k, (url, digest) in sources.items():
        p = folder / (k + ".pdf")
        if not p.is_file():
            p.write_bytes(urlopen(url, timeout=60).read())
        assert hashlib.sha256(p.read_bytes()).hexdigest() == digest
    for pane, (name, page, dpi, x, y, w, h) in panels.items():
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
                str(folder / (name + ".pdf")),
                str(folder / pane),
            ],
            check=True,
        )


def dose():
    # 13 sugars, seven half-log concentrations, vertical in spikes per second.
    pts = [
        (0, 0, 0, 144, 587),
        (12, 0, 0, 576, 694),
        (12, 6, 0, 738, 485),
        (0, 0, 160, 112, 176),
        (0, 6, 160, 352, 47.5),
        (12, 6, 160, 762.5, 100.6),
    ]
    xs = [144, 176, 210, 244, 279, 315, 351, 388, 425, 462, 500, 538, 576]
    ys = [587, 595, 604, 612, 620, 629, 638, 648, 656, 665, 675, 684, 694]
    pts.extend(
        (j, 0, 0, x, y) for j, (x, y) in enumerate(zip(xs, ys)) if j not in [0, 12]
    )
    pts.extend(
        (0, 0, i, x, y)
        for i, x, y in [
            (20, 140, 542),
            (40, 136, 495),
            (60, 132, 446),
            (80, 128, 394),
            (100, 124, 340),
            (120, 120, 286),
            (140, 116, 231),
        ]
    )
    pts.extend(
        (12, j, 0, x, y)
        for j, (x, y) in enumerate(
            [
                (576, 694),
                (609, 651),
                (638, 612),
                (667, 578),
                (693, 546),
                (716, 514),
                (738, 485),
            ]
        )
        if j not in [0, 6]
    )
    A = []
    b = []
    for i, j, k, x, y in pts:
        A.extend(
            [
                [i, j, k, 1, 0, 0, 0, 0, -x * i, -x * j, -x * k],
                [0, 0, 0, 0, i, j, k, 1, -y * i, -y * j, -y * k],
            ]
        )
        b.extend([x, y])
    C = np.append(np.linalg.lstsq(A, b, rcond=None)[0], 1).reshape((3, 4))

    def proj(i, j, k):
        c = C @ [i, j, k, 1]
        return c[:2] / c[2]

    err = max(np.linalg.norm(proj(i, j, k) - [x, y]) for i, j, k, x, y in pts)
    assert err < 4

    def infer(j, x, y):
        p = C @ [4, j, 0, 1]
        q = np.array([x, y, 1])
        # Intersection with the measured row on the graph at a fixed dose.
        z = (p[1] - y * p[2]) / (y * C[2, 2] - C[1, 2])
        return float(z), float(np.linalg.norm(proj(4, j, z) - q[:2]))

    marked = [
        (279, 620),
        (319, 581),
        (354, 536),
        (386, 428),
        (419, 281),
        (449, 230),
        (480, 203),
    ]
    with Image.open(folder / "matrix.png") as im:
        for x, y in marked:
            assert any(
                max(im.getpixel((x + i, y + j))) < 105
                for i in range(-4, 5)
                for j in range(-4, 5)
            )
    results = []
    for j, (x, y) in enumerate(marked):
        z, dist = infer(j, x, y)
        assert dist < 3
        results.append(
            dict(
                mM=round(10 ** (0.5 * j), 6),
                coordinate=[x, y],
                Hz=round(z, 2),
                offsetPx=round(dist, 2),
                bracket=[round(infer(j, x, y + g)[0], 2) for g in [4, -4]],
            )
        )
    # Direct horizontal scale in Fig 1D. Keep the independently sampled response.
    with Image.open(folder / "dosage.png") as im:
        line = [x for x in range(251, 721) if max(im.getpixel((x, 452))) < 170]
        # The short vertical whisker is a second, disconnected dark run.
        far = next(i for i in range(251, 721) if i not in line) - 1
        assert max(line) > far + 30
        assert 655 <= far <= 660
        bar = (far - 240) * 100 / (758 - 240)
    return dict(
        axis=pts,
        residualPx=round(float(err), 3),
        vertices=results,
        panelD=dict(dose=100, Hz=round(bar, 2), edges=[240, far, 758]),
    )


def impulse():
    # Both traces were binned per second. At 0–1 s the symbols partly overlap.
    centers = [142, 198, 254, 310, 366, 421, 477]
    low = [139, 270, 336, 390, 417, 440, 448]
    high = [130, 231, 297, 342, 378, 408, 420]
    with Image.open(folder / "first.png") as im:
        for n, ys in enumerate([low, high]):
            for i, (x, y) in enumerate(zip(centers, ys)):
                target = (
                    lambda r, g, b: r > 185
                    and b < 134
                    and (
                        (g >= 110 and r - g > 36) if n == 0 else g < 125 and r - g > 79
                    )
                )
                pixels = sum(
                    target(*im.getpixel((x + j, y + k)))
                    for j in range(-5, 6)
                    for k in range(-5, 6)
                )
                assert pixels >= 25, (n, i, pixels)
    hz = [[round((477 - y) * 100 / 435, 3) for y in row] for row in (low, high)]
    # Control line only. Estimated at four marked time points in Fig 3E/F.
    signs = [(107, 104), (160, 357), (266, 358), (372, 357)]
    with Image.open(folder / "adaptation.png") as im:
        for x, y in signs:
            assert any(
                max((p := im.getpixel((x + i, y + j)))) < 165 and max(p) - min(p) < 32
                for i in range(-3, 4)
                for j in range(-4, 5)
            )
    return dict(
        mM=[100, 500],
        centers=centers,
        y=[low, high],
        axis=[477, 42],
        rate=hz,
        long=dict(
            mM=500,
            seconds=[0, 10, 30, 50],
            coordinates=signs,
            axis=[375, 80],
            rate=[round((375 - y) * 120 / 295, 3) for x, y in signs],
        ),
    )


def main():
    load()
    d = dose()
    a = impulse()
    write(
        root / "results/unified/sap/sugar.json",
        dict(sources=sources, panels=panels, concentration=d, temporal=a),
    )
    write(
        root / "sap/rates.json",
        dict(
            mM=[r["mM"] for r in d["vertices"]],
            rate=[r["Hz"] for r in d["vertices"]],
            phasic=a["rate"],
        ),
    )
    print(
        "tick residual",
        d["residualPx"],
        "100 mM",
        d["panelD"]["Hz"],
        d["vertices"][4]["Hz"],
        a["rate"][0][0],
    )


if __name__ == "__main__":
    main()
