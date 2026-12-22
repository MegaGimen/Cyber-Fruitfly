"""Use the LC10 motion-noise profile as a separate physiology constraint.
A type-level estimate from a mixed LC10 experiment, not an LC10a recording
or an estimate of any individual synaptic weight in this specimen.
"""
import hashlib, sys
from PIL import Image
import numpy as np
from malecns_sites import fetch
from optic_source import cache, read, write
from optic_motion import optics, obj, offsets, rectangle, WIDTH, SIGMA

fig = "https://ars.els-cdn.com/content/image/1-s2.0-S0092867418307888-gr5_lrg.jpg"
digest = "db35704ed11e0d1801fa90cb68bebbf6aecd23bb1ceb16124681ab97f0ed3b65"


def observation():
    path = cache / "map5.jpg"
    assert hashlib.sha256(fetch(path, fig)).hexdigest() == digest
    with Image.open(path) as im:
        assert im.size == (3408, 2613)
        data = np.asarray(im)[1980:2460, 2590:3200, :].astype(int)
    R, G, B = data.transpose(2, 0, 1)
    # Digitize the five central samples from Fig. 5I. The x axis spans 100
    # degrees over 522 px. Reference dashed line is at y=2334 in the image.
    red = (R - G > 68) & (R - B > 64) & (R > 140)
    x = np.flatnonzero(red.any(0))
    y = np.array([np.median(np.flatnonzero(red[:, j])) for j in x]) + 1980
    x = x + 2590
    peak = x[np.argmin(y)]
    assert 2931 <= peak <= 2935
    level = 2334
    h = np.arange(-2, 3)
    v = np.interp(peak + h * 70, x, y)
    profile = (level - v) / (level - np.min(y))
    return h * (70.0 / 5.22), profile


def profile(f, heights, side, a):
    _, y = offsets(f, side)
    weights = [obj(heights[1] - heights[0], y - h, WIDTH[0] / SIGMA) for h in heights]
    # First-order test, equal transient ON and OFF drive by local motion.
    # The unmeasured conversion to velocity is a hypothesis. In particular,
    # moving stripes are not equivalent to a step in mean luminance.
    return np.asarray([np.mean(np.sum((a[1] - a[0]) * v, axis=1)) for v in weights])


def estimate(f, side, a, b):
    heights, data = observation()
    A = np.stack([profile(f, heights, side, w) for w in [a, b]], axis=1)
    scales = np.linalg.lstsq(A, data, rcond=None)[0]
    fit = A @ scales
    lo = np.array(
        [
            np.linalg.lstsq(np.delete(A, i, 0), np.delete(data, i), rcond=None)[0]
            for i in range(len(data))
        ]
    )
    valid = np.all(scales > 0)
    ratio = scales[1] / scales[0]
    return dict(
        gains=scales.round(7).tolist(),
        ratio=round(float(ratio), 9),
        valid=bool(valid),
        prediction=fit.round(7).tolist(),
        columns=A.round(9).tolist(),
        cond=round(float(np.linalg.cond(A)), 6),
        leaveOut=(lo[:, 1] / lo[:, 0]).round(7).tolist(),
        rms=round(float(np.mean((fit - data) ** 2) ** 0.5), 7),
    )


def partition():
    with np.load(cache / "aotu_returns.npz") as file:
        lc = file["lc"]
        stats = read("branches.json")["AOTU"]["relays"]
        pos = np.zeros((len(lc), len(lc)))
        neg = np.zeros_like(pos)
        cuts = {}
        for k in stats:
            q = file[k]
            assert (
                hashlib.sha256(q.astype("<f4").tobytes()).hexdigest()
                == stats[k]["hash"]
            )
            pos += np.maximum(q, 0)
            neg += np.minimum(q, 0)
            if k in ["TuTuA_2", "AOTU042", "LC10a", "TuTuA_1"]:
                cuts[k] = q
    return lc, pos, neg, cuts


def project(J, i, x):
    return np.einsum("jd,rdk->rjk", J[np.ix_(i, i)], x, optimize=True)


def sources(f, side):
    l = read("branches.json")
    with np.load(cache / f"contrast_{side}.npz") as file:
        a, b = [file[k] for k in ["excitatory", "inhibitory"]]
    for k, z in zip(["excitatory", "inhibitory"], [a, b]):
        assert (
            hashlib.sha256(z.astype("<f4").tobytes()).hexdigest() == l[side][k]["hash"]
        )
    # Alternative path-sign decomposition. It is not the terminal sign.
    v = f["L"][:3]
    u = f["U"][:3]
    p = 0.5 * (v + u)
    p[0] = 0.5 * (v[0] - u[0])
    return a, b, p, v - p


def hub_closed(pos, neg, ids, weight, feed):
    A = pos + weight * neg
    eig = float(np.max(abs(np.linalg.eigvals(A))))
    stable = eig < 1
    if not stable:
        return eig, None
    # Resolvent of the linear approximation, not a calcium time series.
    J = np.linalg.solve(np.eye(len(A)) - A, np.eye(len(A)))
    return eig, project(J, ids, feed)


def one(side, partitioned, shared=None):
    f = optics(side)
    a, b, p, n = sources(f, side)
    lc, pos, neg, cuts = partitioned
    ids = np.searchsorted(lc, f["cells"])
    assert np.array_equal(lc[ids], f["cells"])
    opposite = np.setdiff1d(np.arange(len(lc)), ids)
    eye = np.eye(len(lc))
    anatomy = a + b
    base = project(eye + pos, ids, anatomy)
    inhib = project(neg, ids, anatomy)
    stats = {}
    for key, x, y in [("path", p, n), ("lobe", a, b), ("hub", base, inhib)]:
        stats[key] = estimate(f, side, x, y)
    calibration = stats if shared is None else shared
    methods = dict(lobe=anatomy, single=base + inhib)

    def include(key, x, y):
        if calibration[key]["valid"]:
            methods[key + "Scale"] = x + calibration[key]["ratio"] * y

    include("path", p, n)
    include("lobe", a, b)
    include("hub", base, inhib)
    eig, raw = hub_closed(pos, neg, ids, 1.0, anatomy)
    assert raw is not None
    methods["closed"] = raw
    if calibration["hub"]["valid"]:
        alt, output = hub_closed(pos, neg, ids, calibration["hub"]["ratio"], anatomy)
        stats["hub"]["closedRadius"] = round(alt, 8)
        if output is not None:
            methods["closedScale"] = output
    for key, m in cuts.items():
        e, x = hub_closed(pos - m.clip(min=0), neg - m.clip(max=0), ids, 1.0, anatomy)
        assert x is not None
        methods["remove" + key] = x
        _, restored = hub_closed(
            pos - m.clip(min=0) + m.clip(min=0),
            neg - m.clip(max=0) + m.clip(max=0),
            ids,
            1.0,
            anatomy,
        )
        np.testing.assert_allclose(restored, raw, atol=1.0e-14, rtol=1.0e-10)
    lateral = {
        k: dict(
            ipsi=round(float(m[np.ix_(ids, ids)].sum() / len(ids)), 10),
            contra=round(float(m[np.ix_(ids, opposite)].sum() / len(ids)), 10),
        )
        for k, m in cuts.items()
    }
    print(
        side,
        {k: (s["ratio"], s["valid"]) for k, s in stats.items()},
        lateral,
        flush=True,
    )
    responses = {}
    for k, M in methods.items():
        q = {**f, "L": M}
        z = {}
        for velocity in [100, 50]:
            x = rectangle(q, velocity, side)
            z[velocity] = {tag: v for tag, v in x.items() if tag.startswith("lamina")}
        responses[k] = z
        print(
            side,
            k,
            [v["rho"] for v in z[100].values()],
            [v["rho"] for v in z[50].values()],
            flush=True,
        )
    return dict(
        stats=stats, lateral=lateral, spectralRadius=round(eig, 8), tests=responses
    )


def build():
    loc, val = observation()
    p = partition()
    results = dict(
        source=fig,
        sha256=digest,
        degrees=loc.round(5).tolist(),
        profile=val.round(6).tolist(),
    )
    results["R"] = one("R", p)
    results["L"] = one("L", p, results["R"]["stats"])
    write("profile.json", results, compact=True)


if __name__ == "__main__":
    build()
