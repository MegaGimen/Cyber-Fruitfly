"""Open-loop apparatus to measure wingbeat contamination of the haltere readout.
No orientation feedback. Vary beat frequency and imposed stroke asymmetry.
"""
import math
import numpy as np
import mujoco as mj
from closed_loop import Body, CYCLE, ROOT
from balance import CF, SF, PERIOD, REF, FRAME, Balance
import csv
from collections import deque


def run(hz, asym, strength, original):
    b = Body([])
    m, d = b.m, b.d
    if original:
        # Recreate the calibration before the folded joint reference was
        # transformed. This isolated preparation starts far from the floor.
        m.qpos_spring[b.idx] = np.tile([1.5, 0.7, -1.0], 2)
    # Only this isolated calibration begins in mid-air.
    d.qpos[2] = 1.5
    phi = REF
    d.qpos[3:7] = [math.cos(phi / 2), 0.0, -math.sin(phi / 2), 0.0]
    d.qpos[b.idx] = np.tile(CYCLE[0] - [0.0, 0.0, FRAME], 2)
    mj.mj_forward(m, d)
    wi = [int(m.joint("wing_yaw_" + x).dofadr[0]) for x in ("left", "right")]
    dt = m.opt.timestep
    n = round(1 / (PERIOD * hz))
    hist = deque(maxlen=n)
    out = []
    for k in range(round(8 / (dt * hz))):
        phase = (k * dt * hz) % 1.0
        if k % 5 == 0:
            a = b.halteres.sense()
            _, r = b.balance.gyro.read(a, hz)
            L, R = [abs(d.qvel[i]) for i in wi]
            hist.append([CF * d.qvel[3] - SF * d.qvel[5], L - R, SF * d.qvel[3] + CF * d.qvel[5]])
            if k * dt * hz >= 3:
                actual, wing, yaw = np.mean(hist, axis=0)
                out.append([r - actual, wing, b.balance.gyro.spin - yaw])
        phase = ((k + 1) * dt * hz) % 1.0
        i = int(phase * len(CYCLE))
        y, u, p = CYCLE[i] + (CYCLE[(i + 1) % len(CYCLE)] - CYCLE[i]) * (phase * len(CYCLE) - i)
        b.halteres.excite(2 * math.pi * phase, hz, 1.0)
        p -= FRAME
        d.ctrl[b.acts] = np.clip(
            [0.22 + (y - 0.3) * (strength + asym), u, p, 0.22 + (y - 0.3) * (strength - asym), u, p]
            - d.qpos[b.idx],
            -1.0,
            1.0,
        )
        mj.mj_step(m, d)
    return np.mean(out, axis=0)


def calibrate(original):
    rows = []
    for test in (False, True):
        for hz in [202, 216] if test else [195, 210, 220]:
            for asym in [-0.075, -0.035, 0.035, 0.075] if test else [-0.09, -0.06, -0.02, 0.02, 0.06, 0.09]:
                for stroke in [1.03, 1.09] if test else [1.06]:
                    err, wing, yaw = run(hz, asym, stroke, original)
                    rows.append(
                        dict(test=test, hz=hz, asym=asym, stroke=stroke, error=err, wing=wing, yaw=yaw)
                    )
        selected = [r for r in rows if r["test"] == test]
        x = np.array([r["wing"] for r in selected])
        y = np.array([r["error"] for r in selected])
        s = np.array([r["yaw"] for r in selected])
        if not test:
            if original:
                gain = -(x @ y) / (x @ x)
                ygain = -(x @ s) / (x @ x)
                assert abs(gain - Balance().wgain) < 0.00000051
                assert abs(ygain - Balance().spinGain) < 0.00000051
            else:
                gain = Balance().wgain
                ygain = Balance().spinGain
        print(
            "test",
            test,
            "yaw gain",
            ygain,
            "before",
            np.mean(s * s) ** 0.5,
            "after",
            np.mean((s + ygain * x) ** 2) ** 0.5,
        )
        for r in selected:
            r["remaining"] = r["error"] + r["wing"] * gain
            r["yresid"] = r["yaw"] + r["wing"] * ygain
        print(
            "test",
            test,
            "gain",
            gain,
            "RMS",
            np.mean(y * y) ** 0.5,
            "corrected",
            np.mean((y + gain * x) ** 2) ** 0.5,
            flush=True,
        )
    path = "before-fold.csv" if original else "calibration.csv"
    with (ROOT / "results/balance" / path).open("w") as f:
        tab = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator="\n")
        tab.writeheader()
        tab.writerows(rows)


if __name__ == "__main__":
    calibrate(True)
    calibrate(False)
