"""Register a measured eye to each MaleCNS neuropil using anatomy only."""
import csv, io, json, warnings
import numpy as np
from optic_source import root, output, write, source, sheet, files


def female():
    import rdata

    with warnings.catch_warnings():
        warnings.simplefilter("ignore", UserWarning)
        m = rdata.read_rda(source("eyemap.RData"))
        cortex = np.array(rdata.read_rda(source("med_ixy.RData"))["med_ixy"], int)
    index = np.array(m["eyemap"], int)
    xyz = np.array(m["ucl_rot_sm"], float)
    h = {i: (a - b, a + b) for i, a, b in cortex}
    hv = np.array([h[i] for i in index[:, 0]])
    assert len(h) == 779 and len(xyz) == len(index) == len(np.unique(hv, axis=0)) == 778
    assert np.allclose(np.linalg.norm(xyz, axis=1), 1)
    # Use a positive outward coordinate for both eyes until the final reflection.
    return hv, xyz * [1, -1, 1]


def direction(ang):
    a, e = np.deg2rad(ang).T
    return np.column_stack((np.cos(a) * np.cos(e), np.sin(a) * np.cos(e), np.sin(e)))


def angles(xyz):
    x, y, z = xyz.T
    return np.rad2deg(
        np.column_stack((np.arctan2(y, x), np.arctan2(z, np.hypot(x, y))))
    )


def error(a, b):
    return np.rad2deg(np.arccos(np.clip(np.sum(a * b, axis=1), -1, 1)))


def dist(v):
    return dict(
        n=len(v),
        mean=round(float(np.mean(v)), 5),
        median=round(float(np.median(v)), 5),
        p90=round(float(np.quantile(v, 0.9)), 5),
        max=round(float(np.max(v)), 5),
    )


def grid(hv):
    return set(map(tuple, hv.tolist()))


neighbors = np.array([[0, 2], [0, -2], [1, 1], [1, -1], [-1, 1], [-1, -1]])


def interior(hv):
    coords = grid(hv)
    return np.array([all(tuple(r) in coords for r in p + neighbors) for p in hv])


def translation(reference, other):
    # Count all possible translations in chunks. A medulla grid with N points
    # and another with M correspond to at most N*M votes, independent of axes.
    du, dv = (other.min(0) - reference.max(0)).tolist()
    cols, rows = (other.max(0) - reference.min(0) - [du, dv] + 1).tolist()
    n = np.zeros(cols * rows, dtype=int)
    for j in range(0, len(other), 80):
        x, y = (other[j : j + 80, None, :] - reference - [du, dv]).reshape(-1, 2).T
        n += np.bincount(rows * x + y, minlength=n.size)
    return [
        [int(i // rows + du), int(i % rows + dv), int(n[i])]
        for i in np.argsort(-n, kind="stable")[:5]
    ]


def interpolate(src, xyz, dst):
    # Keep all exact matches. For unmatched boundary columns extrapolate a
    # local plane in three dimensions, then project the result onto the sphere.
    # No construction of photoreceptors or edges.
    points = {tuple(r): v for r, v in zip(src, xyz)}
    out = []
    matched = []
    for r in dst:
        direct = points.get(tuple(r))
        matched.append(direct is not None)
        if direct is not None:
            out.append(direct)
            continue
        p = src - r
        d2 = 3 * p[:, 0] ** 2 + p[:, 1] ** 2
        idx = d2 <= np.partition(d2, 11)[11]
        u = np.column_stack((np.ones(idx.sum()), p[idx]))
        w = (1 / d2[idx])[:, None]
        v = np.linalg.lstsq(u * w, xyz[idx] * w, rcond=None)[0][0]
        out.append(v / np.linalg.norm(v))
    return np.array(out), np.array(matched)


def crossvalidation(hv, xyz):
    pred = np.zeros_like(xyz)
    for j in range(6):
        keep = (np.arange(len(hv)) % 6) != j
        pred[~keep], exact = interpolate(hv[keep], xyz[keep], hv[~keep])
        assert not exact.any()
    inside = interior(hv)
    e = error(pred, xyz)
    return {"all": dist(e), "interior": dist(e[inside]), "border": dist(e[~inside])}


def frame_control(x, target):
    # Estimate the effect of a change of head coordinate frame on five folds
    # and evaluate the rotation only on the remaining fold. A general rotation
    # of a single eye is a diagnostic upper bound on the fit. Never use it
    # for the binocular alignment of the model.
    all_axes = np.zeros_like(x)
    pitch_only = np.zeros_like(x)
    rotations = []
    for j in range(6):
        train = np.arange(len(x)) % 6 != j
        xx = x[train]
        yy = target[train]
        u, s, vt = np.linalg.svd(xx.T @ yy)
        assert np.linalg.det(u @ vt) > 0
        R = u @ vt
        all_axes[~train] = x[~train] @ R
        rotations.append(float(np.rad2deg(np.arccos((np.trace(R) - 1) / 2))))
        u, s, vt = np.linalg.svd(xx[:, [0, 2]].T @ yy[:, [0, 2]])
        pitch = np.eye(3)
        pitch[np.ix_([0, 2], [0, 2])] = u @ vt
        pitch_only[~train] = x[~train] @ pitch
    return dict(
        pitchOnly=dist(error(pitch_only, target)),
        monocular=dist(error(all_axes, target)),
        monocularRotation=dist(rotations),
    )


def build():
    hv, xyz = female()
    # Stavenga's table includes one gap filled at h=2,v=-10. Exclude that row.
    values = np.asarray([r[:4] for r in sheet("Buchner.xlsx")[1:] if r[:2] != (2, -10)])
    assert len(values) == 699
    buch = values[:, :2].astype(int)
    shifts = translation(hv, buch)
    heldout, exact = interpolate(hv + shifts[0][:2], xyz, buch)
    origin = direction(values[:, 2:4])
    reflected = translation(hv * [-1, 1], buch)
    wrong, _ = interpolate(hv * [-1, 1] + reflected[0][:2], xyz, buch)
    report = {
        "sources": {k: dict(url=u, sha256=s) for k, (u, s) in files.items()},
        "FAFB": len(hv),
        "sixFold": crossvalidation(hv, xyz),
        "buchner": dict(
            n=len(buch),
            excluded=[2, -10],
            translations=shifts,
            matched=int(exact.sum()),
            difference=dist(error(heldout, origin)),
            frameControl=frame_control(heldout, origin),
            alternativeShifts=[
                dist(error(interpolate(hv + t[:2], xyz, buch)[0], origin))
                for t in shifts[1:]
            ],
            flipped=dist(error(wrong, origin)),
        ),
        "sides": {},
    }
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(["side", "hex1", "hex2", "direct", "azimuth", "elevation"])
    with (output / "columns.csv").open() as src:
        rows = list(csv.DictReader(src))
    for side in "LR":
        cells = [r for r in rows if r["instance"][-1] == side and r["hex1"]]
        cols = np.unique([(int(t["hex1"]), int(t["hex2"])) for t in cells], axis=0)
        physical = cols @ np.array([[-1, 1], [1, 1]])
        inside = interior(physical)
        rank = translation(hv, physical[inside])
        backup = translation(hv * [-1, 1], physical[inside])
        uv = hv + rank[0][:2]
        model, direct = interpolate(uv, xyz, physical)
        other, _ = interpolate(hv + rank[1][:2], xyz, physical)
        summary = dict(
            loci=len(cols),
            interior=int(inside.sum()),
            translations=rank,
            flipped=backup,
            direct=int(direct.sum()),
            extrapolated=int((~direct).sum()),
            alternateShift=dist(error(model, other)),
        )
        old = direction(
            np.c_[75 + 5 * (physical[:, 0] - 1), 2.5 * (physical[:, 1] - 37)]
        )
        summary["legacyDifference"] = dist(error(model, old))
        rows_by_col = dict(zip(map(tuple, cols), np.arange(len(cols))))
        dra = sorted(
            set(
                rows_by_col[int(v["hex1"]), int(v["hex2"])]
                for v in cells
                if v["instance"][:3] in ("R7d", "R8d")
            )
        )
        sign = 1 if side == "L" else -1
        a = angles(model * [1, sign, 1])
        summary["rimElevation"] = dist(a[dra, 1])
        summary["range"] = [a.min(0).round(5).tolist(), a.max(0).round(5).tolist()]
        summary["overlap"] = int(np.sum(model[:, 1] < 0))
        summary["medianAbsoluteElevation"] = round(float(np.median(abs(a[:, 1]))), 4)
        assert np.allclose(direction(a), model * [1, sign, 1])
        for (x, y), d, (az, el) in zip(cols, direct, a):
            w.writerow([side, x, y, int(d), f"{az:.6f}", f"{el:.6f}"])
        report["sides"][side] = summary
    write("axes.csv", buf.getvalue())
    write("axes.json", report)
    print(report["sixFold"], report["buchner"], flush=True)
    for side, s in report["sides"].items():
        print(side, s, flush=True)


if __name__ == "__main__":
    build()
