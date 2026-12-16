"""A CPU MuJoCo transfer test. All coordinates and muscle forces evolve freely.
The actuator loop has no root control. Test probes may apply an external pulse.
"""

import argparse, math, subprocess, json, gzip, struct
import numpy as np
import mujoco as mj
from aero import Air, CYCLE, ROOT, PUBLIC
from scipy.spatial.transform import Rotation
from cord import LEGS
from balance import Eyes, Balance, FRAME
from haltere import Halteres, H_MOTORS

HERE = ROOT / "native_fly"
OUT = ROOT / "results/motor"


class Model:
    def __init__(self, cuts, seed, scene):
        self.node = subprocess.Popen(
            ["node", str(HERE / "closed_loop.mjs")],
            text=True,
            bufsize=1,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            cwd=ROOT,
        )
        self.node.stdin.write(json.dumps(dict(start=dict(scene=scene, seed=seed, cuts=cuts))) + "\n")

    def step(self, record):
        self.node.stdin.write(json.dumps(record, allow_nan=False) + "\n")
        return json.loads(self.node.stdout.readline())

    def close(self):
        self.node.stdin.close()
        if self.node.wait(timeout=15):
            raise RuntimeError("Neural integration failed")


class Body(Air):
    def __init__(self, cuts):
        super().__init__(air="noAir" not in cuts, ground=True, actuators=H_MOTORS)
        self.cuts = cuts
        m, d = self.m, self.d
        # Constant hinge-axis change (FlyBody stroke-plane convention).
        # Rotating all three axes preserves the resting mesh and inertia.
        c, s = math.cos(-FRAME), math.sin(-FRAME)
        rotation = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
        for sd in ("left", "right"):
            for k in ("yaw", "roll", "pitch"):
                hinge = m.joint("wing_" + k + "_" + sd)
                hinge.axis[:] = rotation @ hinge.axis
        # Transform the passive folded configuration along with the axes.
        # Wing order is local Z, X, Y. Only the yaw limit binds (about 0.86°).
        base = Rotation.from_matrix(rotation)
        for sd, idx in zip(("left", "right"), (self.idx[:3], self.idx[3:])):
            rest = Rotation.from_euler("ZXY", m.qpos_spring[idx])
            transformed = (base.inv() * rest * base).as_euler("ZXY")
            limits = np.array([m.joint("wing_" + k + "_" + sd).range for k in ("yaw", "roll", "pitch")])
            m.qpos_spring[idx] = np.clip(transformed, *limits.T)
        self.halteres = Halteres(m, d)
        self.gait = g = json.loads((PUBLIC / "body/gait.json").read_text())
        rows = [
            (m.actuator(j + "_" + leg).id, g["params"][leg[:2]][j]) for leg in LEGS for j in g["joints"]
        ]
        self.legs = np.array([v[0] for v in rows])
        self.g = np.array([v[1] for v in rows]).reshape(6, -1, 5).transpose(2, 0, 1)
        self.adh = [m.actuator("adhere_claw_" + l).id for l in LEGS]
        self.feet = [d.sensor("touch_claw_" + leg).data for leg in LEGS]
        self.kick = np.array(
            [m.actuator(k + "_T2_" + side).id for side in ("left", "right") for k in ("femur", "tibia")]
        )
        self.wingIds = {i for i in range(m.ngeom) if m.geom(i).name.startswith("wing_")}
        self.thorax = d.body("thorax")
        self.previous = np.zeros(2)
        self.twitch = np.zeros(2)
        self.placed = np.zeros(6)
        self.target = np.zeros(6)
        self.head = m.actuator("head").id
        self.rostrum = m.actuator("rostrum").id
        self.haustellum = m.actuator("haustellum").id
        self.lab = [m.actuator("labrum_" + sd).id for sd in ("left", "right")]
        self.lips = [d.geom("labrum_" + sd + "_lower_collision") for sd in ("left", "right")]
        self.tarsi = [d.body("claw_" + leg) for leg in LEGS]
        self.prevLegs = np.zeros(self.legs.size)
        # FlyBody uses these passive joint angles as the retracted posture.
        addresses = [m.joint(k + "_" + leg).qposadr[0] for leg in LEGS for k in g["joints"]]
        self.retracted = m.qpos_spring[addresses].copy()
        self.fold = np.zeros(len(LEGS))
        self.support = 1.0
        self.fold_gain = 0.6
        self.stroke_gain = 1.06
        self.fold_rate = 0.02
        self.prevAdh = np.zeros(6)
        self.neutral = d.qpos[2]
        self.balance = Balance(cuts)
        self.wl, self.wr = [int(m.joint("wing_yaw_" + x).dofadr[0]) for x in ("left", "right")]
        self.eyes = Eyes(d.body("head"), self.thorax)
        self.probe = None
        self.recoil = 0.0
        self.rest = m.qpos_spring[self.idx].copy()
        self.clock = 0
        self.light = (0.0, 0.0)

    def lip(self, g):
        # Lowest point on a labellar ellipsoid, using its actual orientation.
        axes = g.xmat.reshape(3, 3)
        radii = self.m.geom(g.id).size
        axis = axes[2] * radii
        return (10 * (g.xpos - axes @ (radii * axis / np.linalg.norm(axis)))).tolist()

    def sensors(self):
        d = self.d
        h = self.thorax.xmat
        return dict(
            x=d.qpos[0] * 10,
            y=d.qpos[1] * 10,
            z=max(0.0, (d.qpos[2] - self.neutral) * 10),
            yaw=math.atan2(h[3], h[0]),
            rotation=self.balance.yaw,
            speed=math.hypot(*d.qvel[:2]) * 10,
            contact=self.placed.tolist(),
            lips=[self.lip(g) for g in self.lips],
            pads=[(g.xpos * 10).tolist() for g in self.tarsi],
        )

    def cycle(self, motor, record=None):
        m, d = self.m, self.d
        d.ctrl[self.head] = -0.5 * motor["opening"]
        d.ctrl[self.rostrum] = -1.24 * motor["opening"]
        d.ctrl[self.haustellum] = -1.59 * motor["hinge"] - 0.08 * motor["fill"]
        d.ctrl[self.lab] = 0.9 * np.array(motor["lab"])
        phase = np.array(motor["phase"])[:, None] + np.pi * self.gait["duty"] - self.gait["adhPhase"]
        stride = np.array(motor["stride"])
        off, a1, p1, a2, p2 = self.g
        amp = np.array(motor["recruit"])
        jump = np.array(motor["jump"])
        self.twitch = np.minimum(1.0, self.twitch + np.maximum(0, jump - self.previous))
        self.previous = jump
        impact = float(self.twitch.max())
        osc = a1 * np.cos(phase + p1) + a2 * np.cos(2 * phase + p2)
        osc[:, 0] *= stride
        targets = amp[:, None] * (off + osc)
        # Assumed feeding synergy: front legs flex when the haustellum
        # extends. No food coordinates or central position clamp.
        if "crouch" not in self.cuts:
            targets[:2, 0] += 0.26 * motor["hinge"]
            targets[:2, 5] += 0.24 * motor["hinge"]
        targets[2:4, 0] += 0.35 * np.array(motor["coxa"])
        target = targets.ravel()
        pads = amp * np.clip(0.57 + 1.36 * np.cos(np.array(motor["phase"])), 0, 1)
        # Use tarsal unloading, wing motion and the active landing motor pool,
        # never time or height, to modulate retraction. Actuator gains are inferred.
        liftReflex = (1.0 - self.support) * (1.0 - np.array(motor["extension"]))
        if "retract" in self.cuts:
            liftReflex.fill(0.0)
        self.placed.fill(0)
        winghits = touch = 0
        for k in range(10):
            hz, l, r = motor["wings"][k]
            avg = 0.5 * (l + r)
            # Reduced elastic preload. The thoracic envelope decays more
            # slowly than the active stroke after landing. During disengagement
            # the residual strain helps the passive hinge approach its spring
            # rest. This additional stiffness and time constant are inferred.
            self.recoil += 0.01 * (avg - self.recoil)
            recovery = 0.0 if "recoil" in self.cuts else 0.05 * max(0.0, self.recoil - 0.14)
            release = min(1.0, max(impact, avg))
            alpha = 0.1 * (k + 1)
            q = (1 - alpha) * self.prevLegs + alpha * target
            self.fold += self.fold_rate * (max(0.0, min(1.0, (avg - 0.68) * 3.2)) * liftReflex - self.fold)
            d.ctrl[self.legs] = (
                q * (1 - release) + self.retracted * np.repeat(self.fold, 7) * self.fold_gain
            )
            d.ctrl[self.adh] = ((1 - alpha) * self.prevAdh + alpha * pads) * (1 - release)
            if self.twitch.max() > 0.001:
                d.ctrl[self.kick] = np.repeat(self.twitch, 2) * [1.4, 0.65, 1.4, 0.65]
            self.twitch *= math.exp(-1 / 9.0)
            for j in range(20):
                if j % 5 == 0:
                    if self.clock % 8 == 0:
                        self.light = self.eyes.signals()
                    sensory = self.halteres.sense()
                    hinge = abs(d.qvel[self.wl]) - abs(d.qvel[self.wr])
                    shift, _, elevate, _ = self.balance.step(sensory, hz, self.light, hinge)
                    self.clock += 1
                if avg > 0.14 and hz > 0:
                    self.phase = (self.phase + hz * m.opt.timestep * len(CYCLE)) % len(CYCLE)
                    i = int(self.phase)
                    y, b, p = CYCLE[i] + (CYCLE[(i + 1) % len(CYCLE)] - CYCLE[i]) * (self.phase - i)
                    # Physical hinge limit, with a small differential feathering
                    # bias determined by the two motor outputs, not target bearing.
                    front = max(0, math.sin(2 * math.pi * self.phase / len(CYCLE)))
                    lb, rb = self.balance.tip
                    diff = 0.5 * (l - r)
                    # In a free-flight calibration at 218 Hz a unit-amplitude
                    # target gave 0.943 of the supplied wing stroke excursion.
                    # The additional common actuator gain is fitted separately
                    # across multiple seeds. It never varies across scenes.
                    stroke = min(1.13, self.stroke_gain * avg / 0.943)
                    left = stroke + self.balance.amplitude[0] + 0.12 * diff
                    right = stroke + self.balance.amplitude[1] - 0.12 * diff
                    self.target[:] = (
                        0.3 + (y - 0.3) * left + shift,
                        b - elevate,
                        p - FRAME + 0.06 * diff + lb * front,
                        0.3 + (y - 0.3) * right + shift,
                        b - elevate,
                        p - FRAME - 0.06 * diff + rb * front,
                    )
                    d.ctrl[self.acts] = np.clip(self.target - d.qpos[self.idx], -1, 1)
                else:
                    d.ctrl[self.acts] = (
                        0 if not recovery else np.clip(recovery * (self.rest - d.qpos[self.idx]), -1.0, 1.0)
                    )
                self.halteres.excite(
                    2 * math.pi * self.phase / len(CYCLE),
                    hz if avg > 0.14 else 0.0,
                    avg if avg > 0.14 else 0.0,
                )
                if self.probe is not None and j % 5 == 0:
                    self.probe(self, hz, avg)
                mj.mj_step(m, d)
                if record is not None and j % 10 == 9:
                    record.append(d.qpos.copy())
                if d.ncon:
                    for pair in d.contact.geom:
                        if pair[0] == 0:
                            touch += 1
                            winghits += int(pair[1] in self.wingIds)
            for i, s in enumerate(self.feet):
                self.placed[i] += float(s[0] > 0) * 0.1
        self.support = float(touch > 0)
        self.prevLegs[:] = target
        self.prevAdh[:] = pads
        return touch, winghits


def simulate(
    scene="loom",
    seed=42,
    cuts=(),
    duration=1.0,
    trigger=0.22,
    verbose=False,
    save=False,
    record=None,
    stroke_gain=1.06,
    setup=None,
):
    cuts = list(cuts)
    body = Body(cuts)
    body.stroke_gain = stroke_gain
    if setup:
        setup(body)
    brain = Model(cuts, seed, scene)
    d = body.d
    rows = []
    poses = []
    samples = [d.qpos.copy()] if record else None
    shadow = None
    try:
        for n in range(round(duration * 100)):
            state = body.sensors()
            if scene == "loom" and n == round(trigger * 100):
                # The only scheduled event is an external looming shadow.
                state["threat"] = [
                    state["x"] + math.cos(state["yaw"]) * 1.5,
                    state["y"] + math.sin(state["yaw"]) * 1.5,
                ]
                shadow = state["threat"]
            motor = brain.step(state)
            touch, hits = body.cycle(motor, samples)
            assert np.isfinite(d.qpos).all() and not any(w.number for w in d.warning)
            q = body.sensors()
            row = [
                (n + 1) * 0.01,
                q["x"],
                q["y"],
                q["z"],
                body.thorax.xmat[8],
                q["yaw"],
                touch,
                hits,
                *motor["signals"],
                *motor["wings"][-1],
                motor["opening"],
                motor["fill"],
                motor["eaten"],
                motor["lipZ"],
                motor["energy"],
                motor["insulin"],
                motor["crop"],
                motor["swallow"],
            ]
            rows.append(row)
            if save:
                poses.append(d.qpos.copy())
            if verbose and (n % 5 == 4 or 0.21 < n * 0.01 < 0.32):
                print(*np.round(row, 3))
    finally:
        brain.close()
    a = np.array(rows)
    free = a[:, 6] == 0
    last = np.flatnonzero(~free)
    longest = max(
        (len(x) for x in np.split(free, np.flatnonzero(free[1:] != free[:-1]) + 1) if x[0]), default=0
    )
    result = dict(
        scene=scene,
        seed=seed,
        cut="+".join(cuts) or "intact",
        strokeGain=stroke_gain,
        trigger=trigger,
        duration=duration,
        height=float(a[:, 3].max()),
        minUp=float(a[:, 4].min()),
        x=float(a[-1, 1]),
        y=float(a[-1, 2]),
        z=float(a[-1, 3]),
        opening=float(a[:, 19].max()),
        intake=float(a[-1, 21]),
        lipZ=float(a[:, 22].min()),
        energy=float(a[-1, 23]),
        insulin=float(a[-1, 24]),
        jump=float(a[:, 10].max()),
        peakPower=float(a[:, 11].max()),
        wingHits=int(a[:, 7].sum()),
        longestMs=10 * longest,
        tailMs=int(10 * (len(a) - last[-1] - 1 if len(last) else len(a))),
    )
    if record:
        info = dict(
            result=result,
            dt=0.0005,
            nq=body.m.nq,
            nframes=len(samples),
            shadow=shadow,
            signals=a.round(7).tolist(),
        )
        dest = ROOT / "docs" / "recordings"
        dest.mkdir(exist_ok=True)
        header = json.dumps(info, separators=(",", ":")).encode()
        header += b" " * (-len(header) % 4)
        data = struct.pack("<I", len(header)) + header + np.asarray(samples, dtype="<f4").tobytes()
        (dest / (record + ".bin")).write_bytes(gzip.compress(data, compresslevel=7, mtime=0))
    if save:
        OUT.mkdir(exist_ok=True, parents=True)
        np.savez_compressed(OUT / (scene + "-" + result["cut"] + ".npz"), trace=a, qpos=np.array(poses))
    return result


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("scene", choices=["loom", "odor", "point", "blank"])
    p.add_argument("--duration", type=float, default=0.8)
    p.add_argument("--trigger", type=float, default=0.22)
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--cut", action="append", dest="cuts", default=[])
    p.add_argument("--verbose", action="store_true")
    p.add_argument("--save", action="store_true")
    p.add_argument("--stroke-gain", type=float, default=1.06)
    print(json.dumps(simulate(**vars(p.parse_args()))))
