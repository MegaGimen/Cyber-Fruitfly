"""Paired free-flight perturbations. The torque is an external experimental
stimulus, never a feedback path. The unperturbed flight is used for scoring only.
"""
import argparse
import copy
import math
import json
import numpy as np
from closed_loop import Body, Model, ROOT, CYCLE
from balance import PERIOD, CF, SF
from cord import LEGS

OUT = ROOT / "results/balance"
POSE_DT = 0.0005
SAMPLES_PER_MS = round(0.001 / PERIOD)
SIGNALS = (
    "t_ms",
    "upX",
    "upY",
    "upZ",
    "leftHaltere",
    "rightHaltere",
    "leftBend",
    "rightBend",
    "pitchRate",
    "bankRate",
    "yawRate",
    "pitchMemory",
    "bankMemory",
    "b1",
    "b2",
    "tp1",
    "anteriorOffset",
    "leftAmplitude",
    "rightAmplitude",
    "leftFeather",
    "rightFeather",
    "wingFeedback",
    "lightFore",
    "lightLeft",
    "pulse",
    "wingbeat",
    "thoraxMm",
    "wingL",
    "wingR",
    "twistL",
    "twistR",
    "commandL",
    "commandR",
    "bodyAxis",
    "pitchTx",
    "rollTx",
    "featherTx",
    "legLoad",
)


def copy_body(src):
    """Fork at the same qpos, qvel, solver, delay-line and muscle state.
    The model itself is constant. Rebind all views pointing to MjData.
    """
    b = copy.copy(src)
    b.d = d = copy.copy(src.d)
    b.cuts = list(src.cuts)
    for key in ["previous", "twitch", "placed", "target", "prevLegs", "prevAdh", "fold"]:
        setattr(b, key, getattr(src, key).copy())
    b.balance = copy.deepcopy(src.balance)
    b.tarsi = [d.body("claw_" + leg) for leg in LEGS]
    b.feet = [d.sensor("touch_claw_" + leg).data for leg in LEGS]
    b.lips = [d.geom("labrum_" + sd + "_lower_collision") for sd in ("left", "right")]
    b.thorax = d.body("thorax")
    b.halteres = copy.copy(src.halteres)
    b.halteres.d = d
    b.eyes = copy.copy(src.eyes)
    b.eyes.head = d.body("head")
    return b


def torque_vector(axis, amplitude):
    # 1 g cm^2 / s^2 = 100 nN m. Positive pitch raises the nose.
    axes = dict(pitch=(0.0, -1.0, 0.0), roll=(CF, 0.0, -SF), yaw=(SF, 0.0, CF))
    return np.asarray(axes[axis]) * amplitude / 100.0


CUTS = (
    "intact",
    "haltere",
    "noFeather",
    "wingCS",
    "sky",
    "uncoupled",
    "slow",
    "CL1",
    "CL3",
    "b1",
    "b2",
    "b3",
    "i1",
    "i2",
    "i1+i2",
    "b3+i1+i2",
    "tp1",
    "shuffled",
    "attitude",
)


def intervene(b, cut):
    # Local pathway cuts, only after take-off. No manipulation of body pose.
    if cut not in CUTS:
        raise ValueError(cut)
    v = b.balance
    if cut == "intact":
        return
    if cut == "noFeather":
        v.feather = 0.0
    elif cut == "uncoupled":
        v.cross = 0.0
    elif cut == "slow":
        v.delay.extend([v.delay[0]] * 32)
    else:
        v.cut.update(cut.split("+"))
        v.build()


class Pulse:
    def __init__(self, start_ms, axis, amplitude, cut, width=3, lead=0, stop=None):
        self.samples = []
        self.start = round(start_ms * SAMPLES_PER_MS)
        self.width = round(width * SAMPLES_PER_MS)
        self.lead = round(lead * SAMPLES_PER_MS)
        self.stop = None if stop is None else round(stop * SAMPLES_PER_MS)
        self.cutAt = -self.lead
        self.vector = torque_vector(axis, amplitude)
        self.cut = cut
        self.amplitude = amplitude

    def __call__(self, b, hz, avg):
        d = b.d
        k = round(d.time / PERIOD) - self.start
        if k == self.cutAt:
            intervene(b, self.cut)
        if k == self.stop:
            b.balance.cut.clear()
            b.balance.build()
        active = 0 <= k < self.width
        # A rectangular torque pulse about a body-fixed axis, even for failed
        # trials. No dependence on measured angle or on neural activity.
        if active:
            d.qfrc_applied[3:6] = self.vector
        elif k == self.width:
            d.qfrc_applied[3:6] = 0.0
        v = b.balance
        hal = b.halteres.status
        # Scoring is isolated from the control path. Use qpos because mj_step
        # computes derived geometry before advancing the configuration.
        w, x, y, z = d.qpos[3:7]
        up = (2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y))
        axis = d.body("head").xipos - d.body("abdomen_7").xipos
        body = math.degrees(math.asin(axis[2] / np.linalg.norm(axis)))
        self.samples.append(
            [
                1000.0 * d.time,
                *up,
                *hal[:2],
                *hal[-2:],
                v.p,
                v.r,
                v.yaw,
                v.ip,
                v.ir,
                v.b1,
                v.b2,
                v.tp * sum(v.tpweights) * 0.5,
                v.pitch,
                *v.amplitude,
                *v.tip,
                v.wingSignal,
                *b.light,
                self.amplitude if active else 0.0,
                hz,
                10 * d.qpos[2],
                d.qpos[b.idx[0]],
                d.qpos[b.idx[3]],
                d.qpos[b.idx[2]],
                d.qpos[b.idx[5]],
                b.target[0],
                b.target[3],
                body,
                v.pitch,
                v.roll,
                0.5 * (v.tip[0] - v.tip[1]),
                b.support,
            ]
        )


class Flight:
    """The first 540 ms include the same visual stimulus as the main experiment."""

    def __init__(self, seed, pre=54):
        self.seed = seed
        self.prefix = []
        self.steps = pre
        self.body = b = Body([])
        brain = Model([], seed, "loom")
        try:
            for n in range(pre):
                s = b.sensors()
                if n == 22:
                    s["threat"] = [s["x"] + 1.5 * math.cos(s["yaw"]), s["y"] + 1.5 * math.sin(s["yaw"])]
                u = brain.step(s)
                self.prefix.append((s, u))
                b.cycle(u)
        finally:
            brain.close()
        self.initial = b.d.qpos.copy()
        self.phase = b.phase / len(CYCLE)

    def branch(self, axis, amplitude, cut="intact", ms=600, n=24, film=False, width=3, lead=0, stop=None):
        b = copy_body(self.body)
        images = [b.d.qpos.copy()] if film else None
        brain = Model([], self.seed, "loom")
        stim = Pulse(ms, axis, amplitude, cut, width, lead, stop)
        b.probe = stim
        contacts = []
        try:
            # Rebuild only the JS neural state from the common sensory prefix.
            # The prefix ends before the air pulse. From here on every input
            # is resampled from this branch's own freely moving body.
            for s, expected in self.prefix:
                out = brain.step(s)
                assert out == expected
            for _ in range(n):
                u = brain.step(b.sensors())
                contacts.append(b.cycle(u, images))
                assert np.isfinite(b.d.qpos).all() and not any(w.number for w in b.d.warning)
        finally:
            brain.close()
        assert np.array_equal(self.body.d.qpos, self.initial)
        trace = np.array(stim.samples)
        assert trace.shape == (40 * n, len(SIGNALS)) and np.isfinite(trace).all()
        if amplitude:
            assert np.count_nonzero(trace[:, 24]) == stim.width
        assert not b.d.qfrc_applied.any()
        return trace, np.array(contacts), images


def separation(a, b):
    # Full error of the up-vector including pitch and roll, invariant to yaw.
    c = np.sum(a[:, 1:4] * b[:, 1:4], axis=1)
    return np.degrees(np.arccos(np.clip(c, -1.0, 1.0)))


def moving(signal):
    # Approx. one wingbeat centered window. For post-hoc measurement only.
    return np.convolve(np.pad(signal, (9, 9), mode="edge"), np.ones(19) / 19.0, mode="valid")


def score(branch, sham, ms, lead=0):
    a, con, _ = branch
    ref = sham[0]
    k = round((ms - a[0, 0]) * SAMPLES_PER_MS)
    first_change = k - round(lead * SAMPLES_PER_MS)
    assert first_change > 0 and np.array_equal(a[:first_change], ref[:first_change])
    assert np.max(np.abs(a[:, 0] - ref[:, 0])) < 1e-8
    raw = separation(a, ref)
    err = moving(raw)[k:]
    end = round(140 * SAMPLES_PER_MS)
    assert end <= len(err)
    peak = np.argmax(err[: 60 * SAMPLES_PER_MS])
    angle = float(err[peak])
    limit = max(3.0, 0.1 * angle)
    hold = 15 * SAMPLES_PER_MS
    # Also expose the strict last exit. Momentary crossings can hide overshoot.
    starts = np.where(np.convolve((err[peak:end] > limit).astype(int), np.ones(hold), mode="valid") == 0)[0]
    first = (int(starts[0]) + int(peak)) / SAMPLES_PER_MS if len(starts) else None
    off = np.flatnonzero(err[:end] > limit)
    settled = (int(off[-1]) + 1) / SAMPLES_PER_MS if len(off) and off[-1] < end - hold else None
    min_up = float(a[:, 3].min())
    max_error = float(np.max(raw[k : k + end]))
    stable = min_up > 0 and not con.any()
    recovered = bool(stable and settled is not None and angle > limit)
    # Relative first 10% motor response and 40 ms half-recovery are kept
    # independently of the strict settled criterion.
    changes = abs(a - ref)[k : k + SAMPLES_PER_MS * 30, 16:21].max(axis=1)
    rise = np.flatnonzero(changes > max(0.002, 0.1 * changes.max()))
    latency = float(rise[0] / SAMPLES_PER_MS) if len(rise) else None
    return dict(
        peakDeg=angle,
        peakMs=float(peak / SAMPLES_PER_MS),
        maxRaw=max_error,
        holdMs=first,
        settleMs=settled,
        err40=float(err[40 * SAMPLES_PER_MS]),
        err100=float(err[100 * SAMPLES_PER_MS]),
        avgErr=float(np.mean(err[:end])),
        minUp=min_up,
        responseMs=latency,
        halfBy40=bool(stable and angle > 3 and err[40 * SAMPLES_PER_MS] < 0.5 * angle),
        contacts=int(con[:, 0].sum()),
        wingHits=int(con[:, 1].sum()),
        recovered=recovered,
        deltaB1=float(max(abs((a - ref)[k : k + end, 13]))),
        deltaB2=float(max(abs((a - ref)[k : k + end, 14]))),
        deltaTp1=float(max(abs((a - ref)[k : k + end, 15]))),
        wingAsym=float(np.max(abs(a[k : k + end, 17] - a[k : k + end, 18]))),
        featherAsym=float(np.max(abs(a[k : k + end, 19] - a[k : k + end, 20]))),
        pitchSpan=float(np.max(abs((a - ref)[k : k + end, 16]))),
    )


def assess(flight, axis, strength, ms=600, cut="intact", film=False, sham=None, width=3, lead=0, stop=None):
    if sham is None:
        sham = flight.branch(axis, 0.0, ms=ms, film=film)
    branch = flight.branch(axis, strength, cut, ms, film=film, width=width, lead=lead, stop=stop)
    metrics = score(branch, sham, ms, lead=lead)
    return (
        dict(
            seed=flight.seed,
            axis=axis,
            torqueNnm=strength,
            pulseMs=ms,
            cut=cut,
            durationMs=width,
            leadMs=lead,
            stopMs=stop,
            **metrics
        ),
        branch,
        sham,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--axis", choices=["roll", "pitch", "yaw"], default="roll")
    parser.add_argument("--torque", type=float, default=10.0)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--cut", default="intact", choices=CUTS)
    parser.add_argument("--width", type=int, choices=range(1, 11), default=3)
    opt = parser.parse_args()
    result, _, _ = assess(Flight(opt.seed), opt.axis, opt.torque, cut=opt.cut, width=opt.width)
    print(json.dumps(result, indent=2))
