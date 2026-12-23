"""Read a male airborne vinegar stimulus. These are increments in firing rate."""
from pathlib import Path
import csv, sys, json, hashlib, subprocess
from urllib.request import urlopen
from PIL import Image
from mb11_source import save, root, out, local

url = "https://pmc-oa-opendata.s3.amazonaws.com/PMC3574157.1/PMC3574157.1.pdf"
sha = "f3ab75010e45758cae3e2a6649759e0f6485b618b1cd347fe59e48a240f6c97d"
# axis y=394 (zero) and y=78 (150 spikes/s), read dashed male traces.
spec = [
    ["ab1A", "Or42b", "DM1", 356, 461, 303, 184],
    ["ab1B", "Or92a", "VA2", 356, 461, 360, 305],
    ["ab2A", "Or59b", "DM4", 815, 920, 341, 296],
    ["ab2B", "Or85a", "DM5", 815, 920, 387, 384],
    ["ab3A", "Or22a", "DM2", 1279, 1384, 370, 357],
    ["ab3B", "Or85b", "VM5d", 1279, 1384, 383, 388],
]


def main():
    local.mkdir(exist_ok=True, parents=True)
    path = local / "vinegar.pdf"
    if not path.is_file():
        path.write_bytes(urlopen(url, timeout=45).read())
    assert hashlib.sha256(path.read_bytes()).hexdigest() == sha
    subprocess.run(
        [
            "pdftoppm",
            "-f",
            "5",
            "-l",
            "5",
            "-r",
            "208",
            "-x",
            "156",
            "-y",
            "794",
            "-W",
            "1468",
            "-H",
            "542",
            "-png",
            "-singlefile",
            str(path),
            str(local / "flies"),
        ],
        check=True,
    )
    mb = json.loads((root / "learning/mushroom.json").read_text())
    idx = {i: None for name in ("orn", "pn", "kc") for i in mb["ids"][name]}
    with (root / "native_fly/graph/nodes.csv").open() as stream:
        reader = csv.reader(stream)
        next(reader)
        for j, r in enumerate(reader):
            body = int(r[1])
            if body in idx:
                idx[body] = [j, r[3]]
    groups = {}
    first = 0
    for label, number in zip(mb["channels"], mb["groups"]):
        ids = mb["ids"]["orn"][first : first + number]
        assert all(idx[x][1] == "ORN_" + label for x in ids)
        groups[label] = ids
        first += number
    assert first == len(mb["ids"]["orn"])
    rows = []
    with Image.open(local / "flies.png") as im:
        for name, gen, gr, x, y, a, b in spec:
            assert gen in mb["receptors"][mb["channels"].index(gr)]
            for h, k in [(x, a), (y, b)]:
                assert any(
                    max(p) - min(p) > 50
                    for i in range(h - 8, h + 8)
                    for j in range(k - 8, k + 8)
                    if (p := im.getpixel((i, j)))
                )
            hz = [round((394 - r) * 150 / 316, 4) for r in (a, b)]
            rows.append(
                dict(
                    name=name,
                    gen=gen,
                    glom=gr,
                    centres=[[x, a], [y, b]],
                    rates=hz,
                    ids=[[idx[t][0], t] for t in groups[gr]],
                )
            )
    neurons = {k: [[idx[t][0], t] for t in mb["ids"][k]] for k in ("pn", "kc")}
    save(
        out / "vinegar.json",
        dict(
            source=url,
            sha=sha,
            chart="2C",
            window=500,
            percent=[5, 50],
            readErrorHz=round(4 * 150 / 316, 6),
            rows=rows,
            groups=neurons,
        ),
    )
    print(
        sum(len(q["ids"]) for q in rows),
        len(neurons["pn"]),
        len(neurons["kc"]),
        [q["rates"] for q in rows],
    )


if __name__ == "__main__":
    main()
