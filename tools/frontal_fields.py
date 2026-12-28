"""Prepare the registered retinal projection of the male frontal pathway.

The seven types follow Fig 4 of the male CNS study. LoVP18 is included
separately because of its direct aSP22 contacts. LC10a ID 21065 is a
reference for cross-checking the previously computed transfer, not an
additional simulated axon.
"""

import argparse
import array
import base64
import csv
import hashlib
import json
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as et
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
optic = root / "results/unified/optic"
names = {"LT78", "LT84", "LT86", "LC43", "LLPC4", "LoVP92", "AOTU045", "LoVP18"}
parser = argparse.ArgumentParser()
parser.add_argument("--table", type=Path, required=True)
parser.add_argument("--prepare", type=Path)
parser.add_argument("--finish", type=Path)
parser.add_argument("--check", action="store_true")
parser.add_argument("--lplc4", action="store_true", help="Use the same eye and layers for the 97 registered LPLC4 neurons")
args = parser.parse_args()
if args.lplc4:
    names = {"LPLC4"}
stem = "lplc4" if args.lplc4 else "frontal"
assert sys.byteorder == "little"
sha = hashlib.sha256(args.table.read_bytes()).hexdigest()
assert sha == "18866e63f142a780bbab7af3166cc647f660ba04b310d07662401a2becaaa875"
with zipfile.ZipFile(args.table) as book:
    page = et.fromstring(book.read("xl/worksheets/sheet1.xml"))
    layers = {}
    for r in page.findall(".//{*}row")[1:]:
        t = ["".join(v.itertext()) for v in r.findall("{*}c")]
        layers[t[0]] = float(t[4])
    assert len(layers) == 697


def prepare(folder):
    instances = (folder / "instances.txt").read_text().splitlines()
    assert len(instances) == 165122
    with (optic / "axes.csv").open() as f:
        axes = {
            (r["side"], r["hex1"], r["hex2"]): i
            for i, r in enumerate(csv.DictReader(f))
        }
    with (optic / "columns.csv").open() as f:
        cols = {
            int(r["index"]): [
                int(r["bodyId"]),
                r["instance"],
                axes.get((r["instance"][-1], r["hex1"], r["hex2"]), -1),
            ]
            for r in csv.DictReader(f)
            if r["instance"].startswith(("L1_", "L2_", "L3_"))
        }
    with (root / "native_fly/graph/nodes.csv").open() as f:
        ids = {
            i: int(r["bodyId"])
            for i, r in enumerate(csv.DictReader(f))
            if r["type"] in names or r["bodyId"] == "21065"
        }
    block = []
    with (folder / "layers.txt").open("w") as f:
        for side in ["L", "R"]:
            tag = {
                k if side == "R" else k[:-1] + ("R" if k[-1] == "L" else "L"): v
                for k, v in layers.items()
            }
            rows = []
            targets = []
            sources = []
            for i, cell in enumerate(instances):
                if cell in (f"R7p_{side}", f"R7y_{side}", f"R7_unclear_{side}"):
                    cell = "R7_" + side
                if cell in (f"R8p_{side}", f"R8y_{side}", f"R8_unclear_{side}"):
                    cell = "R8_" + side
                if cell not in tag:
                    continue
                kind = cell[:-2]
                flag = 2 if kind == "TmY21" else int(kind in ("Dm3a", "Dm3b", "Dm3c"))
                rows.append((i, tag[cell], flag))
                if i in ids:
                    assert cell.endswith("_" + side)
                    targets.append([i, ids[i], kind, side])
                if i in cols:
                    assert cell == cols[i][1] and cell.endswith("_" + side)
                    sources.append([i, cols[i][0], kind, cols[i][2]])
            assert len(rows) == (50586 if side == "L" else 51001), len(rows)
            print(len(rows), len(sources), len(targets), file=f)
            for row in rows:
                print(*row, file=f)
            for i, *_ in sources + targets:
                print(i, file=f)
            print(side, len(rows), len(sources), len(targets), flush=True)
            block.append({"sources": sources, "targets": targets})
    (folder / "groups.json").write_text(json.dumps(block))


def reduce(folder):
    with (optic / "axes.csv").open() as stream:
        angles = [
            (float(x["azimuth"]), float(x["elevation"])) for x in csv.DictReader(stream)
        ]
    meta = json.loads((folder / "groups.json").read_text())
    report = []
    eyes = []
    # Every coefficient has four disjoint components: neither, Dm3,
    # TmY21 and both. Terms recombine before rectification, so that
    # removing either class doesn't renormalise surviving transfer.
    with (folder / "paths.bin").open("rb") as f:
        for side in meta:
            sources = side["sources"]
            values = array.array("f")
            body = []
            for item in side["targets"]:
                i, bid, k, eye = item
                a = array.array("d")
                a.fromfile(f, len(sources) * 8)
                mass = [0.0] * 4
                centroid = [0.0, 0.0]
                missing = 0.0
                signed = 0.0
                scaled = 0.0
                coeff = array.array("f")
                for j, (_, _, _, index) in enumerate(sources):
                    x = a[j * 8 : j * 8 + 4]
                    w = a[j * 8 + 4 : j * 8 + 8]
                    assert all(abs(m) <= n + 1e-12 for m, n in zip(x, w, strict=True))
                    if index < 0:
                        missing += sum(w)
                        continue
                    for channel, n in enumerate(w):
                        mass[channel] += n
                    for l in [0, 1]:
                        centroid[l] += angles[index][l] * sum(w)
                    coeff.extend(x.tolist())
                    signed += sum(x)
                    scaled += abs(sum(x))
                total = sum(mass)
                assert total > 0 and scaled > 0
                if bid == 21065:
                    # Independent implementation in optic_fields.py uses a
                    # ten-step cutoff. The extra path mass is below 3e-8.
                    old = json.loads((optic / "fields.json").read_bytes())["R"]["chart"]
                    assert old["body"] == bid
                    assert abs(total - old["lamina"]["total"]) < 3e-8
                    print("Reference", bid, total + missing, total, scaled, flush=True)
                    continue
                body.append(item + [scaled])
                values.extend(coeff)
                report.append(
                    {
                        "index": i,
                        "id": bid,
                        "type": k,
                        "eye": eye,
                        "unsigned": total,
                        "signed": signed,
                        "absoluteSigned": scaled,
                        "unregistered": missing,
                        "fractionTmY21": (mass[2] + mass[3]) / total,
                        "fractionDm3": (mass[1] + mass[3]) / total,
                        "viaBoth": mass[3] / total,
                        "azimuth": centroid[0] / total,
                        "elevation": centroid[1] / total,
                    }
                )
            mapped = [[bid, t, ix] for _, bid, t, ix in sources if ix >= 0]
            assert len(values) == len(mapped) * len(body) * 4 and values.itemsize == 4
            data = values.tobytes()
            eyes.append(
                {
                    "sources": mapped,
                    "targets": body,
                    "weights": {
                        "data": base64.b64encode(data).decode(),
                        "bytes": len(data),
                    },
                }
            )
        assert not f.read(1)
    assert len({v["id"] for v in report}) == len(report)
    for k in sorted(names):
        rows = [m for m in report if m["type"] == k]
        print(
            k,
            len(rows),
            "azimuth",
            round(sum(abs(m["azimuth"]) for m in rows) / len(rows), 2),
            "TmY21",
            round(sum(m["fractionTmY21"] for m in rows) / len(rows), 4),
        )
    if args.lplc4:
        assert len(report) == 97
        assert all(m["type"] == "LPLC4" for m in report)
    for path, d in [
        (root / f"thirst_circuit/{stem}_fields.json", {"sha256": sha, "eyes": eyes}),
        (root / f"audit/{stem}_registry.json", report),
    ]:
        txt = json.dumps(d, separators=(",", ":"), allow_nan=False) + "\n"
        if args.check:
            assert txt == path.read_text(), path
        else:
            path.write_text(txt)


if args.prepare:
    prepare(args.prepare)
elif args.finish:
    reduce(args.finish)
else:
    with tempfile.TemporaryDirectory() as work:
        folder = Path(work)
        with (folder / "instances.txt").open("w") as f:
            subprocess.run(
                [sys.executable, "tools/frontal_instances.py"],
                stdout=f,
                cwd=root,
                check=True,
            )
        prepare(folder)
        subprocess.run(
            [
                "g++",
                "-O2",
                "-ffp-contract=off",
                "-std=c++17",
                "tools/frontal_transfer.cc",
                "-o",
                str(folder / "ft"),
            ],
            cwd=root,
            check=True,
        )
        subprocess.run(
            [str(folder / "ft"), str(folder / "layers.txt"), str(folder / "paths.bin")],
            cwd=root,
            check=True,
        )
        reduce(folder)
