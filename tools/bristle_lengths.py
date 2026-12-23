"""Projected reach of two example D. melanogaster taste hairs and the layout in Fig. 2B."""
from bristle_displacement import base, tmp, destination, save
from urllib.request import urlopen
import subprocess, hashlib, math
from PIL import Image


def main():
    pdf = tmp / "hairs.pdf"
    url = (
        "https://dl.ndl.go.jp/view/prepareDownload?itemId=info%3Andljp%2Fpid%2F10865041"
    )
    sha = "8dcffd60524741c3ada47ee1199f214a019544d362634868aca2c9e892c3f102"
    tmp.mkdir(parents=True, exist_ok=True)
    if not pdf.is_file():
        pdf.write_bytes(urlopen(url, timeout=60).read())
    assert hashlib.sha256(pdf.read_bytes()).hexdigest() == sha
    subprocess.run(
        [
            "pdftoppm",
            "-singlefile",
            "-f",
            "2",
            "-l",
            "2",
            "-scale-to",
            "4640",
            "-x",
            "1760",
            "-y",
            "2920",
            "-W",
            "1380",
            "-H",
            "780",
            "-gray",
            pdf,
            tmp / "lengths",
        ],
        check=True,
    )
    img = Image.open(tmp / "lengths.pgm")
    assert img.size == (1380, 780)
    markers = {
        "L": [
            (205, 656),
            (210, 601),
            (222, 510),
            (239, 416),
            (257, 332),
            (279, 249),
            (300, 179),
            (317, 125),
        ],
        "S": [(1125, 470), (1115, 387), (1103, 299), (1096, 204), (1092, 123)],
    }
    summary = {}
    for label, edge in [("L", 499), ("S", 1290)]:
        a = [i for i in range(380, 730) if img.getpixel((edge, i)) > 200]
        assert 180 <= len(a) <= 295 and max(a) - min(a) + 1 == len(a)
        v = markers[label]
        # Locate any supporting shaft edge near each manually read centre.
        for x, y in v:
            assert img.crop((x - 20, y - 12, x + 20, y + 12)).getextrema()[1] > 70
        length = 10 * sum(math.dist(x, y) for x, y in zip(v, v[1:])) / len(a)
        summary[label] = {
            "scalePixels": [edge, min(a), max(a)],
            "points": v,
            "um": round(length, 4),
            "chordUm": round(10 * math.dist(v[0], v[-1]) / len(a), 4),
            "shift10px": round(100 / len(a), 4),
        }
    subprocess.run(
        [
            "pdftoppm",
            "-singlefile",
            "-f",
            "3",
            "-l",
            "3",
            "-scale-to",
            "1218",
            "-gray",
            pdf,
            tmp / "layout",
        ],
        check=True,
    )
    layout = Image.open(tmp / "layout.pgm")
    # Numbering within a class, not cross-registered to the male EM specimen.
    positions = {
        "L": [
            (526, 673),
            (482, 724),
            (516, 732),
            (478, 757),
            (514, 785),
            (482, 818),
            (522, 844),
            (497, 886),
            (542, 915),
        ],
        "I": [
            (548, 662),
            (570, 669),
            (574, 690),
            (561, 706),
            (572, 726),
            (561, 746),
            (541, 755),
            (519, 765),
            (519, 819),
            (533, 875),
        ],
        "S": [
            (502, 684),
            (526, 706),
            (485, 703),
            (464, 733),
            (458, 767),
            (477, 788),
            (460, 804),
            (467, 835),
            (487, 847),
            (481, 866),
            (513, 903),
            (557, 930),
        ],
    }
    assert sum(map(len, positions.values())) == 31
    for group in positions.values():
        for x, y in group:
            assert layout.crop((x - 4, y - 4, x + 5, y + 5)).getextrema()[0] < 70
    result = {
        "doi": "10.2108/zsj.19.1009",
        "source": url,
        "sha256": sha,
        "figure1": summary,
        "figure2": {
            "axis": "anterior up, dorsal right",
            "points": positions,
            "view": [layout.width, layout.height],
        },
    }
    save(destination / "hairs.json", result)
    print([(k, v["um"], v["chordUm"], v["shift10px"]) for k, v in summary.items()])


if __name__ == "__main__":
    main()
