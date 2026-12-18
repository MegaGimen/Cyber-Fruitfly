"""Lossless CPU-format MaleCNS graph for the browser worker.
The source is reconstructed by native_fly/build.py from the traced v1 release.
"""

import csv
import gzip
import hashlib
import itertools
import json
import struct
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
GRAPH = ROOT / "native_fly/graph"
DATA = ROOT / "fly-brain/public/data"
DST = ROOT / "docs/cns"
N = 165122
E = 25563197


def varint(x):
    assert x.min() >= 0 and x.max() < 1 << 28
    a = x.astype(np.uint32)
    lengths = np.ones(a.size, "i4")
    for k in [7, 14, 21]:
        lengths += a >= (1 << k)
    result = np.empty(lengths.sum(), dtype=np.uint8)
    pos = lengths.cumsum() - lengths
    for k in range(4):
        mask = lengths > k
        result[pos[mask] + k] = ((a[mask] >> (k * 7)) & 127) | ((lengths[mask] > (k + 1)).astype("u1") << 7)
    return result.tobytes()


def save(stem, data):
    buf = gzip.compress(data, compresslevel=5, mtime=0)
    sha = hashlib.sha256(buf).hexdigest()
    name = stem + "-" + sha[:12] + ".gz"
    (DST / name).write_bytes(buf)
    return {
        "file": name,
        "bytes": len(buf),
        "sha256": sha,
        "raw": len(data),
        "contentHash": hashlib.sha256(data).hexdigest(),
    }


def build():
    DST.mkdir(exist_ok=True)
    rows = list(csv.DictReader((GRAPH / "nodes.csv").open()))
    ids = np.array([int(r["bodyId"]) for r in rows], dtype="<u4")
    ptr = np.load(GRAPH / "ptr.npy").astype("<u4")
    post = np.load(GRAPH / "post.npy", mmap_mode="r")
    counts = np.load(GRAPH / "counts.npy", mmap_mode="r")
    sign = np.fromfile(DATA / "ntsign.bin", "<f4")
    assert len(rows) == N and len(sign) == N and ptr[-1] == len(post) == len(counts) == E
    assert counts.max() < 4096 and counts.min() > 0 and post.max() < 1 << 18
    assert (ids == np.fromfile(DATA / "neurons.bin", "<i8", N, offset=8)).all()
    assert np.all(np.isfinite(sign)) and np.max(abs(sign)) <= 1.001
    assert np.all(np.array([r["status"] == "Traced" for r in rows]))
    motor = np.array([r["superclass"] in ("vnc_motor", "cb_motor") for r in rows], dtype="u1")
    sensory = np.array(["sensory" in r["superclass"] for r in rows], dtype="u1")
    root = save(
        "nodes",
        struct.pack("<4sII", b"CFN1", N, E)
        + ptr.tobytes()
        + ids.tobytes()
        + sign.tobytes()
        + motor.tobytes()
        + sensory.tobytes(),
    )
    files = []
    start = 0
    canonical = hashlib.sha256()
    while start < N:
        end = min(N, int(np.searchsorted(ptr, ptr[start] + 1800000)))
        left, right = int(ptr[start]), int(ptr[end])
        n = right - left
        k = post[left:right].copy()
        w = counts[left:right].copy()
        offsets = ptr[start : end + 1] - left
        for a, b in itertools.pairwise(offsets):
            if a == b:
                continue
            order = np.argsort(k[a:b], kind="stable")
            k[a:b] = k[a:b][order]
            w[a:b] = w[a:b][order]
        canonical.update((k.astype("<u4") | (w.astype("<u4") << 18)).tobytes())
        delta = np.diff(k, prepend=0)
        nz = offsets[:-1][np.diff(offsets) > 0]
        delta[nz] = k[nz]
        # Split contact counts into their own stream for better compression.
        target = varint(delta)
        weights = varint(w - 1)
        data = struct.pack("<4sIIII", b"CFE1", start, end, n, len(target)) + target + weights
        file = save(f"part{len(files):02}", data)
        files.append(dict(first=start, after=end, edges=n, **file))
        print(file["file"], n, file["bytes"], flush=True)
        start = end
    manifest = {
        "source": "MaleCNS v1.0, Traced",
        "creators": "Janelia FlyEM, Google Research and collaborators",
        "sourceUrl": "https://male-cns.janelia.org/",
        "citation": "https://doi.org/10.1016/j.cell.2026.08.015",
        "license": "CC BY 4.0",
        "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
        "changes": "Traced induced graph in shared CSR order. Edges sorted by target, delta and variable-length encoded. Transmitter sign estimates via Lulzx/fly-brain.",
        "n": N,
        "edges": E,
        "contacts": int(counts.sum()),
        "singles": int(np.count_nonzero(counts == 1)),
        "digest": canonical.hexdigest(),
        "nodes": root,
        "parts": files,
        "bytes": sum(x["bytes"] for x in [root, *files]),
    }
    (DST / "index.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    print(manifest["bytes"], manifest["contacts"])


if __name__ == "__main__":
    build()
