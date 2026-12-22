"""Estimate unitary response from measured PN--LHN pairs, keeping the male transfer separate."""
import io, gzip, hashlib, zipfile, subprocess, re, sys, os, time, json, urllib.request
from collections import defaultdict
from pathlib import Path
import pyarrow.feather as ft
import numpy as np
from contact_table import repo, out, save

root = Path(os.environ.get("CYBER_SURFACE", "/tmp/agg/area"))
root.mkdir(parents=True, exist_ok=True)


def resource(name, link, digest):
    p = root / name
    if not p.exists():
        buf = urllib.request.urlopen(link, timeout=90).read()
        assert hashlib.sha256(buf).hexdigest() == digest
        p.write_bytes(buf)
    assert hashlib.sha256(p.read_bytes()).hexdigest() == digest
    return p


pub = "https://ars.els-cdn.com/content/image/1-s2.0-S0960982221016420-mmc"
paper = resource(
    "1.pdf",
    pub + "1.pdf",
    "f7c693deb13c8f7522a0ee58cd39e703d40661ee3c59fd090f2cc08a85afbf28",
)
swcs = resource(
    "3.zip",
    pub + "3.zip",
    "16aaa34543d691ac364002ddbff570b450c91f1d750dbe16253b8560cc494bb7",
)


def soma(raw, unit):
    sk = np.loadtxt(io.BytesIO(raw))
    ids = np.argsort(sk[:, 0])
    assert np.diff(sk[ids, 0]).min() > 0
    i = np.where(sk[:, 6] > 0)[0]
    j = ids[np.searchsorted(sk[ids, 0], sk[i, 6])]
    assert np.array_equal(sk[j, 0], sk[i, 6])
    length = np.linalg.norm(sk[i, 2:5] - sk[j, 2:5], axis=1) * 0.008
    radius = sk[i, 5] * unit
    assert radius.min() >= 0 and length.sum() > 0
    # Use the child radius following S3, not the radius at the branch point.
    return dict(
        n=len(sk),
        components=len(sk) - len(i),
        length=round(float(length.sum()), 5),
        area=round(float(2 * np.pi * (length * radius).sum()), 6),
        sha256=hashlib.sha256(raw).hexdigest(),
    )


def base():
    text = subprocess.check_output(["pdftotext", "-layout", str(paper), "-"]).decode()
    records = []
    for line in text[text.index("mean # of") : text.index("Table S3:")].splitlines():
        a = line.split()
        if not a or not "/" in a[0]:
            continue
        assert len(a) == 5
        records.append(
            [
                a[0].strip("'"),
                float(a[1]),
                float(a[2]),
                float(a[3]),
                None if a[4] == "NaN" else float(a[4]),
            ]
        )
    names = defaultdict(dict)
    for line in text.splitlines():
        row = line.split()
        if len(row) > 3 and row[0] == "LHN" and row[2].isdigit():
            names[row[1]][int(row[2])] = row[3]
    assert len(names) == 13 and len(records) == 156
    with zipfile.ZipFile(swcs) as z:
        inventory = {
            int(m.group(1)): f
            for f in z.namelist()
            if "/corrected morphologies" in f
            and not f.startswith("__")
            and (m := re.match(r"^(\d+)", Path(f).name))
        }
        areas = {
            i: soma(z.read(inventory[i]), 0.008)
            for pairs in names.values()
            for i in pairs
        }
    assert len(areas) == 54
    reference = {}
    for name, by_id in names.items():
        recorded = {row[2] for row in records if row[0].split("/")[1] == name}
        size = sum(areas[i]["area"] for i in by_id) / len(by_id)
        assert recorded == {round(size, 1)}, (name, size, recorded)
        reference[name] = dict(
            ids={str(k): v for k, v in by_id.items()}, size=round(size, 6)
        )
    use = [r for r in records if r[-1] is not None]
    x = np.array([r[1] / r[2] for r in use])
    target = np.array([r[4] for r in use])
    assert len(use) == 135
    beta = float(x @ target / (x @ x))
    r2 = float(np.corrcoef(x, target)[0, 1] ** 2)
    assert round(r2, 2) == 0.77
    tags = [r[0].split("/")[1] for r in use]
    individual = []
    for k in reference:
        train = np.array([u != k for u in tags])
        fit = x[train] @ target[train] / (x[train] @ x[train])
        errors = target[~train] - x[~train] * fit
        individual.extend(errors.tolist())
        reference[k].update(
            held=len(errors),
            slope=round(float(fit), 6),
            mae=round(float(abs(errors).mean()), 6),
        )
    result = dict(
        beta=round(beta, 7),
        association=round(r2, 8),
        mae=round(float(np.mean(np.abs(x * beta - target))), 6),
        heldMae=round(float(np.abs(individual).mean()), 6),
        reference=reference,
        areas={str(i): q for i, q in areas.items()},
        pairs=records,
    )
    print("reference", len(records), len(areas), beta, r2, result["heldMae"])
    save(out / "calibration.json", result)
    return result


def male(x, fine):
    sub, kind = "fine" if fine else "original", "highres-" if fine else ""
    dest = root / sub / (str(x) + (".swc.gz" if fine else ".swc"))
    if not dest.exists():
        url = (
            "https://storage.googleapis.com/flyem-male-cns/v1.0/segmentation/skeletons-malecns/skeletons-"
            + kind
            + "swc/"
            + str(x)
            + ".swc"
        )
        dest.parent.mkdir(exist_ok=True)
        for j in range(4):
            try:
                buf = urllib.request.urlopen(url, timeout=45).read()
                assert b"neuclease" in buf[:80] if fine else b"NeuTu" in buf[:80]
                dest.write_bytes(gzip.compress(buf, compresslevel=1) if fine else buf)
                break
            except IOError:
                if j == 3:
                    raise
                time.sleep(j + 1)
    buf = gzip.decompress(dest.read_bytes()) if fine else dest.read_bytes()
    if fine:
        assert b'"scale": 3' in buf[:390]
    return soma(buf, 0.001 if fine else 0.008)


def collect(X):
    raw = repo / "doomfly/connectome_data/malecns_v1"
    table = ft.read_table(
        raw / "annotations.feather",
        columns=["bodyId", "type", "hemibrainType", "status"],
    ).to_pandas()
    ann = table[table.status == "Traced"].reset_index(drop=True)
    genes = json.loads((out / "contact_cells.json").read_text())["cells"]
    targets = [
        int(key)
        for key, c in genes.items()
        if c["type"].startswith(
            (
                "AN09B017",
                "mAL_m",
                "pC1_",
                "AN05B",
                "VA1v_adPN",
                "AVLP727m",
                "DNp06",
                "AVLP243",
            )
        )
    ]
    assert len(targets) == 283
    matches = {}
    for name, r in X["reference"].items():
        z = ann[ann.hemibrainType.isin(set(r["ids"].values()))]
        matches[name] = list(map(int, z.bodyId))
    subjects = sorted({x for v in matches.values() for x in v})
    assert len(subjects) == 56 and not (set(targets) & set(subjects))
    summaries = {}
    for i, x in enumerate(subjects + sorted(targets)):
        summaries[str(x)] = {key: male(x, key == "fine") for key in ["coarse", "fine"]}
        if i % 30 == 0:
            print(i, x, flush=True)
    ratios = {}
    for method in ("coarse", "fine"):
        rr = {}
        for name, ids in matches.items():
            if not ids:
                continue
            mean = np.mean([summaries[str(x)][method]["area"] for x in ids])
            rr[name] = round(float(mean / X["reference"][name]["size"]), 6)
        ratios[method] = {
            "values": rr,
            "median": round(float(np.median(list(rr.values()))), 6),
        }
    print("ratios", ratios)
    y = dict(
        units={"coarse": [8, 8], "fine": [8, 1]},
        matches=matches,
        ratios=ratios,
        measurements=summaries,
    )
    save(out / "surfaces.json", y)
    # A single impulse in the existing 20/5 ms kernel peaks at this fraction.
    peak = max(
        (np.exp(-np.arange(1, 1001) / 200) - np.exp(-np.arange(1, 1001) / 50)) / 3
    )
    rows = []
    for x in sorted(targets):
        data = genes[str(x)]
        assert int(ann.bodyId[data["index"]]) == x
        coeff = {}
        for key, method in [("coarse", "coarse"), ("fine", "fine")]:
            u = X["beta"] / summaries[str(x)][method]["area"]
            coeff[key] = round(float(u / (0.275 * peak)), 8)
            coeff[key + "Relative"] = round(
                float(u * ratios[key]["median"] / (0.275 * peak)), 8
            )
        rows.append(dict(id=x, index=data["index"], type=data["type"], coeff=coeff))
    save(out / "sensitivity.json", dict(peak=round(float(peak), 9), rows=rows))


if __name__ == "__main__":
    x = base()
    if "--reference-only" not in sys.argv:
        collect(x)
