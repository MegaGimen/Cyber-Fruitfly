"""Compute all one- and two-synapse returns to LC4, explicitly separating
central terminals from the spatially distributed lobula contacts.
"""
from loom_transfer import metrics
from loom_cells import ac
from radial_data import report, save
from radial_voltage import Data
from optic_source import cache
from velocity_bench import stimulus
from loom_display import Display
import numpy as np, json
from scipy.signal import lfilter


class Ends:
    def __init__(self):
        d = np.load(cache / "lc4_ending.npz")
        self.ids = d["ids"]
        self.forward = {}
        # A linear presynaptic voltage proxy commutes with its signed
        # synapse map. Exactly the same model as linear_physical in loom_cells.
        for s, col in [("L", slice(0, 879)), ("R", slice(879, None))]:
            q = np.load(cache / f"columnar_{s}.npz")
            W = (q["weights"].astype(np.float64) * q["sign"][None, :]) / q["total"][
                :, None
            ]
            self.forward[s] = (col, np.ascontiguousarray((W @ q["coef"]).T))
        sign = d["sgn"]
        mid = d["middle"] / d["n"][:, None]
        self.direct = d["direct"].astype(np.float64)
        self.options = [
            "none",
            "all",
            "PVLP024",
            "PVLP046",
            "noExc",
            "noInh",
            "noLinks",
            "restore",
        ]
        self.layers = []
        for region in ["all", "part"]:
            K = d[region][:, None]
            for arm in self.options:
                use = d["types"] != arm
                if arm == "noExc":
                    use = sign <= 0
                if arm == "noInh":
                    use = sign >= 0
                if arm == "none":
                    use = np.zeros(len(sign), bool)
                H = (d["back"] @ (mid * (sign * use)[:, None])) / K
                P = (
                    self.direct / K
                    if arm not in ("noLinks", "none")
                    else np.zeros_like(H)
                )
                self.layers.append((region, arm, P, H))

    def image(self, z):
        return np.hstack([ac(z[:, c]) @ b for c, b in self.forward.values()])

    def recur(self, x, unit):
        # Enforce the bounded output of the earlier relative-activity scale.
        # Voltage upstream remains signed until mixed at this terminal.
        source = x / unit
        response = np.zeros((len(self.layers), len(x), 126))
        P = np.stack([p for r, k, p, h in self.layers])
        H = np.stack([h for r, k, p, h in self.layers])
        for t, v in enumerate(source):
            r = response[:, t - 1]
            m = response[:, t - 2]
            z = v + np.einsum("kab,kb->ka", P, r) + np.einsum("kab,kb->ka", H, m)
            response[:, t] = np.clip(z, 0, 1)
        assert np.array_equal(response[0], response[8])
        for j in (0, 8):
            assert np.array_equal(response[j + 1], response[j + 7])
        return response


def main():
    g = Data()
    d = Display(g)
    f = Ends()
    ref = stimulus(g, 40, -45)[0]
    unit = f.image(ref).max()
    print("LC4 one-cell reference", unit, flush=True)
    previous = json.loads((report / "cells.json").read_text())["R"][0]
    assert (
        previous["label"] == "linear_physical" and abs(unit - previous["unit"]) < 1e-6
    )
    a = []
    gold = json.loads((report / "turner.json").read_text())["signals"]
    for i in range(33):
        raw = f.image(d.image(i))
        r = f.recur(raw, unit)
        avg = r[:, :, :71].mean(axis=2)
        alpha = -np.expm1(-0.01 / 0.36)
        act = lfilter([alpha], [1.0, alpha - 1], avg, axis=-1)
        a.append(np.stack([act.max(1), avg.max(1), avg[:, 299], avg[:, -1]], axis=1))
        if i % 8 == 0:
            print("stim", i, flush=True)
    rows = []
    for (key, arm, p, h), series in zip(f.layers, np.stack(a, axis=1)):
        y, peak, static, tail = series.T
        scores = {
            tag: metrics((y[:30], np.array(gold[tag]["relative"])))
            for tag in ["LC4_ChAT", "LC4_split"]
        }
        radius = float(
            max(
                abs(
                    np.linalg.eigvals(
                        np.block([[p, h], [np.eye(len(h)), np.zeros_like(p)]])
                    )
                )
            )
        )
        assert radius < 1
        rows.append(
            dict(
                key=key,
                arm=arm,
                radius=round(radius, 7),
                scores=scores,
                indicator=y.round(8).tolist(),
                peak=peak.round(8).tolist(),
                static=static.round(8).tolist(),
                tail=tail.round(8).tolist(),
            )
        )
        print(
            key,
            arm,
            round(radius, 4),
            *[v["rank"] for v in scores.values()],
            y[17:20].round(4),
            round(y[30] / max(y[17:20]), 3),
            flush=True,
        )
    save("loop.json", dict(unit=round(float(unit), 10), runs=rows), compact=True)


if __name__ == "__main__":
    main()
