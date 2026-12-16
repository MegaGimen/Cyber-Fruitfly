"""Local sensory feedback to the wing hinge. Seconds, radians, relative signals.
No simulator pose, angular velocity, scene flag or perturbation schedule reaches
the steering circuit. Sensilla phases and effective mechanical leverage are hypotheses.
"""
from collections import deque
import json
import math
from pathlib import Path
import numpy as np

DATA = json.loads(Path(__file__).with_name("balance.json").read_text())
PERIOD = 0.00025
REF = math.radians(24)
FRAME = math.radians(-26)
CF, SF = math.cos(REF), math.sin(REF)
BEAT = math.radians(80)
PROFILES = np.array([[0.0, 0.0, 1.0, 0.75, 0.4], [1.0, 0.45, 0.0, 0.0, 0.0], [0.0, 0.0, 1.0, 0.5, 0.2]])


def limit(x, a, b):
    return max(a, min(b, x))


class Eyes:
    """A head-fixed array views a distant bright sky over a dark floor."""

    def __init__(self, head, thorax):
        # Mounting geometry is constant. The head can move relative to the thorax.
        mount = head.xmat.reshape(3, 3).T @ thorax.xmat.reshape(3, 3)
        rays = []
        for lat in np.linspace(-1.4, 1.4, 16):
            for az in (0, math.pi / 2, math.pi, math.pi * 1.5):
                u, v = math.cos(az) * math.cos(lat), math.sin(az) * math.cos(lat)
                z = math.sin(lat)
                rays.append(mount @ (CF * u + SF * z, v, -SF * u + CF * z))
        self.rays = np.array(rays)
        self.head = head
        self.light = np.array([0.0, 0.0, 1.0])
        self.visible = True

    def signals(self):
        if not self.visible:
            return 0.0, 0.0
        normal = self.head.xmat.reshape(3, 3).T @ self.light
        brightness = 0.5 + 0.5 * np.tanh((self.rays @ normal) * 6.0)
        front, left, rear, right = brightness.reshape(-1, 4).mean(axis=0)
        return 1.49 * (front - rear), 1.49 * (left - right)


class PhaseDetector:
    """Pool phase-sensitive afferents over the last wingbeat. Demodulate the
    common and differential strains in two quadratures. This decoder is inferred.
    """

    def __init__(self):
        self.history = deque()
        self.total = [0.0] * 7
        self.spin = 0.0

    def read(self, sample, hz):
        (ul, hl, vl, sl, l), (ur, hr, vr, sr, r) = sample
        norm = min(sl * sl, sr * sr)
        reliable = norm / (norm + 0.00025)
        y = 0.0
        if norm > 1e-8 and abs(hl - hr) > 0.025:
            y = (r / sr - l / sl) / (hl - hr)
        else:
            reliable = 0.0
        # Sum and difference isolate the common and opposing strains.
        # Fit the two common components with the phases of both levers.
        u, v, du, dv = ul * sl, vl * sl, ur * sr, vr * sr
        z = l + hl * sl * y
        dz = r + hr * sr * y
        f = (
            u * u + du * du,
            u * v + du * dv,
            v * v + dv * dv,
            u * z + du * dz,
            v * z + dv * dz,
            y * reliable,
            reliable,
        )
        h = self.history
        h.append(f)
        t = self.total
        for k in range(7):
            t[k] += f[k]
        while len(h) > round(1 / (PERIOD * max(160, hz))):
            f = h.popleft()
            for k in range(7):
                t[k] -= f[k]
        aa, ab, bb, ax, bx, ay, count = t
        det = aa * bb - ab**2
        if det < 1 or count < 2:
            self.spin = 0.0
            return 0.0, 0.0
        pitch = ay / count
        self.spin = (aa * bx - ab * ax) / det
        roll = (bb * ax - ab * bx) / det
        return pitch, roll


class Balance:
    """Afferent timing is represented by signed deviations from tonic drive.
    ip, ir retain pitch and bank deviations. They receive no quaternion, angle,
    torque command or desired path. The steady hinge offset and head-frame
    geometry determine the preferred posture under diffuse illumination.
    """

    def __init__(self, cuts=()):
        self.cut = set(cuts)
        self.gyro = PhaseDetector()
        self.wings = deque()
        self.wgain = 0.070603
        self.spinGain = -0.012153
        self.wingSignal = 0.0
        self.ip = self.ir = 0.0
        self.visual = deque([(0.0, 0.0)] * 80)
        self.delay = deque([(0.0, 0.0, 0.0)] * 9)
        self.cross = 1.0
        self.yaw = 0.0
        self.b1 = self.b2 = self.tp = 0.0
        self.p = self.r = self.bias = self.roll = self.pitch = self.plane = 0.0
        self.feather = 4.2
        self.amplitude = (0.0, 0.0)
        self.tip = (0.0, 0.0)
        self.trim = -0.08
        self.off = 0.23
        self.lift = 2.55
        self.kr = 0.15
        self.kv = 0.0015
        self.vgain = PERIOD / 0.06
        self.last = (0.0,) * 4
        self.gains = {
            k: 1.0 for k in ("b1", "b2", "b3", "i1", "i2", "tp1", "CL1", "CL2", "CL3", "CL4a", "CL4b")
        }
        self.build()

    def build(self):
        self.dose = {key: (0.0 if key in self.cut else value) for key, value in self.gains.items()}
        # FANC contacts, presynaptic clusters by postsynaptic muscle. Pool
        # only afferents receiving the same assumed temporal modulation.
        c = DATA["fanc"]
        mat = np.array([row[:5] for row in c["contacts"]], float)
        if "shuffled" in self.cut:
            mat = mat[[2, 3, 0, 1, 4]]
        for i, g in enumerate(c["fields"]):
            mat[i] *= self.dose[g]
        for i, key in enumerate(c["muscles"][:5]):
            mat[:, i] *= self.dose[key]
        self.weights = mat
        # Proposed phase sensitivities. No measured single-CS tuning table
        # is available for these traced cells. Use shared scales across cuts.
        self.common = PROFILES[0] @ mat
        self.higher = PROFILES[1] @ mat
        self.lower = PROFILES[2] @ mat
        t = DATA["tp1"]
        self.tpweights = [
            sum(row[-1] for row in t["contacts"] if row[3] == j) * self.dose["tp1"] * 0.008 for j in t["mn"]
        ]

    def step(self, sample, hz, light, wing=0.0):
        cut = self.cut
        p, r = self.gyro.read(sample, hz)
        self.wings.append(wing)
        while len(self.wings) > len(self.gyro.history):
            self.wings.popleft()
        self.wingSignal = 0.0 if "wingCS" in cut else self.wgain * sum(self.wings) / len(self.wings)
        r += self.wingSignal
        spin = self.gyro.spin + self.wingSignal * (self.spinGain / self.wgain)
        self.delay.append((p, r, spin))
        p, r, spin = self.delay.popleft()
        if "haltere" in cut:
            p = r = spin = 0.0
        self.yaw = limit(spin, -240.0, 240.0)
        p, r = limit(p, -240, 240), limit(r, -280, 280)
        self.p, self.r = p, r
        self.visual.append((light[0] - self.ip, light[1] - self.ir))
        vp, vr = self.visual.popleft()
        alpha = 0 if "sky" in cut or "blind" in cut else self.vgain
        # First-order transport of two opponent memories as the eyes rotate.
        # This coupling is a modeling hypothesis, not a mapped integrator.
        ip = self.ip
        self.ip = limit(self.ip + (p + self.cross * self.ir * self.yaw) * PERIOD + alpha * vp, -1.25, 1.25)
        self.ir = limit(self.ir + (r - self.cross * ip * self.yaw) * PERIOD + alpha * vr, -1.0, 1.0)
        # Signed deviations from tonic firing, aggregated by afferent class.
        # b1 realizes the slower term, b2 the fast term. A common command
        # moves the anterior excursion on both wings. Lateral differences
        # symmetrically recruit the two opposing motor pools.
        # Relative to tonic drive. Separate integral and rate responses
        # through basalar motor neurons. Bilateral vs lateral activity
        # affects the fore-aft stroke and the excursion, respectively.
        # Small/large pitch gains from Teoh et al., PLOS Biol. 2026,
        # Appendix Table C. Smooth saturation, no classification of stimuli.
        level = (self.ip / 0.213) ** 4
        self.strong = large = level / (1.0 + level)
        slow = 0.6931 + large * (0.3984 - 0.6931)
        fast = 0.0075794 + large * (0.0062930 - 0.0075794)
        b1 = -slow * self.ip * self.common[0] * 0.00360
        b2 = -fast * p * self.common[1] * 0.00412
        self.b1, self.b2 = b1, b2
        self.pitch = limit(self.trim - b1 - b2, -0.65, 0.3)
        self.plane = limit(self.lift * b1 - self.off, 0, 0.72)
        roll = self.kr * self.ir + self.kv * r
        # The active i1/i2 and b3 pools reduce the upper stroke and
        # principally i1/i2 modify the feathering angle on the backstroke.
        upper = max(0.0, roll)
        lower = max(0.0, -roll)

        def pool(high, low):
            return tuple(high * a + low * b for a, b in zip(self.higher, self.lower))

        self.left, self.right = pool(upper, lower), pool(lower, upper)

        def excursion(v):
            return limit((0.72 * (v[0] + v[1]) * 0.002 - 1.28 * sum(v[2:]) * 0.0018), -0.24, 0.18)

        self.amplitude = (excursion(self.left), excursion(self.right))
        self.roll = 0.5 * (self.amplitude[0] - self.amplitude[1])
        # The change in active proportional gain after tp1 inhibition is
        # attributed here to tp1. The residual active response stays intact.
        self.tp = p * large * (0.0012 - 0.0005099)
        other = large * (0.1616 * self.ip + 0.0005099 * p)

        def twist(v, i):
            return limit(
                other + self.tp * self.tpweights[i] + self.feather * (v[3] + v[4] + 0.08 * v[2]) * 0.005,
                -0.55,
                0.64,
            )

        self.tip = (twist(self.left, 0), twist(self.right, 1))
        self.bias = 0.5 * sum(self.tip)
        self.last = self.pitch, self.roll, self.plane, self.bias
        if "attitude" in cut:
            self.last = (0.0,) * 4
            self.tip = self.amplitude = (0.0, 0.0)
        return self.last
