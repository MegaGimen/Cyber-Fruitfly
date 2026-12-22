"""Transfer from lamina to LC4 with a nonlinear operation at real, individually
located presynaptic terminals. This diagnostic never reads trajectory scores.
"""
from scipy.sparse import csr_matrix
from scipy.signal import lfilter
import numpy as np
import sys, hashlib, json
from optic_source import cache, read
from radial_data import save, report
from radial_voltage import Data
from velocity_bench import stimulus
from loom_transfer import local, temporal, units, Display, metrics, relative


def ac(x, mode="ac"):
    p = read("lamina.json")["cells"]
    z = []
    for k in ["L1", "L2"]:
        v, y = temporal(x, *units[k], *relative(k, p))
        z.append(local(v, y, mode, k).astype(np.float32))
    return np.hstack(z)


def normalize(x, floor=1e-10):
    return x / np.maximum(floor, x.sum(axis=1, keepdims=True))


class Cells:
    def __init__(self, s):
        self.side = s
        f = np.load(cache / f"columnar_{s}.npz")
        self.col = slice(0, 879) if s == "L" else slice(879, None)
        self.w = f["weights"]
        self.row = f["cells"]
        self.p = f["coef"]
        self.checksum = hashlib.sha256(self.w.tobytes() + self.p.tobytes()).hexdigest()
        self.early = f["earlier"]
        self.types = f["types"]
        self.sgn = f["sign"]
        if "--binary" in sys.argv:
            self.sgn = np.sign(self.sgn)
        self.norm = np.abs(self.p).sum(1)
        self.t2 = self.types == "T2"
        self.wire = {}
        for k in ["physical", "cell", "balance", "both", "early"]:
            w = self.w.astype(np.float64)
            exc = w * np.maximum(self.sgn, 0)[None, :]
            inh = w * np.maximum(-self.sgn, 0)[None, :]
            if k in ("both", "balance"):
                M = normalize(exc) - normalize(inh)
            else:
                M = (exc - inh) / f["total"][:, None]
            if k in ("cell", "both"):
                M = M / np.maximum(self.norm, 1e-10)[None, :]
            if k == "early":
                M[:, ~self.early] = 0
            self.wire[k] = csr_matrix(M.astype(np.float32))
        self.m = csr_matrix(np.vstack([a.toarray() for a in self.wire.values()]))
        self.labels = [
            a + "_" + b
            for a in ["linear", "positive", "t2", "t2channels"]
            for b in self.wire
        ]

    def response(self, x):
        q = ac(x[:, self.col])
        n = q.shape[1] // 2
        z = q @ self.p.T
        a = []
        for k in ["linear", "positive", "t2", "t2channels"]:
            if k == "positive":
                v = np.maximum(z, 0)
            elif k == "t2":
                v[:, self.t2] = np.abs(z[:, self.t2])
            elif k == "t2channels":
                # Test summation after, rather than before, polarity separation.
                a1 = q[:, :n] @ self.p[self.t2, :n].T
                v[:, self.t2] = np.abs(a1) + np.abs(z[:, self.t2] - a1)
            else:
                v = z
            decoded = self.m @ np.ascontiguousarray(v.T)
            a.extend(np.split(decoded, len(self.wire), axis=0))
        return np.maximum(np.array(a).transpose(0, 2, 1), 0)


def report_one(g, d, s):
    c = Cells(s)
    assert (
        json.loads((report / "terminal_streams.json").read_text())[s]["checksum"]
        == c.checksum
    )
    gold = json.loads((report / "turner.json").read_text())["signals"]
    unit = c.response(stimulus(g, 40, 45 if s == "L" else -45)[0]).max(axis=(1, 2))
    assert min(unit) > 1e-10
    print(s, "calibration", unit.round(6), flush=True)
    results = []
    for j in range(33):
        x = d.image(j)
        raw = c.response(x)
        z = np.minimum(raw / unit[:, None, None], 1).mean(2)
        alpha = -np.expm1(-0.01 / 0.36)
        trace = lfilter([alpha], [1.0, alpha - 1], z, axis=1)
        results.append(np.stack([trace.max(1), z.max(1), z[:, 299], z[:, -1]], axis=1))
        if j % 5 == 0:
            print("stimulus", j, flush=True)
    rows = []
    for k, u, series in zip(c.labels, unit, np.stack(results, axis=1)):
        y, peak, final, tail = series.astype(np.float64).T
        scores = {
            tag: metrics((y[:30], np.array(gold[tag]["relative"])))
            for tag in ["LC4_ChAT", "LC4_split"]
        }
        rows.append(
            dict(
                label=k,
                unit=round(float(u), 10),
                scores=scores,
                indicator=y.round(8).tolist(),
                peak=peak.round(8).tolist(),
                end=final.round(8).tolist(),
                tail=tail.round(8).tolist(),
            )
        )
        print(
            k,
            *[r["rank"] for r in scores.values()],
            y[17:20].round(5),
            round(y[30] / max(y[17:20]), 3),
            flush=True,
        )
    return rows


def main():
    g = Data()
    d = Display(g)
    x = {s: report_one(g, d, s) for s in "LR"}
    save(
        "cells_binary.json" if "--binary" in sys.argv else "cells.json", x, compact=True
    )


if __name__ == "__main__":
    main()
