"""Extract LC10a tuning independently of the model. Fig. 3a mean traces
and Extended Data Fig. 2d contour colours in Schretter et al. Nature (2025).
"""
import hashlib
import numpy as np
from optic_source import write, cache
from malecns_sites import fetch
from fitz import open as open_document, Pixmap
import openpyxl

PDF = "https://pmc-oa-opendata.s3.amazonaws.com/PMC11735400.1/PMC11735400.1.pdf"
SHEET = "https://static-content.springer.com/esm/art%3A10.1038%2Fs41586-024-08255-6/MediaObjects/41586_2024_8255_MOESM4_ESM.xlsx"
PAPER = "7f3f484c72a5eb020e4ab53db4f65173e5498bf65974c31f31b051308e74927f"
TABLE = "52a1153cd2cad6c950fcf91b77577d587c313b88fa9aa4cbda31689758dfafd4"


def amplitudes(fig):
    # Scan the LC10a panel, excluding the spatially distinct LC9 panel.
    # The PDF groups polylines of the same colour into compound paths.
    traces = {}
    for d in fig.get_drawings():
        box = d["rect"]
        if not (190 < box.x0 < box.x1 < 243 and 115 < box.y0 < box.y1 < 167):
            continue
        if d["type"] != "s" or len(d["items"]) < 160:
            continue
        assert len(d["items"]) % 160 == 0
        for j in range(0, len(d["items"]), 160):
            lines = d["items"][j : j + 160]
            assert all(q[0] == "l" for q in lines)
            xy = np.asarray([list(q[1]) for q in lines] + [list(lines[-1][2])])
            assert np.all(np.diff(xy[:, 0]) > 0) and 4.5 < np.ptp(xy[:, 0]) < 4.8
            u = round(float((xy[0, 0] - 193.93) / 6.83))
            v = round(float((163.0 - np.median(xy[:, 1])) / 6.9))
            assert 0 <= u < 7 and 0 <= v < 7 and (v, u) not in traces
            traces[v, u] = -xy[:, 1]
    assert len(traces) == 49
    z = np.stack([traces[v, u] for v in range(7) for u in range(7)]).reshape(7, 7, -1)

    def peak(n):
        delta = z.max(2) - z[:, :, :n].mean(2)
        return (delta / delta.max()).round(5).tolist()

    return dict(
        samples=z.shape[-1], n=len(traces), normalized=peak(24), baseline48=peak(48)
    )


def slow(doc):
    # Only the rasterized contour plot survives in this supplement. Convert
    # RGB to the nearest value on the printed colour scale. Use ranks, not
    # precise calcium amplitudes, and keep a second sampling radius.
    img = doc[13].get_images()
    assert len(img) == 1
    px = Pixmap(doc, img[0][0])
    assert (px.height, px.width, px.n) == (2566, 4044, 3)
    a = np.frombuffer(px.samples_mv, np.uint8).reshape(px.height, px.width, 3)
    ramp = np.median(a[370:612, 3861:3886], axis=1)[::-1]

    def values(r):
        val = []
        for y in np.linspace(615, 201, 5).round().astype(int):
            row = []
            for x in np.linspace(3377, 3813, 5).round().astype(int):
                rgb = np.median(a[y - r : y + r + 1, x - r : x + r + 1], axis=(0, 1))
                k = np.argmin(np.linalg.norm(ramp - rgb, axis=1))
                row.append(k / (len(ramp) - 1))
            val.append(row)
        raw = np.array(val)
        return (raw / raw.max()).round(2).tolist()

    return dict(n=25, normalized=values(3), radius6=values(6))


def build():
    base = cache / "zoom"
    base.mkdir(exist_ok=True)
    raw = fetch(base / "zoom.pdf", PDF)
    assert hashlib.sha256(raw).hexdigest() == PAPER
    sheet = fetch(base / "tuning.xlsx", SHEET)
    assert hashlib.sha256(sheet).hexdigest() == TABLE
    with open_document(base / "zoom.pdf") as doc:
        fast = amplitudes(doc[2])
        low = slow(doc)
    table = openpyxl.load_workbook(base / "tuning.xlsx", read_only=True, data_only=True)
    layers = [
        dict(name=k, female=round(f, 10), male=round(m, 10))
        for k, f, m in list(table["Fig3b"].values)[1:]
        if k
    ]
    table.close()
    assert len(layers) == 10
    sizes = [2, 4.5, 9, 15, 30, 45, 90]
    out = dict(
        article="10.1038/s41586-024-08255-6",
        sources=[dict(url=PDF, sha256=PAPER), dict(url=SHEET, sha256=TABLE)],
        neurons=7,
        flies=5,
        side="R",
        sex="male",
        heightRows=True,
        fast=dict(degrees=sizes, speed=100, **fast),
        slow=dict(degrees=sizes[:5], speed=50, **low),
        dendrites=layers,
    )
    write("tuning.json", out)
    print(fast["normalized"][2], low["normalized"])


if __name__ == "__main__":
    build()
