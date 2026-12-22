"""Contact-weighted graded T4 and T5. Analytic time steps on CPU.
Relative to Ramos-Traslosheros and Silies (2021), the passive cable is
reduced to a single compartment and anatomical columns are not an ideal 7-site
lattice. No velocity or direction parameter is passed to a simulated cell.
"""
import json, hashlib, sys, ast
import numpy as np
from scipy.sparse import csr_matrix
from radial_data import CHANNELS, MOTION, save, report
from optic_source import cache
from optic_axes import angles
from malecns_sites import fetch

base = "https://raw.githubusercontent.com/silieslab/RamosTraslosheros_Silies_2021/e2f9196d7adee26a15719d1295f9beff337a4433/"
url = base + "neuronparams.py"
digest = "5979070a29d4371a0e68c4b54d63fa754cae9191b105839cedfa94e6893363ef"


def constants():
    # Numeric literals only; never import or execute downloaded source.
    raw = fetch(cache / "neuronparams.py", url)
    assert hashlib.sha256(raw).hexdigest() == digest
    params = {}
    for line in ast.walk(ast.parse(raw)):
        if not isinstance(line, ast.Assign):
            continue
        n = line.targets[0]
        if not (
            isinstance(n, ast.Subscript)
            and isinstance(n.value, ast.Name)
            and n.value.id == "rf_params"
            and isinstance(n.slice, ast.Constant)
        ):
            continue
        k = n.slice.value
        v = {
            t.value: ast.literal_eval(r)
            for t, r in zip(line.value.keys, line.value.values)
            if t.value not in ["synapse", "connectivity"]
        }
        low = k in ("Tm9", "Mi4", "Mi9", "CT1")
        params[k] = dict(
            low=low,
            tau=v["tau_fast" if low else "tau_slow"],
            sign=int(np.sign(v["amplitude"])),
            center=v["center"]["sigma"],
            surround=v["surround"]["sigma"],
            weight=v["surround"]["amplitude"],
            inhib=k in ("Mi4", "Mi9", "CT1"),
        )
    assert set(params) == set(CHANNELS)
    return [params[k] for k in CHANNELS]


class Data:
    def __init__(self):
        with np.load(cache / "motion.npz") as f:
            self.d = dict(f)
        h = hashlib.sha256()
        for k, v in sorted(self.d.items()):
            h.update(k.encode() + np.ascontiguousarray(v).tobytes())
        assert (
            h.hexdigest() == json.loads((report / "anatomy.json").read_text())["hash"]
        )
        self.params = constants()
        self.n = len(self.d["eye"])
        self.groups = {k: np.flatnonzero(self.d["TType"] == k) for k in MOTION}

    def layer(self, key):
        col = (
            self.n * len(CHANNELS)
            if key == "afferent"
            else len(self.d[key.split("_")[0]])
        )
        ptr = self.d[key + "Ptr"]
        return csr_matrix(
            (self.d[key + "Count"].astype(np.float64), self.d[key + "Pre"], ptr),
            shape=(len(ptr) - 1, col),
        )


def harmonic(params, wavelength):
    # Analytic response of the published spatial RF to a drifting sinusoid
    # over the planar azimuth or elevation coordinate.
    r = []
    for v in params:
        s, d = np.array([v["center"], v["surround"]]) / np.sqrt(8 * np.log(2))
        c = v["weight"] * d * d
        k2 = (2 * np.pi / wavelength) ** 2
        r.append(
            (s * s * np.exp(-0.5 * k2 * s * s) - c * np.exp(-0.5 * k2 * d * d))
            / (s * s - c)
        )
    return np.asarray(r)


def temporal(params, dt):
    # A zero-order hold integrated over every sample. Cascading two equal
    # first-order filters yields t exp(-t/tau). Their difference gives the
    # high pass. Match the published discrete filter-norm convention.
    t = np.arange(0, 2 + dt / 2, dt)
    kernels = []
    for p in params:
        r = t / p["tau"]
        e = np.exp(-r)
        step = 1 - (1 + r) * e if p["low"] else r * e
        gain = p["sign"] / (6 * np.linalg.norm(np.diff(step)))
        kernels.append([e[1], r[1] * e[1], gain])
    return np.asarray(kernels)


def synapses(params, dt):
    tau = np.array(
        [[0.1539, 0.1533] if p["inhib"] else [0.001, 0.0882] for p in params]
    ).T
    a, b = np.exp(-dt / tau)
    return np.stack([a, b, tau[0] / (tau[0] - tau[1]) * (a - b)], axis=1)


def passive(scale=1, ratio=55):
    area = np.pi * (40 / 3) * 0.2 * 1e-8
    leak = area * 1e6 / 9720
    gain = 2.49e-5 * 10.0 ** (-scale) / leak
    return gain, ratio * gain


class Detection:
    def __init__(
        self,
        g,
        dt=0.01,
        ratio=55,
        linear=("Tm2", "Tm9", "CT1"),
        cut=(),
        scale=1,
        coincident=False,
        shuffle=False,
    ):
        self.p = g.params
        self.g = g
        self.dt = dt
        self.a, self.b, self.u = temporal(self.p, dt).T[:, :, None]
        self.lp = np.array([q["low"] for q in self.p])[:, None]
        self.linear = np.array([k in linear for k in CHANNELS])[:, None]
        self.inhib = np.array([p["inhib"] for p in self.p])
        self.rise, self.decay, self.cross = synapses(self.p, dt).T[:, :, None]
        self.early = self.delayed = self.f = self.syn = np.zeros((len(self.p), g.n))
        A = g.layer("afferent")
        total = np.maximum(1, A.sum(axis=1).A1)
        pre = A.indices // g.n
        self.gains = passive(scale, ratio)
        if coincident:
            # Move afferents to their postsynaptic central site for a purely
            # structural control. Preserve every contact and every temporal filter.
            eye = np.asarray(g.d["eye"])
            axes = g.d["direction"]
            nearest = np.empty(len(axes), int)
            for j in range(0, len(axes), 128):
                nearest[j : j + 128] = (axes[j : j + 128] @ eye.T).argmax(axis=1)
            A.indices[:] = pre * g.n + np.repeat(nearest, np.diff(A.indptr))
        if shuffle:
            assert not coincident
            rng = np.random.default_rng(571341)
            permute = np.arange(g.n)
            for eye in "LR":
                same = np.flatnonzero(g.d["side"] == eye)
                permute[same] = rng.permutation(same)
            A.indices[:] = pre * g.n + permute[A.indices % g.n]
        d = np.repeat(total, np.diff(A.indptr))
        weights = A.data.copy() / d
        ix = np.isin(pre, [CHANNELS.index(k) for k in cut])
        C = []
        for i in range(2):
            A0 = A.copy()
            A0.data = weights * (self.inhib[pre] == i) * self.gains[i]
            A0.data[ix] = 0
            A0.eliminate_zeros()
            C.append(A0)
        self.E, self.I = C
        self.base = self.potential(
            0.5 * self.E.sum(axis=1).A1, 0.5 * self.I.sum(axis=1).A1
        )
        self.v = self.base.copy()

    @staticmethod
    def potential(e, i):
        return (-65.0 - 70 * i) / (1 + e + i)

    def step(self, x):
        a, b = self.early, self.delayed
        self.early = x + self.a * (a - x)
        self.delayed = x + self.a * (b - x) + self.b * (a - x)
        activity = self.u * np.where(self.lp, self.delayed, self.early - self.delayed)
        pulse = np.where(self.linear, activity, np.maximum(0, activity))
        f = self.f
        self.f = pulse + self.rise * (f - pulse)
        self.syn = pulse + self.decay * (self.syn - pulse) + self.cross * (f - pulse)
        g = np.maximum(0, 0.5 + 0.5 * self.syn.ravel())
        e = self.E @ g
        i = self.I @ g
        self.v += -np.expm1(-self.dt * (1 + e + i) / 0.00972) * (
            self.potential(e, i) - self.v
        )
        return self.v - self.base


def drift(
    g,
    x,
    velocity=1.0,
    wavelength=24.0,
    duration=6.0,
    step=0.01,
    phase=0.0,
    geometry=True,
    **kwargs
):
    model = Detection(g, dt=step, **kwargs)
    factor = (
        harmonic(g.params, wavelength)[:, None]
        if geometry
        else np.ones((len(g.params), 1))
    )
    omega = 2 * np.pi * velocity
    pre = 2 * np.pi * x / wavelength + phase
    final = int(round(duration / step))
    A = B = C = 0.0
    n = 0
    for j in range(final):
        t = step * j
        signal = model.step(factor * np.sin(pre - omega * t))
        if j >= final // 2:
            n += 1
            A += signal * np.cos(omega * t)
            B += signal * np.sin(omega * t)
            C += signal
    assert model.v.min() >= -70 and model.v.max() <= 0
    return np.stack([np.hypot(A, B) * 2 / n, C / n], axis=1)


def directions(g, **options):
    az, el = angles(g.d["eye"]).T
    outer = az * np.where(g.d["side"] == "L", 1, -1)
    resp = np.array([drift(g, x, **options) for x in [outer, -outer, el, -el]])
    records = []
    for j, k in enumerate(MOTION):
        a = j % 4
        for s in "RL":
            idx = (g.d["TType"] == k) & (g.d["TSide"] == s)
            f = resp[a, idx, :]
            r = resp[a ^ 1, idx, :]
            records.append(
                dict(
                    key=k,
                    side=s,
                    n=len(f),
                    favoured=np.sum(f > r, axis=0).tolist(),
                    distinct=np.sum(f - r > 1.0e-5, axis=0).tolist(),
                    tied=np.sum(np.abs(f - r) <= 1.0e-5, axis=0).tolist(),
                    forward=f.mean(axis=0).round(8).tolist(),
                    reverse=r.mean(axis=0).round(8).tolist(),
                    medForward=np.median(f, axis=0).round(8).tolist(),
                    medReverse=np.median(r, axis=0).round(8).tolist(),
                    inactive=int(np.sum(np.abs(r[:, 0]) + np.abs(f[:, 0]) < 1e-12)),
                )
            )
    return records


if __name__ == "__main__":
    g = Data()
    print("gains", passive(), harmonic(g.params, 24), flush=True)
    k = directions(g)
    for t in k:
        print(
            t["key"],
            t["side"],
            t["n"],
            t["favoured"],
            t["forward"],
            t["reverse"],
            flush=True,
        )
