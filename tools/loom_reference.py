"""Recover relative peak heights, not raw fluorescence, from Turner et al. Fig 3.
The two ChAT renderings are consistency checks, not independent flies.
"""
from pathlib import Path
import hashlib, json, os, sys
import fitz
import numpy as np
from scipy.stats import spearmanr
from optic_source import cache, root
from radial_data import save
import requests

url = "https://pmc-oa-opendata.s3.amazonaws.com/PMC9651947.1/PMC9651947.1.pdf"
digest = "9f187cf84a887fa06339dfe5398d025c0b925471928b8cf20a24510cfe097cf6"


def article():
    p = cache / "turner.pdf"
    if not p.is_file():
        r = requests.get(url, timeout=60)
        r.raise_for_status()
        p.write_bytes(r.content)
    assert hashlib.sha256(p.read_bytes()).hexdigest() == digest
    return fitz.open(p)


def stroke(d, resolution, spacing):
    # The ink is stored as filled paths. Approximate the Beziers with
    # short segments, then measure the centre between the upper and
    # lower outlines. This makes no assumption about PDF path ordering.
    t = np.linspace(0, 1, resolution + 1)
    poly = np.stack(
        [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t**3], 1
    )
    x = np.linspace(d["rect"].x0, d["rect"].x1, 30 * spacing, endpoint=False)
    x += 0.5 * (x[1] - x[0])
    top = np.full(len(x), np.inf)
    low = -top
    for q in d["items"]:
        assert q[0] in ("l", "c")
        a = np.array([list(p) for p in q[1:]])
        if q[0] == "c":
            a = poly @ a
        for (x0, y0), (x1, y1) in zip(a, a[1:]):
            if x0 == x1:
                continue
            m, n = x.searchsorted([min(x0, x1), max(x0, x1)])
            if m == n:
                continue
            u = y0 + (y1 - y0) * (x[m:n] - x0) / (x1 - x0)
            top[m:n] = np.minimum(top[m:n], u)
            low[m:n] = np.maximum(low[m:n], u)
    assert np.isfinite(top + low).all()
    y = (-(top + low) * 0.5).reshape(30, spacing)
    # Exclude possible onset/offset mixing at the external outline.
    baseline = np.median(y[:, int(spacing / 20) : int(spacing / 5)], axis=1)
    peak = y[:, spacing // 4 : int(spacing * 0.94)].max(axis=1) - baseline
    # Only the within-panel ranking and relative height are interpretable.
    return peak / peak.max()


names = [
    "drift",
    "dot5dark",
    "dot5bright",
    "dot15dark",
    "dot15bright",
    "dot50dark",
    "dot50bright",
    "flicker1",
    "flicker2",
    "flicker8",
    "loom5",
    "loom20",
    "loom100",
    "bar0",
    "bar180",
    "gratingSpot",
]


def group(a):
    # For bars the published diagram orders first by angle then contrast.
    # Collapse directions and contrast for the summary of bars.
    return [
        *np.array(a[:14]).reshape(7, 2).mean(1),
        *a[14:20],
        np.mean(a[20:24]),
        np.mean(a[24:]),
    ]


def build():
    labels = names[:13] + ["bars", "gratingSpot"]
    doc = article()
    d = doc[7].get_drawings()
    result = {}
    for key, index in [
        ("LC4_split", 246),
        ("LC4_ChAT", 247),
        ("LC4_ChAT_A", 231),
        ("LPLC2_ChAT_A", 230),
    ]:
        a = d[index]
        assert 4400 < len(a["items"]) < 6700
        main = stroke(a, 8, 144)
        repeat = stroke(a, 12, 240)
        common = group(main)
        print(key, main.round(2), flush=True)
        result[key] = dict(
            label=key,
            figure="3D" if index > 241 else "3A",
            panelPath=index,
            shape=len(a["items"]),
            means=np.round(common, 6).tolist(),
            relative=main.round(6).tolist(),
            resolutionError=round(float(np.max(abs(main - repeat))), 6),
        )
    pair = lambda k: np.asarray(result[k]["relative"])
    same = float(spearmanr(pair("LC4_ChAT"), pair("LC4_ChAT_A")).statistic)
    between = float(spearmanr(pair("LC4_ChAT"), pair("LC4_split")).statistic)
    print("two renderings", same, "two populations", between, flush=True)
    assert same > 0.9
    save(
        "turner.json",
        dict(
            doi="10.7554/eLife.82587",
            sha256=digest,
            url=url,
            groups=labels,
            signals=result,
            replotRank=round(same, 6),
            labellingRank=round(between, 6),
        ),
    )


if __name__ == "__main__":
    build()
