"""Predict moving-object responses from per-cell paths, before loading the
calcium tuning readout. No regression, gain selection, steering or reward.
"""
from collections import defaultdict
import hashlib, sys
import numpy as np
from scipy.special import ndtr
from scipy.stats import spearmanr
from optic_source import cache, read, write, sheet
from optic_axes import direction, interpolate, translation, female, angles
from optic_fields import normalize, WIDTH, SIGMA

DT = 0.01
SIZES = (2, 4.5, 9, 15, 30, 45, 90)


def optics(side, model="layers", other=False):
    q = dict(np.load(cache / f"LC10a_{side}.npz"))
    if model != "layers":
        candidate = dict(np.load(cache / f"LC10a_{side}_{model}.npz"))
        for field in ["cells", "body", "hexes", "axes"]:
            assert np.array_equal(candidate[field], q[field])
        ref = read(f"recurrent_{side}.json")[model]["hash"]
    else:
        candidate = q
        ref = read("fields.json")[side]["fingerprint"]
    digest = hashlib.sha256(
        b"".join(candidate[k].astype("<f4").tobytes() for k in ["L", "U", "R"])
    ).hexdigest()
    assert digest == ref
    q.update(L=candidate["L"], R=candidate["R"])
    if other:
        raw = np.asarray(
            [r[:4] for r in sheet("Buchner.xlsx")[1:] if r[:2] != (2, -10)]
        )
        flow = read("axes.json")
        h = raw[:, :2].astype(int) - flow["buchner"]["translations"][0][:2]
        xy = q["hexes"] @ np.array([[-1, 1], [1, 1]])
        v, _ = interpolate(
            h + flow["sides"][side]["translations"][0][:2], direction(raw[:, 2:4]), xy
        )
        q["axes"] = angles(v * [1, 1 if side == "L" else -1, 1])
    return q


def offsets(f, side):
    u = direction(f["axes"])
    # Same anatomical centres in all ablations. The test slide is swept
    # past each detector separately, like centering a stimulus in an RF.
    centre = u[f["U"].sum(0).argmax(axis=1)]
    hor = normalize(np.cross([0, 0, 1], centre))
    up = np.cross(centre, hor)
    X = np.rad2deg(np.arctan2(hor @ u.T, centre @ u.T))
    Y = np.rad2deg(np.arcsin(np.clip(up @ u.T, -1, 1)))
    return (X if side == "L" else -X), Y


def response(x, dt, k, feedback=True):
    z = read("lamina.json")["cells"][k]
    v = y = np.zeros(len(x))
    result = []
    for a in x.T:
        d = a * np.where(a < 0, z["dark"], z["bright"])
        v, y = v - dt / z["tauV"] * (
            v + (z["w"] if feedback else 0.0) * y + d
        ), y + dt / z["tauY"] * (-y + v * np.where(v > 0, 1 - z["g"], z["g"]))
        result.append(v)
    return np.stack(result, axis=1)


def obj(deg, x, s):
    return ndtr((x + deg / 2) / s) - ndtr((x - deg / 2) / s)


def compare(x, velocity):
    # Correlation over all conditions, including large stimuli. Within-cell
    # order is never adjusted to make a peak land at a specific visual angle.
    s = read("tuning.json")["fast" if velocity == 100 else "slow"]
    width = s["degrees"]
    target = np.array(s["normalized"])
    assert x.shape == target.shape and np.isfinite(x).all()
    best = x.max()
    jy, jx = np.unravel_index(x.argmax(), x.shape)
    v = x / max(best, 1e-14)
    alternative = np.array(s["baseline48" if velocity == 100 else "radius6"])

    def rank(base):
        if np.ptp(x) == 0:
            return None
        return round(float(spearmanr(x.ravel(), base.ravel()).statistic), 6)

    return dict(
        peak=round(float(best), 10),
        width=width[jx] if best > 0 else None,
        height=width[jy] if best > 0 else None,
        rho=rank(target),
        alternative=rank(alternative),
        large=round(float(v[-1].mean()), 6),
        rms=round(float(np.mean((target - v) ** 2) ** 0.5), 6),
        normalized=v.round(5).tolist(),
    )


def rectangle(
    f,
    velocity,
    side,
    sign=-1,
    travel=1,
    step=1.0,
    sigma=WIDTH[0] / SIGMA,
    feedback=True,
    extent=55,
):
    X, Y = offsets(f, side)
    sizes = SIZES if velocity == 100 else SIZES[:5]
    n = len(X)
    grid = np.arange(-max(125, extent + 70), max(125, extent + 70) + step / 2, step)
    ph = np.clip((X - grid[0]) / step, 0, len(grid) - 1.000001)
    j = ph.astype(int)
    frac = (ph - j).ravel()
    flat = (j + np.arange(n)[:, None] * len(grid)).ravel()
    t = np.arange(-extent / velocity, extent / velocity + 0.25, DT)
    middle = travel * np.minimum(extent, velocity * t)

    def effective(arr, H):
        # Gaussian aperture is separable in local tangent coordinates.
        # Interpolate horizontal position, never a cell or an absent synapse.
        v = (arr * obj(H, Y, sigma) * (abs(X) < grid[-1])).ravel()
        return (
            np.bincount(flat, v * (1 - frac), n * len(grid))
            + np.bincount(flat + 1, v * frac, n * len(grid))
        ).reshape((n, len(grid)))

    E = {}
    # R was signed once already across R1->L. Measured L responses already
    # include the inversion, so undo that single sign only.
    for key, ws in [("lamina", f["L"][:3]), ("outer", -f["R"])]:
        E[key] = [np.concatenate([effective(v, h) for h in sizes], axis=0) for v in ws]
    A = defaultdict(list)
    for w in sizes:
        x = sign * obj(w, grid[:, None] - middle[None, :], sigma)
        # The initial 1.5 s establishes a reference. Filter delay amounts to
        # a common translation in this peak test.
        x = np.concatenate([np.repeat(x[:, :1], 150, axis=1), x], axis=1)
        l1 = response(x, DT, "L1", feedback)[:, 150:]
        l2 = response(x, DT, "L2", feedback)[:, 150:]
        # A sustained, dark-positive change, not measured L3 voltage kinetics.
        l3 = -x[:, 150:]
        for k, (a, b, c) in E.items():
            rel = a @ l1 + b @ l2
            half = a @ np.minimum(0, l1) + b @ np.maximum(0, l2)
            lik = c @ l3
            for m, V in [
                ("linear12", rel),
                ("linear123", rel + lik),
                ("half12", half),
                ("half123", half + lik),
            ]:
                pk = np.maximum(0, V.reshape(len(sizes), n, -1).max(2)).mean(1)
                A[k + "_" + m].append(pk)
    return {k: compare(np.stack(v, axis=1), velocity) for k, v in A.items()}


def build():
    scans = []
    for side in ["R", "L"]:
        for version in ["layers", "held", "returned"]:
            for kind, opts in [
                ("base", {}),
                ("alternate", {"other": True}),
                ("halfStep", {"step": 0.5}),
                ("reversed", {"travel": -1}),
                ("dimAperture", {"sigma": WIDTH[1] / SIGMA}),
                ("longer", {"extent": 110}),
                ("noFeedback", {"feedback": False}),
            ]:
                if version != "layers" and kind != "base":
                    continue
                f = optics(side, version, opts.pop("other", False))
                for speed in [100, 50]:
                    results = rectangle(f, speed, side, **opts)
                    print(
                        side,
                        version,
                        kind,
                        speed,
                        [q["rho"] for q in results.values()],
                        flush=True,
                    )
                    scans.append(
                        dict(
                            side=side,
                            version=version,
                            case=kind,
                            speed=speed,
                            results=results,
                        )
                    )
    write("motion.json", dict(steps=DT, scans=scans), compact=True)


if __name__ == "__main__":
    build()
