"""LC4 response to contrast through actual MaleCNS layer projections."""
import numpy as np
import hashlib, json, sys
from scipy.special import ndtr
from optic_axes import direction
from optic_source import cache
from optic_lamina import units
from optic_motion import read
from radial_voltage import Data
from radial_data import save, report


class Speed:
    def __init__(self, g):
        self.active = np.flatnonzero(g.d["loomType"] == "LC4")
        self.ids = g.d["loom"][self.active]
        self.weights = np.zeros((2, len(self.ids), g.n))
        self.side = g.d["loomSide"][self.active]
        self.gf = g.layer("loom_gf")[:, self.active].toarray()
        for c, side in enumerate("LR"):
            ref = json.loads((report / "velocity.json").read_text())[side]
            q = np.load(cache / f"LC4_{side}.npz")
            matrix = q["terms"]
            assert (
                hashlib.sha256(matrix.astype("<f4").tobytes()).hexdigest()
                == ref["sha256"]
            )
            start = 879 * c
            tab = {k: i for i, k in enumerate(self.ids)}
            take = [tab[v] for v in q["gid"]]
            self.weights[:, take, start : start + matrix.shape[2]] = matrix[:2]
            assert np.allclose(
                direction(q["angles"]), g.d["eye"][start : start + matrix.shape[2]]
            )
        self.plate = read("lamina.json")["cells"]
        assert len(self.ids) == 126

    def voltage(self, x, dt=0.01, feedback=True):
        result = []
        for ch in ["L1", "L2"]:
            tv, ty, w, g = units[ch]
            p = self.plate[ch]
            v = np.zeros(x.shape[1])
            y = v
            trace = []
            for q in x:
                curr = q * np.where(q < 0, p["dark"], p["bright"])
                v, y = v - dt / tv * (
                    v + (w * y if feedback else 0) + curr
                ), y + dt / ty * (-y + v * np.where(v > 0, 1 - g, g))
                trace.append(v)
            result.append(np.stack(trace))
        return np.stack(result)

    def query(self, x, dt=0.01, feedback=True):
        v = self.voltage(x, dt, feedback)
        return np.stack([v[j] @ self.weights[j].T for j in range(2)])


def stimulus(g, rv, az, mode="dark", constant=None, dt=0.01):
    # All geometry is confined to the display. Radius, not diameter.
    lo = 5
    hi = 31.5
    eye = g.d["eye"]
    angle = np.rad2deg(np.arccos(np.clip(direction([[az, 0]])[0] @ eye.T, -1, 1)))
    if mode == "dual":
        angle = np.minimum(
            angle,
            np.rad2deg(np.arccos(np.clip(direction([[-az, 0]])[0] @ eye.T, -1, 1))),
        )
    if constant is None:
        end = rv * 0.001 / np.tan(np.deg2rad(hi))
        duration = rv * 0.001 / np.tan(np.deg2rad(lo)) - end
    else:
        duration = 2 * (hi - lo) / constant
    t = np.arange(0, duration + 1, dt)
    if constant is not None:
        a = lo + constant * 0.5 * np.minimum(t, duration)
    else:
        a = np.rad2deg(np.arctan2(rv * 0.001, end + np.maximum(0, duration - t)))
    if mode == "recede":
        a = lo + hi - a
    if mode == "static":
        a[:] = lo
    if mode == "blank":
        a[:] = 0
    if mode == "dim":
        contrast = -np.broadcast_to((a[:, None] / hi) ** 2, (len(t), len(eye)))
    else:
        sigma = 7.7 / np.sqrt(8 * np.log(2))
        contrast = (1 if mode == "bright" else -1) * (
            ndtr((a[:, None] - angle) / sigma) - ndtr((-a[:, None] - angle) / sigma)
        )
    region = eye[:, 0] >= 0
    return contrast * region[None, :], duration


def evaluate(g, x, par):
    frame, total = stimulus(g, **par)
    a, b = x.query(frame)
    conditions = {"both": a + b, "L1": b, "L2": a, "half": np.zeros_like(a)}
    v = x.voltage(frame)
    conditions["half"] = (
        np.minimum(0, v[0]) @ x.weights[0].T + np.maximum(0, v[1]) @ x.weights[1].T
    )
    out = {}
    for k, r in conditions.items():
        z = np.maximum(r, 0)
        avg = z.mean(1)
        sides = [z[:, x.side == s].mean(1) for s in "LR"]
        # The only geometric signal here is connectivity: no location enters
        # the afferent weights. Report timing separately for the sample onset.
        proj = z @ x.gf.T
        peak = proj.max(axis=0)
        onset = proj.argmax(axis=0) * 10 + 16.7
        out[k] = dict(
            mean=round(float(avg.max()), 9),
            maximum=round(float(z.max()), 9),
            side=np.max(sides, axis=1).round(9).tolist(),
            gf=peak.round(8).tolist(),
            when=onset.round(3).tolist(),
            perCell=z.max(axis=0).round(8).tolist(),
        )
    return dict(input=par, duration=round(total, 8), result=out)


def build():
    g = Data()
    x = Speed(g)
    plan = [
        dict(rv=rv, az=az, mode=k)
        for rv in (10, 20, 40, 80)
        for az, k in [
            (-45, "dark"),
            (45, "dark"),
            (0, "dark"),
            (45, "dual"),
            (-45, "bright"),
            (-45, "dim"),
            (-45, "recede"),
        ]
    ]
    plan.extend(dict(rv=40, az=-45, mode=k) for k in ["blank", "static"])
    plan.extend(
        dict(rv=0, az=az, constant=c) for az in [-45, 0, 45] for c in [100, 2000, 6000]
    )
    result = []
    for p in plan:
        q = evaluate(g, x, p)
        result.append(q)
        print(p, q["result"]["both"]["gf"], q["result"]["both"]["when"], flush=True)
    save("lc4.json", result, compact=True)


if __name__ == "__main__":
    build()
