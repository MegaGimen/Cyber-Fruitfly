"""Read measured water responses and keep all behavior out of the transducer."""
from pathlib import Path
import sys, os, hashlib, re, json
from urllib.request import urlopen
from PIL import Image

base = Path(__file__).resolve().parents[1]
out = base / "results/unified/dew"
source = Path(os.environ.get("CYBER_DEW", "/tmp/cyber-dew"))


def fetched(local, url, sha):
    source.mkdir(parents=True, exist_ok=True)
    p = source / local
    if not p.exists():
        p.write_bytes(urlopen(url, timeout=35).read())
    buf = p.read_bytes()
    assert hashlib.sha256(buf).hexdigest() == sha
    return buf


def write(p, x):
    t = json.dumps(x, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
    if "--check" in sys.argv:
        assert p.read_text() == t
    else:
        p.write_text(t)


def main():
    txt = fetched(
        "cameron.txt",
        "https://pmc-oa-opendata.s3.amazonaws.com/PMC2865571.1/PMC2865571.1.txt",
        "5015211149eb0b6161347560961074d1b124dbb3706e223aae7d36e64ff20d17",
    ).decode()
    image = "zns9991081510003.jpg"
    fetched(
        image,
        "https://cdn.ncbi.nlm.nih.gov/pmc/blobs/fad9/6632709/0ef24f8cff3e/" + image,
        "7ce3f4980e5a9780158393917ca2b4f64812fdb010df399240ffee27ec6056a3",
    )

    def pairs(block):
        return [
            [float(a), float(b)] for a, b in re.findall(r"(\d+\.\d+)±(\d+\.\d+)", block)
        ]

    assert "counted for the first 1 second" in txt and "1 mM KCl" in txt
    lines = txt.splitlines()
    paragraph = lambda a: next(s for s in lines if a in s)
    resp = pairs(paragraph("Control flies showed 12"))
    time = pairs(paragraph("control flies drank on average"))
    assert len(resp) >= 6 and len(time) >= 3
    m = Image.open(source / image).convert("L")
    assert m.size == (720, 651)

    def panel(bottom, top, scale, bars):
        out = []
        for x, y, e in bars:
            assert (
                min(
                    m.getpixel((x + i, y + j))
                    for i in range(-2, 3)
                    for j in range(-2, 3)
                )
                < 155
            )
            assert (
                min(
                    m.getpixel((x + i, e + j))
                    for i in range(-3, 4)
                    for j in range(-1, 2)
                )
                < 160
            )
            k = scale / (bottom - top)
            out.append([round((bottom - y) * k, 4), round((y - e) * k, 4)])
        return {
            "axis": [bottom, top, scale],
            "tops": bars,
            "meanSem": out,
            "twoPixels": round(2 * scale / (bottom - top), 4),
        }

    spikes = panel(607, 404, 30, [[482, 431, 422], [497, 599, 596], [512, 465, 448]])
    per = panel(236, 33, 100, [[107, 108, 101], [141, 181, 173]])
    water = resp[:3]
    assert water == [[12, 0.9], [0.8, 0.1], [6.4, 1]]
    assert time[:3] == [[10.3, 1.1], [3.0, 0.3], [11.5, 1.5]]
    data = {
        "order": ["control", "deletion", "rescue"],
        "cameron": {
            "doi": "10.1038/nature09011",
            "windowMs": [0, 1000],
            "spikesHz": water,
            "sucrose100mM": resp[3:6],
            "timeSeconds": time[:3],
        },
        "chen": {
            "doi": "10.1523/JNEUROSCI.0627-10.2010",
            "windowMs": [500, 2000],
            "spikesHz": spikes,
            "perWeightedPercent_control_deletion": per,
        },
    }
    site = json.loads((base / "sap/slice.json").read_text())
    known = json.loads((base / "motor/water.json").read_text())
    n = []
    for i, c in enumerate(site["cells"]):
        if c[2] != "LB3a":
            continue
        t = known["cells"][str(c[0])]
        assert t[0] == c[1] and t[1] == c[2] and t[3] == c[3] and c[5] == "cb_sensory"
        s = site["sides"][str(i)]
        assert s == "LR"[t[2] - 1]
        n.append([i, c[0], c[1], s])
    assert [q[1] for q in n] == known["groups"]["water"] and len(n) == 17
    data["units"] = n
    out.mkdir(exist_ok=True, parents=True)
    write(out / "reference.json", data)
    model = {}
    for name, q in [("Cameron", water), ("Chen", spikes["meanSem"])]:
        neg = q[1][0]
        model[name] = {
            "wild": round(q[0][0] - neg, 4),
            "rescue": round(q[2][0] - neg, 4),
            "null": 0,
            "raw": q[0][0],
        }
    write(base / "dew/hz.json", model)
    print(model, len(n))


if __name__ == "__main__":
    main()
