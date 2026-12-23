"""Read the 5 displacement means and 8 responses per group from Zhou Fig. 1F."""
from pathlib import Path
import os, re, sys, subprocess, hashlib, json, statistics, math
from urllib.request import urlopen

base = Path(__file__).resolve().parents[1]
tmp = Path(os.environ.get("CYBER_TOUCH", "/tmp/cyber-lip"))
destination = base / "results/unified/bristle"


def save(p, v):
    s = json.dumps(v, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
    if "--check" in sys.argv:
        assert p.read_text() == s, p
    else:
        p.write_text(s)


def paper():
    tmp.mkdir(exist_ok=True, parents=True)
    file = tmp / "zhou.pdf"
    url = "https://pmc-oa-opendata.s3.amazonaws.com/PMC6531006.1/PMC6531006.1.pdf"
    digest = "a57874c6a428b223981892f211890c5f346b1b26436219c59aaf71d962d046d0"
    if not file.is_file():
        file.write_bytes(urlopen(url, timeout=60).read())
    assert hashlib.sha256(file.read_bytes()).hexdigest() == digest
    p = tmp / "page2.svg"
    subprocess.run(["pdftocairo", "-f", "2", "-l", "2", "-svg", file, p], check=True)
    dots = []
    lines = []
    for line in p.open():
        if len(line) > 2000 or "<path" not in line:
            continue
        path = re.search(' d="([^"]+)"', line)
        if not path:
            continue
        line0 = path[1]
        vals = [float(r) for r in re.findall(r"-?\d+(?:\.\d+)?", line0)]
        if len(vals) < 4:
            continue
        m = re.search('transform="matrix\\(([^)]+)\\)', line)
        a, b, c, d, e, f = map(float, m[1].split(",")) if m else (1, 0, 0, 1, 0, 0)
        xy = [
            (a * x + c * y + e, b * x + d * y + f)
            for x, y in zip(vals[::2], vals[1::2], strict=True)
        ]
        x, y = zip(*xy)
        cx, cy = (min(x) + max(x)) / 2, (min(y) + max(y)) / 2
        if (
            "fill-rule:evenodd;fill:rgb(100%,100%,100%);" in line
            and 418 < cx < 466
            and 240 < cy < 277
            and max(x) - min(x) < 4
            and max(y) - min(y) < 4
        ):
            if line0.count("L") == 2:
                cx, cy = statistics.mean(x[:3]), statistics.mean(y[:3])
            dots.append((cx, cy, line0.count("L"), line0.count("C")))
        if 416 < e < 422 and 270 < f < 279:
            lines.append((xy, line0))
    # Measure the labelled tick coordinates in the PDF rather than treating
    # the horizontal frame at -20 Hz as a zero.
    ((vx, _),) = [
        item
        for item in lines
        if len(item[0]) == 14 and abs(item[0][0][0] - 417.77) < 0.05
    ]
    ((vy, _),) = [
        item
        for item in lines
        if len(item[0]) == 12 and abs(item[0][0][0] - 417.09) < 0.05
    ]
    axis = [vx[0][0], vx[8][0], vy[0][1], vy[8][1]]
    x0, x10, y0, y200 = axis

    def rate(y):
        return 200 * (y0 - y) / (y0 - y200)

    def distance(x):
        return 10 * (x - x0) / (x10 - x0)

    assert abs(distance(vx[4][0]) - 5) < 0.02 and abs(rate(vy[4][1]) - 100) < 0.3
    assert len(dots) == 50
    # The first eight series are square, circle, triangle up, down, diamond,
    # triangle left, right, hexagon. Star and pentagon share the summary.
    assert [(q[2], q[3]) for q in dots[::5]] == [
        (3, 0),
        (0, 4),
        (2, 0),
        (2, 0),
        (3, 0),
        (2, 0),
        (2, 0),
        (5, 0),
        (9, 0),
        (4, 0),
    ]
    ((bars, _),) = [
        item for item in lines if len(item[0]) == 40 and item[1].count("M") == 20
    ]
    values = []
    for i, um in enumerate([1, 2, 4, 8, 12]):
        c = bars[8 * i : 8 * i + 8]
        assert abs(distance(c[0][0]) - um) < 0.02
        assert all(abs(distance(dots[5 * j + i][0]) - um) < 0.05 for j in range(8))
        raw = [round(rate(dots[5 * j + i][1]), 3) for j in range(8)]
        center = round(rate((c[0][1] + c[4][1]) / 2), 3)
        assert abs(statistics.mean(raw) - center) < 0.8
        assert abs(rate(dots[40 + i][1]) - center) < 1
        values.append({"um": um, "individualApprox": raw, "meanCenter": center})
    return {
        "doi": "10.1126/sciadv.aaw5141",
        "url": url,
        "sha": digest,
        "panel": "1F",
        "axes": axis,
        "points": values,
    }


def main():
    doc = paper()
    destination.mkdir(exist_ok=True, parents=True)
    save(destination / "bristles.json", doc)
    summary = [[t["um"], t["meanCenter"]] for t in doc["points"]]
    print("marked displacement / Hz", summary)
    save(base / "bristle/rates.json", summary)


if __name__ == "__main__":
    main()
