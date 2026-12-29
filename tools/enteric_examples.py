"""Reanalyse the open processed examples, not the authors' full data release.

python tools/enteric_examples.py /path/to/cache --fetch
python tools/enteric_examples.py /path/to/cache --check
No simulation outputs or fitted behavior are used. See audit/FOREGUT.md.
"""
import argparse
import hashlib
import json
import re
from pathlib import Path

import numpy as np
import openpyxl

REF = "2fa8bd599cb63961caa25802da48547148f6b102"
BASE = "https://github.com/Nilayyapici/Cui_et_al"
OUT = Path(__file__).resolve().parents[1] / "audit" / "foregut_reference.json"


def digest(raw):
    return hashlib.sha1(f"blob {len(raw)}\0".encode() + raw).hexdigest()


def sources(root, fetch):
    tree = root / "main"
    if fetch:
        import requests

        root.mkdir(parents=True, exist_ok=True)
        if not tree.exists():
            url = f"https://api.github.com/repos/Nilayyapici/Cui_et_al/git/trees/{REF}?recursive=1"
            r = requests.get(url, timeout=35)
            r.raise_for_status()
            assert r.json()["sha"] == REF
            tree.write_bytes(r.content)
    data = json.loads(tree.read_text())
    assert data["sha"] == REF and not data["truncated"]
    files = {}
    for f in data["tree"]:
        name = f["path"]
        if (
            not name.startswith("Example_data/")
            or not name.endswith((".txt", ".xlsx"))
            or name.endswith("readme.txt")
        ):
            continue
        p = root / name
        assert p.resolve().is_relative_to(root.resolve()) and f["type"] == "blob"
        if fetch and not p.exists():
            p.parent.mkdir(parents=True, exist_ok=True)
            r = requests.get(
                f"https://raw.githubusercontent.com/Nilayyapici/Cui_et_al/{REF}/{name}", timeout=35
            )
            r.raise_for_status()
            assert digest(r.content) == f["sha"]
            p.write_bytes(r.content)
        assert digest(p.read_bytes()) == f["sha"]
        files[name] = f["sha"]
    return files


def record(p):
    wb = openpyxl.load_workbook(p, data_only=True, read_only=True)
    cols, *data = wb.worksheets[0].values
    wb.close()
    y = np.asarray(data, dtype=float)
    assert np.isfinite(y).all()
    length = 60 * int(re.search(r"-(\d+)m-", p.name)[1])
    time = np.arange(len(y)) * length / len(y)
    assert "BG" in cols
    rois = y[:, : cols.index("BG")]
    light = None if "LightOn" not in cols else y[:, cols.index("LightOn")] > 0
    msg = p.with_name(p.name.replace("RegFluoDatL-", "Ing")).with_suffix(".txt")
    bouts = []
    if msg.exists():
        for tok in msg.read_text().strip().strip("/").split("/"):
            times = [int(m) * 60 + int(s) for m, s in re.findall(r"(\d+)\.(\d+)", tok)]
            assert len(times) == 2 and 0 < times[0] < times[1] < length
            bouts.append(times)
    return cols, rois, time, light, bouts


def pulses(light):
    delta = np.diff(np.r_[0, light.astype(int), 0])
    return list(zip(np.flatnonzero(delta == 1), np.flatnonzero(delta == -1), strict=True))


def binsec(t, z):
    return np.stack([z[(t >= i) & (t < i + 1)].mean(0) for i in range(-50, 50)])


def sense(t, z, bouts):
    # Directly align on published integer-second annotations, preserving raw
    # frames, not rounding to MATLAB's nearest stimulus-frame convention.
    a, b = bouts[0]
    d = b - a
    rel = t - a
    base = z[(rel >= -10) & (rel < 0)].mean(0)
    x = binsec(rel, z / base - 1)
    assert (base > 0).all() and np.isfinite(x).all() and 0 < d <= 50
    mu = x[:50].mean(0)
    sd = x[:50].std(0, ddof=1)
    peak = x[50 : 50 + d].max(0)
    responding = peak >= mu + 3 * sd
    stats = []
    for i in np.flatnonzero(responding):
        u = x[50:, i]
        half = peak[i] * 0.5
        start = np.flatnonzero(u >= half)[0]
        k = np.argmax(u[:d])
        edges = np.flatnonzero((np.arange(len(u)) > k) & (u < half))
        end = int(edges[0]) if len(edges) else len(u)
        stats.append(
            {
                "roi": int(i) + 1,
                "peak": round(float(peak[i]), 7),
                "halfRiseSec": int(start),
                "halfFallSec": end,
                "widthSec": int(end - start),
                "rightCensored": end == len(u),
            }
        )
    return {
        "boutSec": d,
        "recorded": len(peak),
        "responders": len(stats),
        "twoSD": int((peak >= mu + 2 * sd).sum()),
        "roi": stats,
    }


def opto(t, z, on):
    rows = []
    for a, b in pulses(on):
        r = t - t[a]
        dx = z[:, 0] / z[(r >= -10) & (r < 0), 0].mean() - 1
        hit = (r >= 0) & (r < 4)
        k = np.flatnonzero(hit)[np.argmax(dx[hit])]
        rows.append({"lightSec": float(t[b] - t[a]), "peak": float(dx[k]), "delaySec": float(r[k])})
    return {"repeats": rows, "meanPeak": float(np.mean([k["peak"] for k in rows]))}


def food(t, z, on, bouts):
    [(a, b)] = pulses(on)
    first, last = bouts[0]
    # Equal windows sit within the same observed ingestion bout on both
    # sides of release. Also report the full available durations.
    pre = t[b] - first
    post = last - t[b]
    width = min(6, pre, post)
    r = t - t[b]
    ref = z[(t >= first - 10) & (t < first)].mean(0)
    x = z / ref - 1
    assert 0 < width and (ref > 0).all() and t[a] < first < t[b] < last

    def pair(k):
        left = x[(r >= -width) & (r < 0), k]
        right = x[(r >= 0) & (r < width), k]
        assert len(left) and len(right)
        return {
            "on": float(left.mean()),
            "released": float(right.mean()),
            "delta": float(right.mean() - left.mean()),
        }

    return {
        "onsetSec": float(t[a]),
        "releaseSec": float(t[b]),
        "beforeSec": pre,
        "afterSec": post,
        "windowSec": float(width),
        "oesophagus": pair(0),
        "duct": pair(1),
    }


def analyse(root, files):
    out = {
        "source": BASE + "/tree/" + REF + "/Example_data",
        "gitBlobs": files,
        "scope": "Independent reanalysis of the published examples. Unsubtracted fluorescence. Each animal counts once. Not an estimate of volume, spike rate or dose response.",
        "gr43a": [],
        "in1": [],
        "cem": [],
    }
    for name in sorted(files):
        if not name.endswith(".xlsx"):
            continue
        p = root / name
        label = p.name.split("-")[1]
        cols, z, t, led, bouts = record(p)
        row = {"animal": label, "frames": len(t), "bouts": bouts}
        group = name.split("/")[1]
        if group == "Opto":
            assert cols[0] == "Ar" and led is not None
            out["in1"].append(dict(**row, **opto(t, z, led)))
        elif group == "Ing":
            assert cols[0] == "CB1" and led is None
            out["gr43a"].append(dict(**row, **sense(t, z, bouts)))
        else:
            assert group == "Opto+Ing" and cols[:2] == ("ROI1", "ROI2")
            out["cem"].append(dict(**row, **food(t, z, led, bouts)))
    G, I, C = out["gr43a"], out["in1"], out["cem"]
    assert (len(G), len(I), len(C)) == (9, 6, 5)
    assert len({r["animal"] for r in G + I + C}) == 20

    def median(v):
        z = [k for k in v if k is not None]
        return float(np.median(z)) if z else None

    out["summary"] = {
        "firstBoutS": median(r["boutSec"] for r in G),
        "totalROIs": sum(r["recorded"] for r in G),
        "total3SD": sum(r["responders"] for r in G),
        "total2SD": sum(r["twoSD"] for r in G),
        "any3SD": sum(r["responders"] > 0 for r in G),
        "rightCensored": sum(o["rightCensored"] for r in G for o in r["roi"]),
        "halfWidthS": median(median(o["widthSec"] for o in r["roi"]) for r in G),
        "optoIN1MedianPeak": median(r["meanPeak"] for r in I),
        "optoIN1positive": sum(r["meanPeak"] > 0 for r in I),
        "optoTrials": sum(len(r["repeats"]) for r in I),
        "ductReleaseIncrease": sum(r["duct"]["delta"] > 0 for r in C),
        "foodReleaseMedian": {
            c: {k: median(r[c][k] for r in C) for k in ("on", "released", "delta")}
            for c in ("oesophagus", "duct")
        },
    }
    return out


def compact(x):
    if isinstance(x, float):
        return round(x, 7)
    if isinstance(x, dict):
        return {k: compact(v) for k, v in x.items()}
    if isinstance(x, list):
        return [compact(v) for v in x]
    return x


if __name__ == "__main__":
    arg = argparse.ArgumentParser(description=__doc__)
    arg.add_argument("cache", type=Path)
    arg.add_argument("--fetch", action="store_true")
    arg.add_argument("--check", action="store_true")
    opt = arg.parse_args()
    doc = compact(analyse(opt.cache, sources(opt.cache, opt.fetch)))
    buf = json.dumps(doc, indent=2, allow_nan=False) + "\n"
    if opt.check:
        if OUT.read_text() != buf:
            raise SystemExit("Data or analysis changed")
    else:
        OUT.write_text(buf)
    print(doc["summary"])
