"""Extract Canton-S physical quantities. The measurement protocols are not interchangeable."""
import io, sys, json, re, subprocess, hashlib
import xml.etree.ElementTree as ET
from contact_table import repo, out, obtain, save
import cv2
import numpy as np

s3 = obtain(
    "chem.pdf",
    "https://pmc-oa-opendata.s3.amazonaws.com/PMC4976142.1/ncomms12322-s1.pdf",
    "aac01cb90683ec8e8133e255a9fa52b0b0752af8a678d35f2f0df50460aa0fb4",
)
males = obtain(
    "3157407.xml",
    "https://pmc-oa-opendata.s3.amazonaws.com/PMC3157407.1/PMC3157407.1.xml",
    "6e931e63aabe6459f4f5ec31cd84746bbb96c7a6290c74e36942febd45b56e8c",
)
d = ET.parse(males)
rows = [
    ["".join(c.itertext()) for c in q]
    for q in d.findall(".//table-wrap")[1].findall(".//tr")
]
canton = next(q for q in rows if q[0] == "Canton-S (31)")
assert canton[1] == "454±25" and canton[-1] == "90±12"
data = subprocess.check_output(["pdftotext", "-layout", str(s3), "-"]).decode()


def values(s, needle, prev=0):
    lines = s.splitlines()
    idx = next(j for j, line in enumerate(lines) if line.strip().startswith(needle))
    return [float(v) for v in re.findall(r"(\d+\.\d+)\s*±", lines[idx - prev])]


one = data[data.index("Compound") : data.index("Supplementary Table 1.")]
three = data.split("Supplementary Table 2.")[1].split("Supplementary Table 3.")[0]
profile = dict(
    cva=values(one, "cVA "),
    seven=values(one, "C23:1(7)"),
    hd=values(one, "C27:2(7.11)"),
)
body = values(three, "cVA1", 1)
organ = values(three, "cVA1")
assert profile == dict(
    cva=[0, 283.7, 464.5, 103.1],
    seven=[21.7, 142.9, 120.3, 104.7],
    hd=[384.9, 311.7, 345.5, 294.4],
)
assert body == [23.734, 51.798] and organ == [390.931, 132.139]
paper = "https://ars.els-cdn.com/content/image/1-s2.0-S0896627316301647-"
supp = obtain(
    "smolf.pdf",
    paper + "mmc1.pdf",
    "dcf4d2ee1ea827f4168c6253ce25665e6cad82aebe9d3d9939b8a2d489cb0385",
)
curve = obtain(
    "age.jpg",
    paper + "gr6.jpg",
    "d4c1b34d39cb1f162dc17faa181e8c8e31684d25cb66bb202b6e946872bdbfb7",
)
# Filled means read from Fig. S4D at x ~4 and ~11 mm. Axes 0 to 60 Hz.
img = cv2.imdecode(
    np.frombuffer(
        subprocess.check_output(
            [
                "pdftoppm",
                "-f",
                "12",
                "-l",
                "12",
                "-r",
                "250",
                "-png",
                "-singlefile",
                str(supp),
            ]
        ),
        dtype=np.uint8,
    ),
    cv2.IMREAD_COLOR,
)
assert img.shape == (2750, 2125, 3)
assert (
    img[1011, 1452].max() < 25 and img[1238, 1652, 2] > 230 and img[1238, 1652, 1] < 55
)
# Read filled symbols against y=1300 (0 Hz) and y=924 (60 Hz).
decay = [round((1300 - k) * 60 / 376, 2) for k in [1011, 1238]]
a = cv2.imread(str(curve))
assert a.shape[:2] == (673, 656)
# Fig. 6E, 4.5 ng x [1,10,100,1000,10000,100000] calibration amounts.
series = {}
for name, rows in [
    ("2d", [624, 625, 616, 600, 587, 570]),
    ("7d", [607, 606, 589, 569, 530, 517]),
]:
    series[name] = []
    for x, y in zip([45, 75, 105, 135, 165, 195], rows):
        b, g, r = a[y - 4 : y + 5, x - 4 : x + 5].astype(int).transpose(2, 0, 1)
        test = (
            ((r - b) > 85) & (g < 148)
            if name == "2d"
            else (b < 95) & (g < 95) & (r < 95)
        )
        assert test.sum() >= 8
        center = np.where(test)[0].mean() + y - 4
        series[name].append(round(float(629 - center) * 80 / 134, 2))
# Ng et al., Fig. 7C,D. Means on 2- and 7-day WT tarsal preparations.
ng = obtain(
    "ng7.jpg",
    "https://ars.els-cdn.com/content/image/1-s2.0-S0896627319307470-gr7.jpg",
    "6e8bd130d0cd239f36eaf6a93d079ae540a684d2d01b73b2328237bd861439b1",
)
pic = cv2.imread(str(ng), 0)
assert pic.shape == (273, 649)
for x in [316, 507]:
    ticks = np.where((pic[36:216, x : x + 6] < 160).sum(axis=1) >= 4)[0] + 36
    assert ticks.tolist() == [42, 84, 125, 167, 208]
tm = {}
for k, coords in [
    ("hd", [(333, 153), (350, 122)]),
    ("seven", [(524, 173), (542, 178)]),
]:
    tm[k] = []
    for x, y in coords:
        v = (
            np.where((pic[y - 3 : y + 4, x - 6 : x + 7] < 155).sum(axis=1) >= 11)[0]
            - 3
            + y
        )
        assert len(v) in [1, 2]
        tm[k].append(round(float(208 - np.mean(v)) * 80 / 166, 2))
print(series, tm)
save(
    out / "coats.json",
    dict(
        male=canton,
        female=profile,
        carcassCVA=body,
        tractCVA=organ,
        age=series,
        rangeHz=decay,
        tm4c=tm,
    ),
)
save(
    repo / "unified/chemical_profile.json",
    dict(
        sevenRef=454,
        cvaRef=90,
        female=profile,
        body=body,
        organ=organ,
        palmitoleic=series,
        rangeHz=decay,
        tm4c=tm,
    ),
)
