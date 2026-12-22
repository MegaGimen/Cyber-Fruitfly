"""Re-test the two voltage sources against independent calcium panels.
No measured behaviour or motor outcome enters the neural transfer function.
"""
from optic_source import cache, root
from optic_lamina import units
from optic_spatial import matrices
from velocity_bench import Speed, stimulus
from radial_voltage import Data
from radial_data import save, report
from loom_display import Display
from scipy.stats import spearmanr
from scipy.signal import lfilter
import numpy as np
import json, sys, hashlib

names = ["reference", "ac", "average", "oneSec", "slow"]


def temporal(x, tv, ty, w, g, dark, bright, dt=0.01):
    mag = dt / tv
    lag = dt / ty
    drive = x * dark + np.maximum(x, 0) * (bright - dark)
    v = np.zeros_like(x)
    y = np.zeros_like(x)
    for j, q in enumerate(drive):
        j0 = j - 1
        prev = v[j0]
        old = y[j0]
        v[j] = prev - mag * (prev + w * old + q)
        y[j] = old + lag * (prev * g + np.maximum(prev, 0) * (1 - 2 * g) - old)
    return v, y


def local(v, y, mode, ch, dt=0.01):
    if mode == "reference":
        return v
    tv, ty, w, g = units[ch]
    if mode == "ac":
        return v - y / np.where(y > 0, 1 - g, g)
    tau = {"oneSec": 1, "slow": 20, "average": ty}[mode]
    alpha = -np.expm1(-dt / tau)
    return v - lfilter([alpha], [1.0, alpha - 1], v, axis=0)


def networks(s):
    # The angular indices and the negative two-hop maps use identical
    # column order. Distribute a static surround through measured input.
    layout = {
        "intact": s.weights.copy(),
        "loop": s.weights.copy(),
        "lateral": s.weights.copy(),
    }
    for side, start in [("L", 0), ("R", 879)]:
        z = matrices(side)
        for k in [0, 1]:
            m = z[k].astype(np.float64)
            src = s.weights[k, :, start : start + len(m)]
            layout["loop"][k, :, start : start + len(m)] = src - src @ m
            m = m.copy()
            np.fill_diagonal(m, 0.0)
            empty = m.sum(1) == 0
            m[empty, empty] = 1
            m /= m.sum(1, keepdims=True)
            layout["lateral"][k, :, start : start + len(m)] = src - src @ m
    return layout


def relative(k, plate):
    return (plate[k]["dark"], plate[k]["bright"])


class Network:
    def __init__(self, g, temporal_modes=names):
        self.g = g
        self.s = Speed(g)
        self.temporal = temporal_modes
        self.layout = networks(self.s)
        self.specs = np.vstack([x for x in self.layout.values()])
        self.by = [np.flatnonzero(self.s.side == s) for s in "LR"]
        self.locs = [
            np.flatnonzero(np.abs(self.s.weights[:, a]).sum((0, 1)) > 0)
            for a in self.by
        ]
        self.design = [f"{a}_{b}" for a in temporal_modes for b in self.layout]
        self.matrix = []
        for k in [0, 1]:
            self.matrix.append(
                [
                    np.ascontiguousarray(
                        np.vstack([z[k][ids][:, ix] for z in self.layout.values()]).T
                    )
                    for ids, ix in zip(self.by, self.locs)
                ]
            )

    def presented(self, x):
        # All conditions start from uniform grey equilibrium.
        z = np.zeros((len(self.temporal), len(self.layout), len(x), len(self.s.side)))
        for i, ch in enumerate(["L1", "L2"]):
            v, y = temporal(x, *units[ch], *relative(ch, self.s.plate))
            for j, name in enumerate(self.temporal):
                u = local(v, y, name, ch)
                for k, ids in enumerate(self.by):
                    a = np.ascontiguousarray(u[:, self.locs[k]]) @ self.matrix[i][k]
                    z[j][:, :, ids] += a.reshape(
                        len(a), len(self.layout), len(ids)
                    ).transpose(1, 0, 2)
        return np.maximum(z.reshape(-1, len(x), len(self.s.side)), 0)


def metrics(inp):
    return {
        "rank": round(float(spearmanr(*inp).statistic), 5),
        "error": round(float(np.mean(abs(inp[0] / np.max(inp[0]) - inp[1]))), 6),
    }


def run():
    g = Data()
    net = Network(g)
    opt = Display(g)
    gold = json.loads((report / "turner.json").read_text())["signals"]
    alternate = "--left-unit" in sys.argv
    ref, _ = stimulus(g, 40, 45 if alternate else -45)
    unit = net.presented(ref).max((1, 2))
    print("units", unit, flush=True)
    assert np.all(unit > 0)
    assert abs(unit[0] - (0.02085335 if alternate else 0.021635755)) < 1e-9
    result = []
    for phase in [0, 0.005, 0.009]:
        trials = []
        for j in range(33):
            x = opt.image(j, phase)
            z = net.presented(x)
            nonlin = np.minimum(z / unit[:, None, None], 1.0)
            avg = np.stack(
                [nonlin[:, :, ids].mean(2) for ids in net.by] + [nonlin.mean(2)], axis=1
            )
            alpha = -np.expm1(-0.01 / 0.36)
            trace = lfilter([alpha], [1.0, alpha - 1], avg, axis=2)
            trials.append(
                np.stack(
                    [trace.max(2), avg.max(2), avg[:, :, 299], avg[:, :, -1]], axis=2
                )
            )
        for name, u, v in zip(net.design, unit, np.stack(trials, axis=1)):
            m = {}
            for c, ss in enumerate(["L", "R", "both"]):
                cols = v[:, c, :].T
                rates = cols[0]
                s = {
                    tag: metrics((rates[:30], np.array(gold[tag]["relative"])))
                    for tag in ["LC4_ChAT", "LC4_split"]
                }
                s.update(
                    calcium=rates.round(8).tolist(),
                    peak=cols[1].round(8).tolist(),
                    staticEnd=cols[2].round(8).tolist(),
                    end=cols[3].round(8).tolist(),
                )
                m[ss] = s
            q = m["L"]
            print(
                phase,
                name,
                q["LC4_ChAT"]["rank"],
                q["LC4_split"]["rank"],
                np.round(q["calcium"][17:20], 4),
                round(q["calcium"][30], 5),
                flush=True,
            )
            result.append(
                dict(phase=phase, name=name, unit=round(float(u), 11), results=m)
            )
    save("display_left.json" if alternate else "display.json", result, compact=True)


if __name__ == "__main__":
    run()
