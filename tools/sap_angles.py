"""Read the black mean bars in the full-size intervention panels."""
from pathlib import Path
from PIL import Image
from itertools import groupby
import hashlib, sys, os, json, statistics, math
from urllib.request import urlopen

folder = Path(os.environ.get("CYBER_PROBOSCIS", "/tmp/cyber-proboscis"))
folder.mkdir(parents=True, exist_ok=True)
repo = Path(__file__).resolve().parents[1]
hashes = {
    7: "0b73a55c20e81b39d199cd5ac2419f6e254669dc7de8251f7e5f7d5399997d5e",
    8: "17975a94fd1d29794d0c9078c57d90b6130277e80d5c62493866e4d9956836ea",
    9: "4d3f59eee0fc300adbd556217f62ad9d7b04e7615820a5dbd6ed6abce3a2f3ce",
}
# Panel-scale coordinates. X windows encompass all genotypes; reference y
# values are the axis zero and a labelled tick near its upper end.
windows = {
    "7B": (180, 10, 283, 139, 127.9, 19.4, 120),
    "7C": (315, 8, 431, 145, 109.2, 13.6, 60),
    "7I": (464, 180, 613, 345, 303.9, 194.4, 120),
    "7J": (610, 183, 728, 345, 293.7, 194.4, 140),
    "8B": (174, 8, 289, 151, 106.6, 13.7, 40),
    "8C": (311, 8, 431, 149, 118.1, 14, 60),
    "8I": (451, 181, 606, 345, 335.8, 217, 120),
    "8J": (610, 183, 728, 345, 324.6, 216, 140),
}


def load(no):
    p = folder / f"big{no}.jpg"
    url = f"https://cdn.elifesciences.org/articles/54978/elife-54978-fig{no}-v2.jpg"
    if not p.exists():
        p.write_bytes(urlopen(url, timeout=65).read())
    assert hashlib.sha256(p.read_bytes()).hexdigest() == hashes[no]
    return url, p


def measure(im, box, scale):
    x, y, r, b, zero, top, tick = box
    left, right = round(x * scale), round(r * scale)
    centers = []
    for k in range(round(y * scale), round(b * scale)):
        pixels = im.crop((left, k, right, k + 1)).tobytes()
        u = left
        for dark, run in groupby(pixels, lambda v: v < 88):
            width = len(list(run))
            if dark and 38 <= width <= 77:
                cx = (u + width / 2) / scale
                match = next(
                    (q for q in centers if abs(q[0] - cx) < 2 and k - q[-1] < 4), None
                )
                if match is None:
                    centers.append([cx, k])
                else:
                    match.append(k)
            u += width
    bars = []
    for t in sorted(centers):
        if len(t) < 6:
            continue
        yy = statistics.mean(t[1:]) / scale
        bars.append(
            [round(t[0], 2), round(yy, 3), round(tick * (zero - yy) / (zero - top), 3)]
        )
    # First two control lines and last experimental line, irrespective of
    # whether another genotype's mean is occluded by its data symbols.
    assert len(bars) >= 5 and len(bars) <= 6
    assert bars[1][0] - bars[0][0] < 20 and bars[-1][0] - bars[0][0] > 62
    return dict(
        box=box,
        dots=bars,
        reference=round(statistics.mean(q[2] for q in bars[:2]), 4),
        experimental=bars[-1][2],
    )


def save(p, q):
    t = json.dumps(q, indent=2, allow_nan=False) + "\n"
    if "--check" in sys.argv:
        assert t == p.read_text(), p
    else:
        p.write_text(t)


def main():
    body = {}
    sources = {}
    for no in (7, 8, 9):
        url, path = load(no)
        sources[str(no)] = dict(url=url, sha=hashes[no])
        if no == 9:
            continue
        with Image.open(path) as im:
            im.draft("L", im.size)
            im.load()
            s = im.width / (728 if no == 7 else 731)
            for key, box in windows.items():
                if not key.startswith(str(no)):
                    continue
                body[key] = measure(im, box, s)
    normal = [
        round(statistics.mean(body[str(n) + panel]["reference"] for n in [7, 8]), 5)
        for panel in "IJ"
    ]
    assert 60 < normal[0] < 95 and 75 < normal[1] < 110
    act = [body[k]["experimental"] for k in ("7C", "8C")]
    prop = [round(y / normal[1], 7) for y in act]
    silent = [body[k]["experimental"] for k in ("8J", "7J")]
    assert 0 < sum(prop) < 1
    check = [
        dict(
            motor=k,
            measured=hold,
            uncoupled=abs(hold),
            combination=round(abs(d - hold), 6),
        )
        for k, hold, d in zip(["9", "4"], silent, act)
    ]
    save(
        repo / "results/unified/sap/joints.json",
        dict(sources=sources, angles=body, controls=normal, untrained=check),
    )
    save(repo / "sap/amplitude.json", dict(mn9=prop[0], mn4=prop[1]))
    print(normal, prop, check)


if __name__ == "__main__":
    main()
