"""Read Supplementary Fig. 3 as vector curves. No time bins from another study are spliced in."""
from dew_data import base, fetched, out, source, write
import re, json, subprocess
from xml.etree import ElementTree as ET
from statistics import mean


def translated(p):
    style = p.get("style", "")
    rgb = re.search(r"stroke:rgb\(([^)]+)", style)
    if not rgb or "fill:none" not in style:
        return None
    a, b, c, d, e, f = map(float, p.get("transform")[7:-1].split(","))
    assert not b and not c
    vals = [float(x) for x in re.findall(r"-?[\d.]+(?:e[-\d]+)?", p.get("d"))]
    points = [
        (a * x + e, d * y + f) for x, y in zip(vals[::2], vals[1::2], strict=True)
    ]
    return rgb[1], points


# Identify the two similarly colored pairs by their symbol. Triangle pointing
# up = dumb2. Triangle down = elav-Gal4/+;;dumb2/dumb2. The two rescues are a
# diamond (pan-neuronal) and an outlined circular symbol (MB247).
roles = ["ppk28", "MB247", "elav", "driver", "dumb2", "control"]


def main():
    url = "https://pmc-oa-opendata.s3.amazonaws.com/PMC5711950.1/41598_2017_16849_MOESM1_ESM.pdf"
    digest = "3176ac30f6f4178b1ab0bc73ca133b604a0668a3a2a5ae87f4f839ecacd086d0"
    fetched("nw.pdf", url, digest)
    subprocess.run(
        [
            "pdftocairo",
            "-f",
            "6",
            "-l",
            "6",
            "-svg",
            source / "nw.pdf",
            source / "binned.svg",
        ],
        check=True,
    )
    paths = ET.parse(source / "binned.svg").findall(".//{*}path")
    axes = []
    curves = []
    for p in paths:
        if p.get("d", "").count("L") not in (1, 9):
            continue
        raw = translated(p)
        if raw is None:
            continue
        rgb, q = raw
        if (
            len(q) == 2
            and abs(q[1][1] - q[0][1]) > 90
            and abs(q[0][0] - q[1][0]) < 0.01
        ):
            axes.append(q)
        if len(q) == 10 and all(22 < q[k + 1][0] - q[k][0] < 24 for k in range(9)):
            curves.append(raw)
    assert len(axes) == 2 and len(curves) == 12
    response = {
        "url": url,
        "sha256": digest,
        "msec": 200,
        "animals": [9, 17],
        "bristles": [3, 5],
        "panels": {},
    }
    for j, (label, scale) in enumerate([("water", 15), ("sugar40", 25)]):
        (x, low), (_, high) = axes[j]
        item = response["panels"][label] = {
            "axis": [round(x, 2), round(low, 2), round(high, 2), scale],
            "series": {},
        }
        for k, (color, points) in enumerate(curves[j * 6 : (j + 1) * 6]):
            r = roles[k]
            red, green, blue = [float(y[:-1]) for y in color.split(",")]
            assert [
                red > 98,
                blue > 50 and red < 40,
                blue > 50 and red < 40,
                green > 96,
                green > 96,
                blue > 99,
            ][k]
            assert 6 < points[0][0] - x < 17 and max(y for _, y in points) < low
            hz = [round((low - y) * scale * 5 / (low - high), 2) for _, y in points]
            item["series"][r] = hz
        print(
            label,
            [(key, z[0], round(mean(z[:5]), 2)) for key, z in item["series"].items()],
        )
    a = response["panels"]["water"]["series"]
    b = response["panels"]["sugar40"]["series"]
    raw = a["control"]
    m = {
        "binMs": 200,
        "water": raw,
        "corrected": [round(max(0, k - v), 2) for k, v in zip(raw, a["ppk28"])],
        "sugar40": b["control"],
    }
    assert 59 < raw[0] < 61 and 4 < raw[-1] < 18
    write(out / "kinetics.json", response)
    write(base / "dew/bins.json", m)


if __name__ == "__main__":
    main()
