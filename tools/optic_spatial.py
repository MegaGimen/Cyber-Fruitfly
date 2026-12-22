"""Test a mechanistic hypothesis, distributing measured temporal feedback
over two-synapse return pathways that have an inhibitory predicted sign.
"""
from collections import Counter
from pathlib import Path
import numpy as np
from scipy.special import chndtr
from scipy.sparse import csr_matrix
from optic_source import cache, read, write
from optic_fields import field_axes, SIGMA, WIDTH
from optic_axes import direction
from optic_motion import DT, SIZES, obj, offsets, compare, optics
from optic_lamina import units, voltage


def matrices(side):
    q = np.load(cache / f"loop_{side}.npz")["neg"]
    # Empty rows retain the measured temporal term (no lateral estimate).
    for v in q:
        empty = v.sum(axis=1) == 0
        v[empty, empty] = 1
        v /= v.sum(axis=1, keepdims=True)
        assert np.max(abs(v.sum(1) - 1)) < 1e-12
    return q.astype(np.float32)


class Stage:
    def __init__(self, k, N, links, mix=1, dt=DT):
        self.v = np.zeros((len(links), N), np.float32)
        self.y = np.zeros_like(self.v)
        self.mix = mix
        self.d = dt
        self.links = links
        self.p = units[k]
        c = read("lamina.json")["cells"][k]
        self.gains = (c["dark"], c["bright"])

    def tick(self, x):
        v = self.v
        y = self.y
        tv, ty, w, g = self.p
        # A linear time-invariant spatial mixing commutes with the first-order
        # temporal filter. Clip only the two rectification terms in the model.
        fb = (self.mix * (self.links @ y) + (1 - self.mix) * y) if self.mix else y
        drive = x * self.gains[0] + np.maximum(x, 0) * (self.gains[1] - self.gains[0])
        self.v = v - (self.d / tv) * (v + w * fb + drive)
        self.y = y + (self.d / ty) * (-y + v * g + np.maximum(v, 0) * (1 - 2 * g))
        return self.v


def uniform(M):
    x = np.zeros(63)
    x[2:5] = 1
    result = {}
    for i, k in enumerate(["L1", "L2"]):
        stage = Stage(k, 2, csr_matrix(M[i]).toarray(), 1, 1 / 120)
        ref = np.array([voltage(x * t, 1 / 120, k, stage.gains) for t in [-1, 1]])
        error = 0.0
        for j, q in enumerate(x):
            r = stage.tick(np.array([[-q, q]], np.float32))
            error = max(error, float(np.max(abs(r - ref[:, j]))))
        assert error < 2e-6
        result[k] = round(error, 9)
    return result


def disks(M, axes, mix):
    # Dark/bright spots and annuli at the same seven anatomically spaced
    # column indices. 3 s presentation. FWHM is an inter-study transfer.
    n = 7
    sample = np.linspace(0, len(M) - 1, n).round().astype(int)
    ray = direction(axes)
    d = np.rad2deg(np.arccos(np.clip(ray @ ray[sample].T, -1, 1)))
    s = WIDTH[0] / SIGMA
    # Integrated two-dimensional Gaussian over each disk on the tangent plane.
    radii = [3, 5, 8, 10, 15, 20]
    disk = np.stack([chndtr((r / s) ** 2, 2.0, (d / s) ** 2) for r in radii], axis=-1)
    ann = disk[:, :, [-1]] - np.stack(
        [chndtr((r / s) ** 2, 2.0, (d / s) ** 2) for r in [4, 6, 8, 10, 12, 15]],
        axis=-1,
    )
    block = np.concatenate([disk, ann], axis=2)
    stimulus = np.concatenate([-block, block], axis=2).astype(np.float32)
    e = Stage("L2", n * 24, M, mix)
    loc = np.arange(n)
    t = []
    peak = 0.0
    for i in range(300):
        y = e.tick(stimulus.reshape(len(ray), -1))
        t.append(y.reshape(len(ray), n, 24)[sample, loc, :].copy())
        peak = max(peak, float(np.max(abs(y))))
    off = stimulus.reshape(len(ray), -1) * 0
    for j in range(300):
        e.tick(off)
    y = np.stack(t)
    return dict(
        mix=mix,
        columns=sample.tolist(),
        peakAbsolute=round(peak, 6),
        remainingAt3s=round(float(np.max(abs(e.v))), 7),
        early=np.mean(y[2:25], axis=(0, 1)).round(6).astype(float).round(6).tolist(),
        late=np.mean(y[200:], axis=(0, 1)).astype(float).round(6).tolist(),
        mean=np.mean(y, axis=0).astype(float).round(6).tolist(),
    )


def sweep(f, M, ids, velocity=100, mix=1.0, side="R", sign=-1):
    X, Y = offsets(f, side)
    X = X[ids]
    Y = Y[ids]
    sizes = np.asarray(SIZES if velocity == 100 else SIZES[:5])
    n = len(ids)
    a = len(sizes)
    h = np.tile(sizes[None, :, None], (n, 1, a)).reshape(n, a * a, 1)
    s = WIDTH[0] / SIGMA
    vert = obj(h, Y[:, None, :], s)
    N = n * a * a
    ncol = X.shape[1]
    A = np.asarray(f["L"][:3, ids], np.float32)
    stages = [Stage(k, N, M[j], mix) for j, k in enumerate(["L1", "L2"])]
    sector = np.arange(-110, 110.001, velocity * DT)
    result = np.zeros((4, n, a * a))
    for bearing in sector:
        horiz = obj(sizes[None, :, None], X[:, None, :] - bearing, s)
        current = sign * vert * np.tile(horiz, (1, a, 1))
        x = current.reshape(N, -1).T.astype(np.float32, order="C")
        p, r = [stage.tick(x).T.reshape(n, -1, ncol) for stage in stages]
        l1, l2 = A[0, :, None], A[1, :, None]
        rel = np.sum(l1 * p + l2 * r, axis=2)
        wave = np.sum(l1 * np.minimum(0, p) + l2 * np.maximum(0, r), axis=2)
        off = np.sum(-A[2, :, None] * x.T.reshape(n, -1, ncol), axis=2)
        result = np.maximum(result, [rel, rel + off, wave, wave + off])
    assert np.isfinite(result).all()
    return result


def test(f, M, side, mix, velocity):
    ids = np.linspace(0, len(f["cells"]) - 1, 7).round().astype(int)
    groups = {
        "discovery": ids,
        "validation": np.setdiff1d(np.arange(len(f["cells"])), ids),
    }
    meta = {}
    for name, subset in groups.items():
        scores = []
        for j in range(0, len(subset), 7):
            sample = subset[j : j + 7]
            scores.append(sweep(f, M, sample, velocity, mix, side))
        v = np.concatenate(scores, axis=1)
        n = len(SIZES) if velocity == 100 else 5
        out = {
            k: compare(r.mean(0).reshape(n, n), velocity)
            for k, r in zip(["linear12", "linear123", "half12", "half123"], v)
        }
        print(
            side,
            velocity,
            mix,
            name,
            len(subset),
            [q["rho"] for q in out.values()],
            flush=True,
        )
        meta[name] = dict(count=len(subset), scores=out)
    return meta


def fields():
    out = dict(diskRadii=[3, 5, 8, 10, 15, 20], annuli=[4, 6, 8, 10, 12, 15], outer=20)
    for side in "RL":
        M = matrices(side)
        axes = field_axes(side)[1]
        out[side] = dict(uniform=uniform(M), measurements=[])
        for mix in [0.0, 0.5, 1.0]:
            e = disks(M[1], axes, mix)
            print(
                side,
                mix,
                e["peakAbsolute"],
                e["remainingAt3s"],
                e["late"][:12],
                flush=True,
            )
            out[side]["measurements"].append(e)
    write("spatial.json", out)


def validate():
    import os, sys, json

    temp = Path(
        os.getenv("CYBER_RETINAL_PROGRESS", str(cache / "validation-partial.json"))
    )
    rows = json.loads(temp.read_text()) if "--resume" in sys.argv else []
    seq = [
        (side, speed, mix)
        for side in "RL"
        for speed in [100, 50]
        for mix in [0.0, 0.5, 1.0]
    ]
    for j, (side, velocity, mix) in enumerate(seq):
        if j < len(rows):
            assert (rows[j]["side"], rows[j]["velocity"], rows[j]["mix"]) == (
                side,
                velocity,
                mix,
            )
            continue
        M = matrices(side)
        f = optics(side)
        out = test(f, M, side, mix, velocity)
        rows.append(dict(side=side, velocity=velocity, mix=mix, **out))
        p = temp.with_suffix(".new")
        p.write_text(json.dumps(rows))
        p.replace(temp)
    write("lateral.json", rows, compact=True)


if __name__ == "__main__":
    import sys

    if "--all" in sys.argv:
        validate()
    else:
        fields()
