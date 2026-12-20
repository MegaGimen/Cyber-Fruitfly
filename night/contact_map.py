"""Estimate wing strike impulses from high-speed articulated flight recordings.
This is a kinematic reduction and not measured Drosophila impact dynamics.
"""
from pathlib import Path
import hashlib, csv, sys, gzip, json, os
import numpy as np
import mujoco as mj

here = Path(__file__).resolve().parent
root = here.parent
body = json.load(gzip.open(root / "docs/lab/body.gz"))
m = mj.MjModel.from_xml_string(body["xml"])
d = mj.MjData(m)
for name, vals in body["override"].items():
    getattr(m, name)[:] = np.reshape(vals, getattr(m, name).shape)
wing = np.array([m.body("wing_" + k).id for k in ("left", "right")])
shell = [
    i
    for i in body["wingIds"]
    if m.geom_contype[i] and int(m.geom_type[i]) == int(mj.mjtGeom.mjGEOM_ELLIPSOID)
]
assert len(shell) == 4 and np.array_equal(m.geom_bodyid[shell], np.repeat(wing, 2))
mass = m.body_mass * 1000  # g to mg
I0 = m.body_inertia * 1e5  # g cm² to mg mm²
thorax = body["bodyID"]
angles = np.arange(24) * 2 * np.pi / 24
N = np.vstack(
    [
        np.c_[np.cos(angles), np.sin(angles), np.zeros(len(angles))],
        np.array([[0, 0, 1.0]]),
    ]
)
D = np.arange(12, 73) * 0.05
dt = 0.0005


def checksum(file):
    with file.open("rb") as fp:
        return hashlib.file_digest(fp, "sha256").hexdigest()


def blocks(source, trace, step):
    # Reconstruct only the requested motion segments one coordinate at a time.
    # The high-resolution archive contains modular binary differences.
    records = []
    hz = []
    ticks = []
    with trace.open() as stream:
        for i, s in enumerate(csv.DictReader(stream)):
            if int(s["tick"]) != i + 1:
                raise ValueError("offset")
            if i % step == 0 and float(s["airborne"]) and float(s["stroke"]) >= 0.85:
                records.append([float(s["q" + str(j)]) for j in range(m.nq)])
                hz.append(float(s["wingHz"]))
                ticks.append(i)
    count = (i + 1) * 20
    ix = np.array(ticks)[:, None] * 20 + np.arange(20)[None, :]
    vals = np.empty((len(ticks), 20, m.nq), dtype=np.float32)
    with gzip.open(source) as f:
        for j in range(m.nq):
            plane = np.frombuffer(f.read(count * 4), dtype=np.uint8).reshape(4, count)
            words = np.ascontiguousarray(plane.T).view("<u4").reshape(-1)
            words = np.cumsum(words, dtype=np.uint32).view("<f4")
            vals[:, :, j] = words[ix]
        assert not f.read(1)
    assert np.isfinite(vals).all()
    gap = float(np.abs(vals[:, -1] - np.asarray(records)).max())
    assert gap < 1e-4, gap
    return vals, float(np.mean(hz)), gap


def support(poses):
    # Normal support function of each membrane/leading edge ellipsoid.
    # Compute all orientations in the rigid thorax frame, excluding gross motion.
    n = len(poses)
    lead = np.empty((n, 4, 3))
    transform = np.empty((n, 4, 3, 3))
    hinge = np.empty((n, 2, 3))
    inertia = np.empty((n, 2, 3, 3))
    rotations = np.empty((n, 2, 3, 3))
    yaw = np.empty(n)
    for j, q in enumerate(poses):
        d.qpos[:] = q
        mj.mj_kinematics(m, d)
        a = d.xmat[thorax].reshape(3, 3)
        origin = d.xpos[thorax]
        lead[j] = 10 * (d.geom_xpos[shell] - origin) @ a
        transform[j] = (a.T @ d.geom_xmat[shell].reshape(4, 3, 3)) * (
            10 * m.geom_size[shell, None, :]
        )
        hinge[j] = 10 * (d.xpos[wing] - origin) @ a
        rot = a.T @ d.ximat.reshape(m.nbody, 3, 3)
        rotations[j] = rot[wing]
        position = 10 * (d.xipos - origin) @ a
        yaw[j] = np.sum(
            mass * np.sum(position[:, :2] ** 2, axis=1)
            + np.sum(I0 * rot[:, 2] ** 2, axis=1)
        )
        moment = (rot[wing] * I0[wing, None, :]) @ rot[wing].transpose(0, 2, 1)
        vec = position[wing] - hinge[j]
        inertia[j] = moment + mass[wing, None, None] * (
            np.eye(3) * np.sum(vec**2, axis=1)[:, None, None]
            - vec[:, :, None] * vec[:, None, :]
        )
    assert np.allclose(np.linalg.det(rotations), 1, atol=0.00001)
    inv = np.linalg.inv(inertia)
    radii = transform @ transform.transpose(0, 1, 3, 2)
    support = np.einsum("naij,kj->naki", radii, N)
    span = np.sqrt(np.maximum(1e-15, np.einsum("naki,ki->nak", support, N)))
    position = lead[:, :, None, :] + support / span[:, :, :, None]
    height = lead @ N.T + span
    winner = height.reshape(n, 2, 2, len(N)).argmax(axis=2)
    ix = 2 * np.arange(2)[None, :, None] + winner
    which = (np.arange(n)[:, None, None], ix, np.arange(len(N)))
    points = position[which]
    depth = height[which]
    lever = np.cross(points - hinge[:, :, None, :], N)
    torque = np.cross(points, N)[..., 2]
    # Perfectly inelastic frictionless point contact with an ideal hinge.
    # Include translation and body yaw in the inverse contact mass. Unknown
    # stiffness, restitution and drag during impact are not fitted here.
    compliance = np.einsum("nwki,nwij,nwkj->nwk", lever, inv, lever)
    meff = 1 / (1 / mass.sum() + torque**2 / yaw[:, None, None] + compliance)
    # Angular speed from the relative orientation of two successive samples.
    omega = np.zeros((n - 1, 2, 3))
    for i in range(3):
        omega += np.cross(rotations[:-1, :, :, i], rotations[1:, :, :, i]) * 0.5
    sin = np.linalg.norm(omega, axis=-1)
    cos = (np.sum(rotations[:-1] * rotations[1:], axis=(2, 3)) - 1) * 0.5
    omega *= (np.arctan2(sin, cos) / (dt * np.maximum(sin, 1e-12)))[:, :, None]
    energy = 0.5 * np.einsum("nwi,nwij,nwj->nw", omega, inertia[1:], omega)
    return depth, torque, meff, yaw, energy, lever, inv, omega


def process(file, trace, step):
    capture = root / "docs/recordings" / (file + ".bin")
    poses, hz, gap = blocks(
        capture, root / "results/world" / (trace + "-tdt.csv"), step
    )
    total = 0
    energy = 0.0
    sumI = 0.0
    result = np.zeros((len(N), len(D), 5))
    for start in range(0, len(poses), 10):
        q = poses[start : start + 10].reshape(-1, m.nq)
        dep, tau, meff, Iz, K, lever, inv, omega = support(q)
        keep = np.arange(1, len(q)) % 20 != 0
        before, after = dep[:-1][keep], dep[1:][keep]
        vel = (after - before) / dt
        if "--endpoint" not in sys.argv:
            # Interpolate the lever at the actual plane intersection. Otherwise
            # finite displacement and a final near-zero moment arm can imply an
            # impulse costing more energy than the moving wing initially had.
            for j, normal in enumerate(N):
                lo = np.searchsorted(D, before[:, :, j], side="right")
                hi = np.searchsorted(D, after[:, :, j], side="right")
                count = np.maximum(0, hi - lo)
                i, k = np.nonzero(count)
                if not len(i):
                    continue
                base = np.repeat(np.cumsum(count[i, k]) - count[i, k], count[i, k])
                cols = np.repeat(lo[i, k], count[i, k]) + np.arange(len(base)) - base
                times = np.flatnonzero(keep)[np.repeat(i, count[i, k])]
                side = np.repeat(k, count[i, k])
                x = dep[times, side, j]
                fraction = (D[cols] - x) / (dep[times + 1, side, j] - x)

                def at(a):
                    u = a[times, side, j]
                    v = a[times + 1, side, j]
                    factor = fraction if u.ndim == 1 else fraction[:, None]
                    return u + (v - u) * factor

                L = at(lever)
                T = at(tau)
                rot = omega[times, side]
                speed = np.maximum(0, np.sum(L * rot, axis=1))
                inert = Iz[times + 1]
                eff = 1 / (
                    1 / mass.sum()
                    + T * T / inert
                    + np.einsum("ni,nij,nj->n", L, inv[times + 1, side], L)
                )
                J = eff * speed
                aa = -T * J / inert
                transferred = 0.5 * J * speed
                assert np.all(transferred <= K[times, side] + 1e-4)
                for column, b in enumerate(
                    [speed > 0, J / mass.sum(), aa, transferred, np.abs(aa)]
                ):
                    result[j, :, column] += np.bincount(
                        cols, weights=b, minlength=len(D)
                    )
            total += keep.sum()
            sumI += Iz[1:][keep].sum()
            energy += K[keep].sum()
            continue
        lo = np.searchsorted(D, before, side="right")
        hi = np.searchsorted(D, after, side="right")
        J = meff[1:][keep] * np.maximum(vel, 0)
        angular = -tau[1:][keep] * J / Iz[1:][keep, None, None]
        for j in range(len(N)):
            valid = hi[:, :, j] > lo[:, :, j]
            for i, w in enumerate(
                (
                    np.ones_like(J),
                    J / mass.sum(),
                    angular,
                    0.5 * J * vel,
                    np.abs(angular),
                )
            ):
                values = w[:, :, j][valid]
                begin = np.bincount(
                    lo[:, :, j][valid], weights=values, minlength=len(D) + 1
                )
                end = np.bincount(
                    hi[:, :, j][valid], weights=values, minlength=len(D) + 1
                )
                result[j, :, i] += np.cumsum(begin - end)[:-1]
        total += keep.sum()
        sumI += Iz[1:][keep].sum()
        energy += K[keep].sum()
    result /= total * dt
    result[:, :, 3] /= energy / total * hz
    assert np.isfinite(result).all() and np.min(result[:, :, :2]) >= -1e-6
    print(
        file,
        len(poses),
        total,
        hz,
        gap,
        mass.sum(),
        sumI / total,
        energy / total,
        flush=True,
    )
    print("max columns", result.max(axis=(0, 1)), flush=True)
    return dict(
        source=file,
        sha=checksum(capture),
        stride=step,
        blocks=len(poses),
        intervals=int(total),
        referenceHz=hz,
        agreement=gap,
        yawInertia=sumI / total,
        wingEnergy=energy / total,
        values=result.round(6).tolist(),
    )


x = process("hall-long", "hall-long", 8)
y = process("tdt-flight", "scene-4", 1)
out = dict(
    dt=dt,
    massMG=mass.sum(),
    wingsMG=mass[wing].tolist(),
    directions=N.round(8).tolist(),
    distanceMM=D.round(4).tolist(),
    columns=["strikesPerSec", "normalAccel", "yawAccel", "lossFraction", "absoluteYaw"],
    train=x,
    validation=y,
)
dst = (
    (root / "results/night/impulse-endpoint.json")
    if "--endpoint" in sys.argv
    else here / "impulse.json"
)
if "--check" in sys.argv:
    value = json.loads(dst.read_text())
    for k in ("train", "validation"):
        assert (
            value[k]["sha"] == out[k]["sha"]
            and value[k]["intervals"] == out[k]["intervals"]
        )
        np.testing.assert_allclose(
            out[k]["values"], value[k]["values"], atol=2e-5, rtol=1e-6
        )
else:
    dst.write_text(json.dumps(out, separators=(",", ":"), allow_nan=False) + "\n")
