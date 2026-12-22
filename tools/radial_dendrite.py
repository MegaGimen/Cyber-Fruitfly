"""Measured T4/T5 and LPi contacts in each LPLC2 dendritic region.
Compare alternative fixed supralinear transfer functions. No motor target.
"""
import sys, hashlib, json
import numpy as np
from scipy.sparse import csr_matrix
from radial_voltage import Data, Detection
from radial_data import cache, report, save
from radial_loom import ThreeSite, Lobula, Slide, GAINS
from optic_axes import direction

MODES = ["net", "rectified", "square", "pairs", "product"]


class Fields:
    def __init__(self, g):
        ref = json.loads((report / "layers.json").read_text())
        ix = self.ids = np.flatnonzero(g.d["loomType"] == "LPLC2")
        data = np.load(cache / "radial_sites.npz")
        assert np.array_equal(data["ids"], g.d["loomBody"][ix])
        n = len(ix)
        self.P = {}
        for k in ["T", "LPi"]:
            q = data[k]
            assert hashlib.sha256(q.tobytes()).hexdigest() == ref[k]["fingerprint"]
            i, layer, j, w = q.T
            total = np.bincount(i, weights=w, minlength=n)
            keep = layer > 0
            post = (layer[keep] - 1) * n + i[keep]
            self.P[k] = csr_matrix(
                (w[keep] / np.maximum(1, total[i[keep]]), (post, j[keep])),
                shape=(4 * n, len(g.d[k])),
            )
        self.gf = g.layer("loom_gf")[:, ix].sum(axis=0).A1
        self.centres = direction(g.d["centres"][ix])
        self.side = g.d["loomSide"][ix]

    def integration(self, lobe):
        ex = (self.P["T"] @ lobe.Y).reshape(4, -1)
        inh = (self.P["LPi"] @ lobe.z).reshape(4, -1)
        z = ex[None] - np.asarray(GAINS)[:, None, None] * inh[None]
        positive = np.maximum(z, 0)
        value = positive.sum(1)
        pair = np.maximum(0, (value * value - (positive * positive).sum(1)) * 4 / 3)
        # Unit normalization: four equal, positive branches with a total input
        # of 1 produce 1 in all five variants. No detector-specific thresholds.
        return np.stack(
            [
                np.maximum(z.sum(1), 0),
                value,
                value * value,
                pair,
                np.prod(4 * positive, axis=1),
            ]
        )


def run(g, fields, pattern, method, side="R", az=-35, el=0, cut=(), **kwargs):
    p = Slide(g, pattern, az, el, side, **kwargs)
    cells = Detection(g) if method == "voltage" else ThreeSite(g)
    lobe = Lobula(g, cut)
    idx = np.flatnonzero(fields.side == side)
    dist = np.rad2deg(
        np.arccos(np.clip(fields.centres @ direction([[az, el]])[0], -1, 1))
    )
    focus = idx[np.argsort(dist[idx])[:5]]
    gf = fields.gf[idx]
    value = np.zeros((len(MODES), len(GAINS), len(fields.ids)))
    values = []
    for j in range(-200, p.N + 201):
        v = cells.step(p(j))
        lobe.step(v)
        value += lobe.alpha * (fields.integration(lobe) - value)
        if j == 0:
            baseline = value.copy()
            mass = np.zeros_like(value)
        if j >= 0:
            z = value - baseline
            mass += np.maximum(z, 0)
            a = z[:, :, idx]
            values.append(
                np.stack([a.mean(axis=2), z[:, :, focus].mean(axis=2), a @ gf], axis=-1)
            )
    H = np.stack(values)
    assert np.isfinite(H).all()
    peak = H.max(axis=0)
    mean = H[: p.N].mean(axis=0)
    diff = np.maximum(0, H[: p.N + 100]).sum(axis=0) * 0.01
    best = idx[np.argmax(mass[:, :, idx], axis=2)]
    error = dist[best]
    error[np.sum(mass[:, :, idx], axis=2) == 0] = -1
    out = dict(
        stimulus=pattern,
        method=method,
        side=side,
        az=az,
        el=el,
        cut=list(cut),
        params=kwargs,
        focus=g.d["loomBody"][fields.ids[focus]].tolist(),
        peaks=peak.round(13).tolist(),
        average=mean.round(13).tolist(),
        integrals=diff.round(13).tolist(),
        bestDeg=error.round(5).tolist(),
        timeMs=(H[:, :, :, 1].argmax(0) * 10).tolist(),
    )
    print(
        pattern,
        method,
        side,
        el,
        kwargs,
        cut,
        "pairs",
        peak[3, :, 1].round(6),
        "product",
        peak[4, :, 1].round(9),
        flush=True,
    )
    return out


def build():
    g = Data()
    fields = Fields(g)
    samples = []
    for m in ["three", "voltage"]:
        for q in [
            "dark",
            "bright",
            "dim",
            "recede",
            "edge",
            "vertical",
            "grating",
            "bar",
            "static",
            "flat",
            "cross",
            "inward",
            "half",
            "arm",
        ]:
            samples.append(run(g, fields, q, m))
    save(
        "branches.json",
        dict(
            order=MODES,
            gains=GAINS,
            metrics=["population", "nearest5", "projection"],
            samples=samples,
        ),
        compact=True,
    )


if __name__ == "__main__":
    build()
