"""Compare, don't import, a published synapse matrix and v1.0 counts."""
from pathlib import Path
from collections import Counter, defaultdict
import csv, os, sys, json, tempfile, subprocess, urllib.request, hashlib
import cv2, numpy as np
from scipy.optimize import linear_sum_assignment

repo = Path(__file__).resolve().parents[1]
out = repo / "results/unified/contact"
cache = Path(os.getenv("CYBER_CONTACT", "/tmp/agg/ppn"))
cache.mkdir(parents=True, exist_ok=True)


def obtain(file, url, digest):
    p = cache / file
    if not p.exists():
        p.write_bytes(urllib.request.urlopen(url, timeout=60).read())
    assert hashlib.sha256(p.read_bytes()).hexdigest() == digest
    return p


def save(p, data):
    if "--check" in sys.argv:
        assert json.loads(p.read_text()) == data, p
    else:
        p.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")


meta = "https://ars.els-cdn.com/content/image/1-s2.0-S0960982226001430-mmc"


def main():
    pdf = obtain(
        "extra1.pdf",
        meta + "1.pdf",
        "47a73a8a78503fdb0adfc448ecdc9ffc74deeec71439829f55d478c2050c1b25",
    )
    ink = {}
    for text in (repo / "tools/ryba_s3.txt").read_text().splitlines():
        if text.startswith("#") or not text:
            continue
        if text[0].isalpha():
            key = text
            ink[key] = []
            continue
        ink[key].append([] if text == "-" else list(map(int, text.split())))
    with tempfile.TemporaryDirectory() as tmp:
        prefix = tmp + "/S3"
        subprocess.run(
            ["pdfimages", "-f", "6", "-l", "6", "-png", str(pdf), prefix], check=True
        )
        c = cv2.imread(prefix + "-000.png", 0).astype(float)
        alpha = cv2.imread(prefix + "-001.png", 0) / 255.0
        panel = c * alpha + 255 * (1 - alpha)
    assert panel.shape == (1852, 1431)
    for key, x0, y0, x1, y1, n, m in [
        ("F_m", 156, 824, 1259, 1216, 16, 45),
        ("F_v", 164, 1340, 1262, 1510, 7, 45),
    ]:
        for i, vals in enumerate(ink[key]):
            positions = []
            for j in range(m):
                x = round(x0 + (x1 - x0) / m * (j + 0.5))
                y = round(y0 + (y1 - y0) / n * (i + 0.5))
                if (panel[y - 6 : y + 6, x - 8 : x + 8] < 116).any():
                    positions.append(j)
            assert len(vals) == len(positions), (key, i, len(vals), len(positions))
            r = [0] * m
            for j, v in zip(positions, vals):
                r[j] = v
            ink[key][i] = r
    gr = ["LgLG" + x for x in "6758"]
    v = ["AN09B017" + x for x in "abcdefg"]
    mal = ["mAL_m" + q for q in "1 2a 2b 3a 3b 3c 4 5a 5b 5c 6 7 8 9 10 11".split()]
    pn = [
        "pC1_" + q
        for q in "1a 1b 2a 2b 2a/2b 2c 3a 3b 3c 4a 4b 5a 5b 6a 6b 7a 7b 8a 8b 8c 9a 9b 10a 10b 10c 10d 11a 11b 12a 12b 13a 13b 13c 14a 14b 15a 15b 15c 16a 16b 17a 17b 18a 18b 19".split()
    ]
    types = [
        row["type"]
        for row in csv.DictReader((repo / "native_fly/graph/nodes.csv").open())
    ]
    assert set(mal) == set(q for q in types if q.startswith("mAL_m"))
    assert set(pn) == set(q for q in types if q.startswith("pC1_"))
    graph = repo / "native_fly/graph"
    ptr, post, w = [
        np.load(graph / (k + ".npy"), mmap_mode="r") for k in ["ptr", "post", "counts"]
    ]
    count = defaultdict(Counter)
    for a, name in enumerate(types):
        if name in gr + v + mal:
            for i in range(ptr[a], ptr[a + 1]):
                count[name][types[post[i]]] += int(w[i])
    output = {}
    for key, src, dest in [
        ("D", gr, v),
        ("E", v, mal),
        ("F_m", sorted(mal), pn),
        ("F_v", v, pn),
    ]:
        predicted = np.array([[count[a][b] for b in dest] for a in src])
        previous = np.array(ink[key])
        assert predicted.shape == previous.shape
        delta = [
            [src[i], dest[j], int(previous[i, j]), int(predicted[i, j])]
            for i, j in zip(*np.where(predicted != previous))
        ]
        output[key] = dict(
            rows=src,
            columns=dest,
            entries=predicted.size,
            priorTotal=int(previous.sum()),
            observedTotal=int(predicted.sum()),
            mismatches=delta,
            observed=predicted.tolist(),
        )
        print(key, len(delta), "of", predicted.size, delta[:8])

    # Test whether permuting labels could fit the measured P1 outputs better.
    def join(k):
        return np.vstack(
            [np.array(output[x]["observed"] if k else ink[x]) for x in ["F_m", "F_v"]]
        ).T

    a, b = join(0), join(1)
    cost = np.abs(a[:, None, :] - b[None, :, :]).sum(axis=2)
    ia, ib = linear_sum_assignment(cost)
    output["identity"] = dict(
        best=[pn[j] for j in ib],
        labelCost=int(np.trace(cost)),
        bestCost=int(cost[ia, ib].sum()),
        strictBest=[pn[i] for i, r in enumerate(cost) if r[i] < np.delete(r, i).min()],
    )
    # In S3A the two GRN symbols are each labelled as a pair. Preserve
    # that grouping even where a number equals a single type in v1.0.
    output["A"] = []
    for sources, dest, shown in [
        (["LgLG5", "LgLG8"], "AN09B017f", 701),
        (["LgLG5", "LgLG8"], "AN09B017e", 274),
        (["LgLG6", "LgLG7"], "AN09B017f", 539),
        (["LgLG6", "LgLG7"], "AN09B017e", 550),
        (["AN09B017e"], "mAL_m1", 1183),
        (["AN09B017e"], "mAL_m8", 1589),
        (["AN09B017f"], "pC1_3c", 349),
        (["mAL_m1"], "pC1_3c", 739),
        (["mAL_m8"], "pC1_3c", 182),
    ]:
        current = sum(count[t][dest] for t in sources)
        prior = (
            sum(ink["D"][gr.index(t)][v.index(dest)] for t in sources)
            if sources[0] in gr
            else current
        )
        output["A"].append([sources, dest, shown, prior, current])
    print(
        "assignment",
        len(output["identity"]["strictBest"]),
        cost[ia, ib].sum(),
        np.trace(cost),
    )
    save(out / "matrix.json", output)


if __name__ == "__main__":
    main()
