"""Anatomical fields on measured optical axes. No target, sex or behavioural labels."""
import csv, io, hashlib, json, sys
from collections import Counter
import numpy as np
from scipy.sparse import csr_matrix
from optic_source import Cells, cache, root, output, read, write, sheet
from optic_flow import Pathways, STEMS, chart, strength
from optic_axes import direction, angles, dist, error

WIDTH = (7.70, 9.47)  # Juusola et al., Fig.7 supplements 1,2, R1-R6 FWHM.
SIGMA = 2 * np.sqrt(2 * np.log(2))


def field_axes(side):
    with (output / "axes.csv").open() as fp:
        r = [v for v in csv.DictReader(fp) if v["side"] == side]
    return (
        np.array([(int(v["hex1"]), int(v["hex2"])) for v in r]),
        np.array([(float(v["azimuth"]), float(v["elevation"])) for v in r]),
        np.array([int(v["direct"]) for v in r]),
    )


def trace(f, key, limit=10, batch=16):
    # Reverse multiplication is for sparse path summation. It performs no
    # parameter updates and never uses a target trajectory, reward or gradient.
    target = f.groups[key]
    ptr = np.arange(len(target) + 1, dtype=np.int32)
    src = csr_matrix((np.ones(len(target)), target, ptr), shape=(len(target), f.n))
    unsigned = np.zeros((len(target), len(f.start)))
    signed = np.zeros_like(unsigned)
    profile = np.zeros((limit, len(target), len(STEMS), 2))
    starts = [f.types[f.start] == name for name in STEMS]
    for j in range(0, len(target), batch):
        s = slice(j, j + batch)
        v = u = src[s]
        for step in range(limit):
            u = u @ f.M
            v = v @ f.M
            v.data *= f.sign[v.indices]
            if not u.nnz:
                break
            p = u[:, f.start].toarray()
            q = v[:, f.start].toarray()
            unsigned[s] += p
            signed[s] += q
            for k, cols in enumerate(starts):
                profile[step, s, k, 0] = p[:, cols].sum(axis=1)
                profile[step, s, k, 1] = q[:, cols].sum(axis=1)
    assert (np.abs(signed) <= unsigned + 1e-13).all()
    return unsigned, signed, profile


def normalize(x):
    return x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-14)


def sizes(weight, xyz):
    # Sample a spherical point-spread function at column centres, then count
    # the width of the peak along horizontal/vertical great circles, with
    # interpolation at half maximum. Includes all broad tails and inhibition-
    # independent afferent weights. This is not the calcium RF in a living fly.
    assert np.all(weight >= 0) and weight.sum(1).min() > 0
    D = np.rad2deg(np.arccos(np.clip(xyz @ xyz.T, -1, 1)))
    blurred = weight @ np.exp(-0.5 * (D / (WIDTH[0] / SIGMA)) ** 2)
    peaki = blurred.argmax(axis=1)
    peaks = xyz[peaki]
    center = normalize((blurred**2) @ xyz)
    res = {}
    hor = normalize(np.cross([0.0, 0.0, 1.0], peaks))
    vert = np.cross(peaks, hor)
    for width in WIDTH:
        for label, axis in [("az", hor), ("el", vert)]:
            widths = []
            for i, (u, v) in enumerate(zip(peaks, axis)):
                # Exact angular convolution of a Gaussian aperture evaluated on the
                # unmodified field at 0.25 degree resolution.
                dt = 0.25
                phase = np.deg2rad(np.arange(-45, 45.001, dt))
                # Limit only this profile check to lobes whose integrated contribution
                # exceeds 1e-10 of the unblurred peak.
                use = weight[i] > weight[i].max() * 1e-10
                ux = xyz[use] @ u
                vx = xyz[use] @ v
                query = np.cos(phase)[:, None] * ux + np.sin(phase)[:, None] * vx
                theta = np.rad2deg(np.arccos(np.clip(query, -1, 1)))
                val = np.exp(-0.5 * (theta / (width / SIGMA)) ** 2) @ weight[i, use]
                j = int(val.argmax())
                level = 0.5 * val[j]
                halves = []
                for row in [val[j:], val[: j + 1][::-1]]:
                    below = np.flatnonzero(row < level)
                    if not len(below):
                        halves.append(float("nan"))
                        continue
                    a = below[0]
                    halves.append((a - (level - row[a]) / (row[a - 1] - row[a])) * dt)
                widths.append(sum(halves))
            res[f"{label}_{width}"] = np.array(widths)
    return peaki, center, res


def aggregate(f, key, unsigned, signed, variant=""):
    target = f.groups[key]
    hexes, ax, direct = field_axes(f.side)
    loc = dict(zip(map(tuple, hexes), range(len(hexes))))
    ii = np.flatnonzero(f.valid)
    cols = np.array([loc[f.columns[j]] for j in ii])
    merge = csr_matrix((np.ones(len(ii)), (ii, cols)), shape=(len(f.start), len(hexes)))
    layers = f.types[f.start]
    whole = unsigned @ merge
    mapped = np.array(
        [signed[:, layers == name] @ merge[layers == name] for name in STEMS]
    )
    addressed = np.array(
        [unsigned[:, layers == name] @ merge[layers == name] for name in STEMS]
    )
    # Actual R1-R6 contact route. Group per-receptor optical input only after
    # multiplying by the true number of contacts in each R->L connection.
    kx = {i: j for j, i in enumerate(f.start)}
    row, col, val = zip(
        *[(kx[i], loc[f.cols[k]], f.c.sign[k] * n / den) for k, i, n, den in f.outer]
    )
    R = csr_matrix((val, (row, col)), shape=merge.shape)
    traced = np.array(
        [signed[:, layers == name] @ R[layers == name] for name in STEMS[:3]]
    )
    assert np.allclose(whole, addressed.sum(0), atol=1e-13)
    canonical = f.gids[target]
    fingerprint = hashlib.sha256(
        b"".join(z.astype("<f4").tobytes() for z in (mapped, addressed, traced))
    ).hexdigest()
    np.savez(
        cache / (key + "_" + f.side + variant + ".npz"),
        cells=canonical,
        body=f.bodies[target],
        hexes=hexes,
        axes=ax,
        direct=direct,
        L=mapped,
        U=addressed,
        R=traced,
    )
    return dict(
        ids=canonical,
        body=f.bodies[target],
        hex=hexes,
        axes=ax,
        direct=direct,
        all=whole,
        U=addressed,
        L=mapped,
        R=traced,
        digest=fingerprint,
    )


def test_chart(f, raw, q):
    params, ref = chart()
    ids = np.flatnonzero(q["body"] == 21065)
    assert len(ids) == 1
    i = ids[0]
    grid = q["hex"] @ np.array([[-1, 1], [1, 1]])
    coords = {tuple(x): j for j, x in enumerate(grid)}
    j = np.array([coords[(a, b)] for a, b, _ in ref])
    assert len(set(j)) == len(grid)
    rel = ref[:, 2]

    def check(y):
        x = y[j]
        return dict(
            correlation=round(float(np.corrcoef(x, rel)[0, 1]), 9),
            best=grid[y.argmax()].tolist(),
            mirroredCorrelation=round(
                float(
                    np.corrcoef(
                        [
                            y[coords.get((-a, b), -1)] if (-a, b) in coords else 0
                            for a, b, _ in ref
                        ],
                        rel,
                    )[0, 1]
                ),
                9,
            ),
            total=round(float(y.sum()), 9),
            peak=round(float(y.max()), 9),
        )

    median = np.array(
        [np.median(raw[:, f.types[f.start] == name].sum(1)) for name in STEMS]
    )
    return dict(
        body=21065,
        n=len(grid),
        referencePeak=ref[rel.argmax(), :2].tolist(),
        referenceMass=round(float(rel.sum()), 9),
        referenceChannels=np.round(list(params.values()), 8).tolist(),
        localChannels=(median / median.sum()).round(8).tolist(),
        all=check(q["all"][i]),
        lamina=check(q["U"][:3, i].sum(0)),
    )


def apply(c, side, den):
    f = Pathways(c, side, den)
    raw, signed, steps = trace(f, "LC10a")
    ref = read("flow.json")["sides"][side]["graph"]
    assert f.summary["sha256"] == ref["sha256"]
    assert np.allclose(
        steps[:, :, :, 0].sum(axis=(1, 2)), ref["LC10aPathMass"], rtol=1e-9, atol=1e-10
    )
    print(side, "path sums complete", len(raw), flush=True)
    q = aggregate(f, "LC10a", raw, signed)
    check = test_chart(f, raw, q) if side == "R" else None
    out = dict(fingerprint=q["digest"], n=len(raw), chart=check)
    out["paths"] = np.round(steps.sum(axis=1), 10).tolist()
    out["massMapped"] = dist(q["all"].sum(axis=1) / raw.sum(axis=1))
    out["peakOnMeasuredAxes"] = None
    del f
    return q, out


def fields(q, out, old, w):
    xyz = direction(q["axes"])
    peaki, centers, size = sizes(q["all"], xyz)
    azel = angles(centers)
    out["peakOnMeasuredAxes"] = int(q["direct"][peaki].sum())
    out["legacyCenterDifference"] = dist(
        error(centers, direction(np.asarray([old[i] for i in q["ids"]])))
    )
    out["width"] = {}
    for key, v in size.items():
        good = v[np.isfinite(v)]
        out["width"][key] = {**dist(good), "unresolved": len(v) - len(good)}
    for i in range(len(peaki)):
        w.writerow(
            [
                q["ids"][i],
                q["body"][i],
                *q["hex"][peaki[i]],
                *azel[i].round(6),
                *[round(v[i], 5) if np.isfinite(v[i]) else "" for v in size.values()],
            ]
        )
    print(out["chart"], out["width"], flush=True)


def build():
    ref = next(q for q in sheet("3.xlsx", "RF size") if q[0] == "LC10a")
    record = dict(
        apertureDegrees=list(WIDTH), reportedWidth=list(ref[1:3]), study=ref[6]
    )
    oldangles = json.loads((root / "motor/retina.json").read_text())["lc"]
    gids = json.loads((root / "motor/projections.json").read_text())["groups"]["lc"]
    old = {i: r[:2] for i, r in zip(gids, oldangles)}
    c = Cells()
    den = strength(c)
    data = io.StringIO()
    w = csv.writer(data, lineterminator="\n")
    w.writerow(
        [
            "index",
            "bodyId",
            "peak1",
            "peak2",
            "az",
            "el",
            "brightH",
            "brightV",
            "dimH",
            "dimV",
        ]
    )
    seen = []
    for side in "RL":
        q, r = apply(c, side, den)
        fields(q, r, old, w)
        record[side] = r
        seen.extend(q["ids"])
        del q
    assert sorted(gids) == sorted(seen)
    write("fields.csv", data.getvalue())
    write("fields.json", record)


if __name__ == "__main__":
    build()
