"""Quasi-static versus articulated transfer of foreleg support to the head.
The solver sees neither target positions nor neural challenge outcomes.
"""
from pathlib import Path
import math, sys, hashlib, json
import numpy as np
import mujoco as mj

root = Path(__file__).resolve().parents[1]
source = root / "fly-brain/public/body/fly_physics.xml"
geometry = json.loads((root / "labella/geometry.json").read_text())
floor = '<geom name="floor" type="plane" size="3 3 .1" friction="1" solref=".0002 1" rgba=".45 .48 .51 1"/>'
m = mj.MjModel.from_xml_string(
    source.read_text().replace("<worldbody>", "<worldbody>" + floor)
)
assert m.nq == 109 and abs(m.opt.timestep - 0.0001) < 1e-12
d = mj.MjData(m)
d.qpos[2] = 0.132
mj.mj_forward(m, d)
mj.mj_step(m, d, nstep=1400)
pos = d.qpos.copy()
vel = d.qvel.copy()
commands = ["head", "rostrum", "haustellum", "labrum_left", "labrum_right"]


def joint(name):
    return float(d.joint(name).qpos[0])


def minimum(item):
    b = d.body(item["name"])
    p = np.array(item["points"])
    return float(min(p @ b.xmat.reshape(3, 3)[2]) + b.xpos[2] * 10)


def measured():
    root = d.body("thorax")
    return np.array(
        [
            10 * root.xpos[2],
            math.asin(-root.xmat[6]),
            10 * d.body("head").xpos[2],
            10 * d.body("rostrum").xpos[2],
            10 * d.body("haustellum").xpos[2],
            *[minimum(t) for t in geometry["ends"]],
            *[joint(k) for k in commands],
        ]
    )


def response(state, bend):
    # Match the existing head, rostrum, haustellum and labellar
    # actuators in native_fly/closed_loop.py. No clamp on the root.
    opening, hinge, left, right = state
    mj.mj_resetData(m, d)
    d.qpos[:] = pos
    d.qvel[:] = vel
    for k, v in zip(
        commands,
        [-0.5 * opening, -1.24 * opening, -1.59 * hinge, 0.9 * left, 0.9 * right],
    ):
        d.actuator(k).ctrl[0] = v
    for label in ("left", "right"):
        for k in ("coxa", "tibia"):
            d.actuator(k + "_T1_" + label).ctrl[0] = 0.25 * hinge * bend
    mj.mj_step(m, d, nstep=1500)
    a = measured()
    mj.mj_step(m, d, nstep=500)
    b = measured()
    assert np.isfinite(b).all() and all(v.number == 0 for v in d.warning)
    return dict(
        state=state, bend=bend, at150=a.round(10).tolist(), at200=b.round(10).tolist()
    )


def save(p, report):
    s = (
        json.dumps(report, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
        + "\n"
    )
    if "--check" in sys.argv:
        assert p.read_text() == s
    else:
        p.write_text(s)


def curve(z):
    a, b = [np.array(r["at200"]) for r in z]
    return np.r_[(b - a)[:2], b[7:]]


def main():
    vals = []
    for i in range(21):
        t = i / 20
        # Include both sides deployed to the same, known actuator fraction.
        z = [response([t] * 4, k) for k in [0, 1]]
        vals.append(z)
        print(i, *curve(z)[:2], min(z[1]["at200"][5:7]), flush=True)
    off = []
    for state in [
        [0.25, 0.1, 0, 0],
        [0.55, 0.35, 0.2, 0],
        [0.72, 0.6, 0.15, 0.35],
        [0.9, 0.7, 0.4, 0.4],
        [1, 0.8, 0, 0.9],
        [1, 1, 0, 0],
    ]:
        off.append([response(state, b) for b in [0, 1]])
    train = np.array([curve(v) for v in vals[::2]])
    assert np.allclose(train[0, :2], 0)
    test = np.array([curve(v) for v in vals[1::2]])
    error = np.abs((train[:-1] + train[1:]) / 2 - test)
    mixed = []
    for z in off:
        A, B, C, D = z[0]["state"]
        pred = [
            np.interp(c, np.linspace(0, 1, 11), train[:, j])
            for j, c in enumerate([B, B, A, A, B, C, D])
        ]
        mixed.append((np.array(pred) - curve(z)).tolist())
    summary = dict(
        holdoutMax=error.max(axis=0).round(10).tolist(),
        holdoutMean=error.mean(axis=0).round(10).tolist(),
        mixedMax=np.abs(mixed).max(axis=0).round(10).tolist(),
    )
    print(summary)
    save(
        root / "results/unified/labella/mechanics.json",
        dict(
            mujoco=mj.__version__,
            sha256=hashlib.sha256(source.read_bytes()).hexdigest(),
            columns=[
                "rootMM",
                "pitchRad",
                "headMM",
                "baseMM",
                "secondMM",
                "tipLMM",
                "tipRMM",
                *commands,
            ],
            samples=vals,
            offAxis=off,
            errors=summary,
        ),
    )
    save(
        root / "labella/body.json",
        dict(columns=["lowerMM", "pitchRad", *commands], rows=train.round(10).tolist()),
    )


if __name__ == "__main__":
    main()
