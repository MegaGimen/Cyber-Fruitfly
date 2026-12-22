"""Digitize published group means from registered panels. No trajectories or target cells."""
import hashlib, json, os, sys, tempfile, urllib.request, subprocess
from pathlib import Path
import cv2
import numpy as np
from scipy.optimize import curve_fit
from openpyxl import load_workbook

root = Path(__file__).resolve().parents[1]
cache = Path(os.getenv("CYBER_ANTENNA", "/tmp/agg/cva"))
cache.mkdir(parents=True, exist_ok=True)
out = root / "results/unified/antenna"


def save(p, data):
    if "--check" in sys.argv:
        assert json.loads(p.read_text()) == data, p
    else:
        p.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")


def read(file, url):
    path = cache / file
    if not path.is_file():
        path.write_bytes(urllib.request.urlopen(url, timeout=60).read())
    hashes[file] = hashlib.sha256(path.read_bytes()).hexdigest()
    return path


hashes = {}
cv2.setNumThreads(1)
source = read(
    "t1.pdf",
    "https://www.gist.ac.kr/kr/html/sub07/070102.html?file_id=42209&mode=D&no=176733",
)
assert (
    hashes["t1.pdf"]
    == "1be321a2e6b02825d4bc69398e92fadc478f247a88de137e0e1e4ab71cc864a0"
)
with tempfile.TemporaryDirectory() as folder:
    prefix = folder + "/crop"
    subprocess.run(
        [
            "pdftoppm",
            "-f",
            "3",
            "-l",
            "3",
            "-singlefile",
            "-r",
            "600",
            "-x",
            "840",
            "-y",
            "2650",
            "-W",
            "1000",
            "-H",
            "940",
            "-png",
            str(source),
            prefix,
        ],
        check=True,
    )
    panel = cv2.imread(prefix + ".png", 0)
# White squares with a black perimeter on the log distance axis. The last
# two overlap the circles of the control. Use the square's outer top edge.
points = [
    (0.1, 206, 109),
    (0.3, 350, 188),
    (0.7, 459, 283),
    (1, 505, 482),
    (3, 650, 615),
    (5, 715, 664),
    (10, 803, 695),
    (20, 894, 711),
]
ticks = np.where((panel[:, 155:171] < 120).sum(axis=1) > 7)[0].tolist()
assert ticks == [111, 728]
rows = []
for d, x, y in points:
    assert abs(10 ** ((x - 505) / 298.5) - d) < 0.03 * d
    w = (panel[y - 25 : y + 26, x - 25 : x + 25] < 105).sum(axis=1)
    edge = np.where(w > 33)[0] + y - 25
    top = int(edge[0])
    assert abs(top + 21 - y) <= 4
    mid = top + 21 if d >= 5 else (top + int(edge[-1])) / 2
    value = round((ticks[1] - mid) * 50 / (ticks[1] - ticks[0]), 2)
    rows.append([d, x, mid, value])
print("SSR", rows)
# Use the recorded square centres, clamping only tiny digitization overshoot above 50.
main = [[r[0], min(50, r[3])] for r in rows]
save(root / "unified/antenna_response.json", main)
x, y = np.array(main).T
f = lambda d, k, p: 50 / (1 + (d / k) ** p)


def fit(x, y):
    return curve_fit(f, x, y, p0=(1.0, 1.5), bounds=(0, 10))[0]


hill = fit(x, y)
dropped = []
for i in range(1, len(y) - 1):
    tx = np.delete(x, i)
    ty = np.delete(y, i)
    dropped.append(
        [
            float(x[i]),
            float(y[i]),
            round(float(np.interp(np.log(x[i]), np.log(tx), ty)), 4),
            round(float(f(x[i], *fit(tx, ty))), 4),
        ]
    )
# Taisz 2023 Figure 2D-F from PMC. Reconstruct the coloured disks inside
# the x window and the y window, ignoring pale error bars and grey fit.
img = read("gr2.jpg", "https://pmc-oa-opendata.s3.amazonaws.com/PMC10403364.1/gr2.jpg")
assert (
    hashes["gr2.jpg"]
    == "6eaa3aac20f30d87a31a73ce83cfb961856aa5d9fd6495f356f22617f0ea1f91"
)
pic = cv2.imread(str(img))
dists = [5, 3.5, 3, 2.5, 2, 1.5, 1, 0.75, 0.5, 0.25]
calcium = {}
for key, end, hints in [
    ("ORN", 225, [465, 446, 435, 419, 401, 384, 360, 345, 335, 318]),
    ("lPN", 467, [474, 464, 448, 428, 415, 388, 375, 370, 368, 365]),
    ("lvPN", 707, [481, 468, 461, 449, 430, 414, 395, 381, 362, 344]),
]:
    coords = []
    for d, approx in zip(dists, hints):
        c = round(end - 32.25 * d)
        b, g, r = (
            pic[approx - 4 : approx + 5, c - 3 : c + 4].astype(int).transpose(2, 0, 1)
        )
        Y, X = np.where(
            (r - b > (42 if key != "lPN" else 66))
            & (g < (143 if key != "lPN" else 168))
        )
        assert len(Y) >= 6, (key, c, approx, len(Y))
        yy = round(float(approx + np.mean(Y) - 4), 2)
        coords.append(
            [d, round(float(c + np.mean(X) - 3), 2), yy, round((481 - yy) / 172, 4)]
        )
    calcium[key] = coords
    print(key, coords)
repo = "https://raw.githubusercontent.com/jefferislab/2023_cVA_Taisz_Galili/1f9e401b2f0b89bc6b3bef7f01964a19e8fcd6b5/Supplemental_Tables/Supplemental%20Table%20"


def table(i):
    return list(
        load_workbook(
            read(f"{i}.xlsx", repo + str(i) + ".xlsx"), read_only=True, data_only=True
        ).active.values
    )


idtab = {
    k[0]: [
        s.strip()
        for s in str(int(k[3]) if isinstance(k[3], float) else k[3]).split(",")
    ]
    for k in table(3)
    if len(k) > 3 and k[0] in ["DA1 lPN", "DA1 lvPN", "DA1 lvPN2", "il3LN6", "DA1_vPN"]
}
assert "757258507" in idtab["DA1 lvPN"]
ref = [
    list(r[:6])
    for r in table(4)[1:]
    if len(r) > 1
    and (str(r[0]).startswith("DA1_ORN") or r[0] == "il3LN6")
    and r[1]
    in [
        "DA1_lPN",
        "DA1_lvPN",
        "DA1 lvPN",
        "DA1 lPN",
        "lPN",
        "lvPN",
        "il3LN6",
        "DA1_vPN",
    ]
]
print("table", ref[:4])
assert len(ref) > 3
save(
    out / "source.json",
    dict(
        sha256=hashes,
        spikes=rows,
        axis=ticks,
        hill=hill.round(6).tolist(),
        leaveOneOut=dropped,
        calcium=calcium,
        hemibrain=idtab,
        table4=ref,
    ),
)
