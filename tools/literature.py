"""Recompute small reference summaries from the original OA supplements.

Requires numpy and openpyxl. Cache raw ZIP files outside the repository.
No individual records or response trajectories enter the controller.
"""

import argparse
import csv
import hashlib
import io
import json
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

import numpy as np
import openpyxl

ROOT = Path(__file__).resolve().parents[1]
S3 = "https://pmc-oa-opendata.s3.amazonaws.com/"
ARCHIVES = {
    "wbf": (
        "PMC8464818.1/biology-10-00861-s001.zip",
        "b04765825a5e8dc8fe089ebcb81da43d51b7907db0098e2fe9ba131c77834af5",
    ),
    "odor": (
        "PMC13518903.1/41467_2026_75945_MOESM4_ESM.zip",
        "340da3724f1f535a88b30db068314b995b1ab157a44ed01620702d25952711bd",
    ),
    "rates": (
        "PMC10624821.1/41467_2023_42864_MOESM6_ESM.xlsx",
        "4b3a86b7164678859f87aa3a3b276dbbd821766ee8c6cf5ab2b4871fe642d69b",
    ),
}


def read_source(cache, name):
    filename, sha = ARCHIVES[name]
    path = cache / (name + ".zip" if filename.endswith(".zip") else Path(filename).name)
    if path.exists():
        raw = path.read_bytes()
    else:
        with urlopen(S3 + filename, timeout=120) as response:
            raw = response.read()
    if hashlib.sha256(raw).hexdigest() != sha:
        raise ValueError(f"Unexpected supplement {filename}")
    if not path.exists():
        path.write_bytes(raw)
    return io.BytesIO(raw)


def archive(cache, name):
    return ZipFile(read_source(cache, name))


def thermosensory(cache):
    book = openpyxl.load_workbook(read_source(cache, "rates"), read_only=True, data_only=True)
    values = list(book["Figure4g,h"].values)[3:]
    groups = {}
    for index, name, expected in [
        (1, "TLHON_cool", 86),
        (4, "TLHON_warm", 81),
        (8, "TPNIII_cool", 67),
        (11, "TPNIII_warm", 44),
    ]:
        pairs = [
            (abs(row[index]), row[index + 1])
            for row in values
            if all(isinstance(v, (int, float)) for v in row[index : index + 2])
        ]
        assert len(pairs) == expected
        bins = []
        for lo, hi in [(0, 0.2), (0.2, 0.5), (0.5, np.inf)]:
            selected = [(rate, hz) for rate, hz in pairs if lo <= rate < hi]
            bins.append(
                {
                    "minimum": lo,
                    "absoluteRate": summary([x for x, _ in selected]),
                    "hz": summary([y for _, y in selected]),
                }
            )
        groups[name] = bins
    return {"doi": "10.1038/s41467-023-42864-5", "sheet": "Figure4g,h", "groups": groups}


def summary(values):
    x = np.array(values, dtype=np.float64)
    assert np.isfinite(x).all()
    q25, med, q75 = np.quantile(x, [0.25, 0.5, 0.75])
    return {
        "n": x.size,
        "mean": round(float(x.mean()), 6),
        "median": round(float(med), 6),
        "iqr": [round(float(q25), 6), round(float(q75), 6)],
    }


def flight(z):
    data = z.read("biology-1341659-supplementary.xlsx")
    book = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    rows = list(book["WBF_Thorax_Cell_Wing load"].values)[1:]
    assert len(rows) == 480
    result = []
    for phenotype in ("Control", "Rapamycin"):
        for oxygen in ("normoxia", "hypoxia"):
            for nominal, measured in [(24, 23.8), (29, 29.1)]:
                vals = [r[7] for r in rows if (r[3], r[2], r[1]) == (phenotype, oxygen, nominal)]
                assert len(vals) == 60
                result.append(
                    {
                        "group": phenotype,
                        "oxygen": oxygen,
                        "nominalC": nominal,
                        "meanAmbientC": measured,
                        "hz": summary(vals),
                    }
                )
    q = (result[1]["hz"]["median"] / result[0]["hz"]["median"]) ** (10 / (29.1 - 23.8))
    return {
        "doi": "10.3390/biology10090861",
        "rows": len(rows),
        "groups": result,
        "controlNormoxiaQ10": round(q, 7),
    }


def odor(z):
    out = {}
    for key in ["forward_velocity", "upwind_velocity", "straightness"]:
        filename = f"NatComm Source Data/SuppFig1a_VT062617_{key}_baseline_vs_odor.csv"
        rows = list(csv.DictReader(io.StringIO(z.read(filename).decode())))
        assert len(rows) == len({row["fly_id"] for row in rows}) == 15
        x = np.array([r["baseline_" + key] for r in rows], float)
        y = np.array([r["odor_" + key] for r in rows], float)
        out[key] = {"baseline": summary(x), "odor": summary(y), "change": summary(y - x)}
    # Fig S1b vectors encode durations, NOT forward speeds.
    for name in ["baseline", "odor"]:
        path = f"NatComm Source Data/SuppFig1b_{name}_behavior_vectors.csv"
        rows = np.loadtxt(io.BytesIO(z.read(path)), delimiter=",")
        assert rows.shape == (134, 4)
        out[name + "_persistent_walk_seconds"] = summary(rows[:, 1])
    return {"doi": "10.1038/s41467-026-75945-2", "supplement": out}


MEANDER_FILES = {
    "DopaMeander_connectivity.R": "bb45f02231843fece7ef1248fc637d5d2f97917dd9edb3ea5120d6d098bcf6af",
    "DopaMeander_Inputs.csv": "12ff25f0efa3145aadb3fe9075df04c4ddf1edafbd133c98c7a07b839df87a2a",
    "DopaMeander_Outputs.csv": "ddff390997e96b84b29ab68e7412516a1b33d2c843fffa4f9a467c67320284a1",
    "Figure4D_Adjacency_Matrix.csv": "7dd5200b88249e1eb62a18554dcc9e9b2ab8ed28e085f246f7a76f1f14c1d56a",
}


def meander(cache):
    base = "https://raw.githubusercontent.com/MertErginkaya/DopaMeander/28580fade2d226fbfa85d7244240305bd0c462e6/"
    files = {}
    for name, sha in MEANDER_FILES.items():
        p = cache / name
        if p.exists():
            binary = p.read_bytes()
        else:
            with urlopen(base + name, timeout=60) as f:
                binary = f.read()
        if hashlib.sha256(binary).hexdigest() != sha:
            raise ValueError(f"Unexpected source {name}")
        if not p.exists():
            p.write_bytes(binary)
        files[name] = binary.decode("utf-8-sig")
    method = files["DopaMeander_connectivity.R"]
    assert "DopaMeander.ID.R" in method and "AVLP476" in method
    result = {"base": base, "hashes": MEANDER_FILES, "type": "AVLP476", "right": "720575940622309726"}
    for axis, where in [("Inputs", "post_root_id"), ("Outputs", "pre_root_id")]:
        rows = list(csv.DictReader(io.StringIO(files["DopaMeander_" + axis + ".csv"])))
        assert {r[where] for r in rows} == {result["right"]}
        counts = [int(r["syn_count"]) for r in rows]
        result[axis] = {
            "rows": len(rows),
            "contacts": sum(counts),
            "minimum": min(counts),
            "DNg100": sum(int(x["syn_count"]) for x in rows if x["cell_type"] == "DNg100"),
        }
    check = list(csv.DictReader(io.StringIO(files["Figure4D_Adjacency_Matrix.csv"])))
    assert result["Inputs"]["DNg100"] == int(next(x for x in check if x[""] == "DNg100")["AVLP476"])
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache", type=Path, default=Path.home() / ".cache/cyber-fruitfly")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    args.cache.mkdir(exist_ok=True, parents=True)
    result = {"archives": {k: {"url": S3 + v[0], "sha256": v[1]} for k, v in ARCHIVES.items()}}
    with archive(args.cache, "wbf") as wbf, archive(args.cache, "odor") as smell:
        result["flight"] = flight(wbf)
        result["odor"] = odor(smell)
    result["thermal"] = thermosensory(args.cache)
    result["meander"] = meander(args.cache)
    target = ROOT / "results/world/literature.json"
    if args.check:
        assert json.loads(target.read_text()) == result
    else:
        target.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n")
    print(result["flight"]["controlNormoxiaQ10"])
    for k, v in result["odor"]["supplement"].items():
        print(k, v.get("change", v))


if __name__ == "__main__":
    main()
