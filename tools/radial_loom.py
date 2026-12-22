"""Moving image to a population of motion-sensitive cells. No controller
sees time to impact, stimulus centre, direction label or test identity.
"""
import numpy as np
from scipy.special import ndtr
from radial_voltage import Data, Detection
from optic_axes import direction, angles
from radial_data import save

DT = 0.01
FWHM = 7.70
GAINS = (1.0, 2.0, 3.85, 5.45)


def unit(M):
    return M.multiply((1 / np.maximum(1, M.sum(1).A1))[:, None]).tocsr()


class ThreeSite:
    """Biophysical locations and contacts, three-site model of Ammer et al.
    A and C at trailing and leading sites. For T4, Mi9 polarity enters as
    reduced inhibition. Receptive-field signs follow ON/OFF not direction.
    """

    def __init__(self, g):
        w = g.layer("afferent")
        c = w.indices // g.n
        self.p = np.where(np.char.startswith(g.d["TType"], "T4"), 1, -1)
        self.links = []
        for channels in ((2, 7), (0, 3, 4, 5, 6), (1, 8)):
            h = w.copy()
            h.data *= np.isin(c, channels)
            h.eliminate_zeros()
            self.links.append(unit(h))
        self.a = self.b = self.c = np.zeros(len(self.p))
        self.fast = -np.expm1(-DT / 0.05)
        self.slow = -np.expm1(-DT / 0.25)

    def step(self, current):
        v = current.ravel()
        a, b, c = (self.p * (M @ v) for M in self.links)
        self.a = self.a + self.fast * (a - self.a)
        self.c = self.c + self.fast * (c - self.c)
        self.b = self.b + self.slow * (b - self.b)
        return (
            np.maximum(0, self.a)
            * np.maximum(0, b - self.b)
            / (0.02 + np.maximum(0, self.c))
        )


class Lobula:
    def __init__(self, g, cut=()):
        self.g = g
        self.I = unit(g.layer("T_LPi"))
        self.F = unit(g.layer("LPi_T"))
        self.rec = unit(g.layer("LPi_LPi"))
        self.direct = unit(g.layer("T_loom"))
        self.fb = unit(g.layer("LPi_loom"))
        self.Y = np.zeros(len(g.d["T"]))
        self.z = np.zeros(len(g.d["LPi"]))
        self.p = np.zeros((len(GAINS), len(g.d["loom"])))
        self.disable = np.isin(g.d["LPiType"], cut)
        self.silent = np.isin(g.d["TType"], cut)
        self.cut = set(cut)
        self.alpha = -np.expm1(-DT / 0.02)

    def step(self, x):
        e = self.F @ self.z
        y = self.I @ self.Y - self.rec @ self.z
        self.Y += self.alpha * (np.maximum(0, x - 0.5 * e) - self.Y)
        self.Y[self.silent] = 0
        self.z += self.alpha * (np.maximum(0, y) - self.z)
        self.z[self.disable] = 0
        if "LPi" in self.cut:
            self.z.fill(0)
        v = self.direct @ self.Y
        u = self.fb @ self.z
        self.p += self.alpha * (
            np.maximum(0, v - u * np.asarray(GAINS)[:, None]) - self.p
        )
        return self.p


def field(g, az, el):
    ray = direction([[az, el]])[0]
    h = np.cross([0, 0, 1], ray)
    h /= np.linalg.norm(h)
    up = np.cross(ray, h)
    u = g.d["eye"]
    r = np.rad2deg(np.arccos(np.clip(u @ ray, -1, 1)))
    x = np.rad2deg(np.arctan2(u @ h, u @ ray))
    y = np.rad2deg(np.arcsin(np.clip(u @ up, -1, 1)))
    return r, x, y


class Slide:
    """Projection optics. Shared 7.70 deg acceptance, 50% background."""

    def __init__(self, g, kind, az, el, side, rv=0, speed=10, extent=30):
        self.r, self.x, self.y = field(g, az, el)
        self.mask = np.ones(g.n) if side is None else (g.d["side"] == side)
        self.kind = kind
        self.N = round(((extent / speed) if not rv else 2) / DT)
        self.extent = extent
        self.rv = rv
        self.sigma = FWHM / np.sqrt(8 * np.log(2))

    def __call__(self, j):
        r, x, y, s = self.r, self.x, self.y, self.sigma
        f = np.clip(j / self.N, 0, 1)
        ang = self.extent * f
        if self.rv > 0:
            remaining = ((1 - f) * self.N * DT) + self.rv * 0.001 / np.tan(
                np.deg2rad(self.extent)
            )
            ang = np.rad2deg(np.arctan2(self.rv * 0.001, remaining))

        def edge(z):
            return ndtr(z / s)

        def bar(z, w):
            return edge(z + w * 0.5) - edge(z - w * 0.5)

        def disk(a):
            return edge(a - r) - edge(-a - r)

        k = self.kind
        if k == "dark":
            v = -disk(ang)
        elif k == "bright":
            v = disk(ang)
        elif k == "recede":
            v = -disk(self.extent - ang)
        elif k == "dim":
            v = -min(1.0, (ang / 30.0) ** 2)
        elif k == "flat":
            v = 0.0
        elif k == "static":
            v = -disk(15)
        elif k == "edge":
            v = -edge(x - 45 + 90 * f)
        elif k == "vertical":
            v = -edge(y - 45 + 90 * f)
        elif k == "bar":
            v = -bar(x - 45 + 90 * f, 10)
        elif k == "grating":
            v = -0.5 + 0.5 * np.cos(2 * np.pi * (x / 20 - f * 3)) * np.exp(
                -0.5 * (s * 2 * np.pi / 20) ** 2
            )
        elif k in ("cross", "inward", "half", "arm"):
            a = 5 + (self.extent - ang if k == "inward" else ang)
            a1 = bar(x, 2 * a) * bar(y, 10)
            a2 = bar(x, 10) * bar(y, 2 * a)
            if k == "arm":
                v = -(edge(x + 5) - edge(x - a)) * bar(y, 10)
            elif k == "half":
                v = -a1
            else:
                v = -np.maximum(a1, a2)
        else:
            raise KeyError(k)
        return np.broadcast_to(v * self.mask, (9, len(self.r)))


def run(g, paradigm, method, side="R", az=-35, el=0, cut=(), **options):
    slide = Slide(g, paradigm, az, el, side, **options)
    neuron = Detection(g) if method == "voltage" else ThreeSite(g)
    assert method in ["voltage", "three"]
    lobe = Lobula(g, cut)
    d = g.d
    mask = (d["loomType"] == "LPLC2") & (d["loomSide"] == side)
    idx = np.flatnonzero(mask)
    ray = direction([[az, el]])[0]
    centres = direction(d["centres"])
    dist = np.rad2deg(np.arccos(np.clip(centres @ ray, -1, 1)))
    focus = idx[np.argsort(dist[idx])[:5]]
    gf = g.layer("loom_gf")[:, idx].sum(axis=0).A1
    history = []
    times = [-1]
    for tick in range(-200, slide.N + 201):
        v = neuron.step(slide(tick))
        p = lobe.step(v)
        if tick == 0:
            before = p.copy()
            accum = np.zeros_like(p)
        if tick >= 0:
            r = p - before
            accum += np.maximum(0, r)
            sample = r[:, idx]
            history.append(
                np.stack(
                    [
                        sample.mean(axis=1),
                        sample.max(axis=1),
                        r[:, focus].mean(axis=1),
                        sample @ gf,
                    ],
                    axis=1,
                )
            )
    H = np.array(history)
    assert np.isfinite(H).all()
    out = []
    for i, gain in enumerate(GAINS):
        p = H[:, i, :]
        a = accum[i, idx]
        peak = int(np.argmax(p[:, 2]))
        out.append(
            dict(
                gain=gain,
                peak=p.max(axis=0).round(8).tolist(),
                avg=p[: slide.N].mean(axis=0).round(8).tolist(),
                integrated=(p[: slide.N + 100].sum(axis=0) * DT).round(8).tolist(),
                centrePeakMs=peak * 10,
                peakDistance=round(float(dist[idx[a.argmax()]]), 6)
                if a.max() > 0
                else None,
                strongest=int(d["loomBody"][idx[a.argmax()]]) if a.max() > 0 else None,
                centreBaseline=round(float(before[i, focus].mean()), 9),
            )
        )
    return dict(
        side=side,
        az=az,
        el=el,
        cut=list(cut),
        options=options,
        method=method,
        pattern=paradigm,
        focus=d["loomBody"][focus].tolist(),
        measures=out,
    )


def compare(g, plan):
    entries = []
    for args in plan:
        e = run(g, **args)
        entries.append(e)
        print(
            e["method"],
            e["pattern"],
            e["side"],
            e["el"],
            e["options"],
            e["cut"],
            [round(v["peak"][2], 5) for v in e["measures"]],
            [round(v["avg"][0], 5) for v in e["measures"]],
            flush=True,
        )
    return entries


def build():
    g = Data()
    raw = [
        dict(method=m, paradigm=k)
        for m in ["three", "voltage"]
        for k in [
            "dark",
            "bright",
            "recede",
            "dim",
            "edge",
            "grating",
            "static",
            "flat",
            "cross",
            "inward",
            "arm",
            "half",
        ]
    ]
    out = compare(g, raw)
    for p in out:
        if p["pattern"] == "flat":
            assert all(max(t["peak"]) == 0 for t in p["measures"])
    save(
        "loom.json",
        dict(channels=["population", "largest", "nearest5", "GF_sum"], samples=out),
    )


if __name__ == "__main__":
    build()
