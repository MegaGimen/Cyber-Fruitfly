"""All traced chemical paths from visual sources to the two giant fibres.
No model threshold or assumed electrical synapse enters this graph diagnostic.
"""
from optic_source import Cells
from optic_flow import strength
from radial_data import save
from scipy.sparse import csr_matrix
import numpy as np


def build():
    c = Cells()
    den = strength(c)
    scale = 1 / np.maximum(1, den)
    gf = np.flatnonzero([v == "DNp01" for v in c.types])
    assert c.ids[gf].tolist() == [10001, 10010]
    assert [c.names[j][-1] for j in gf] == ["R", "L"]
    src = np.flatnonzero([v in ("LC4", "LPLC2") for v in c.types])
    ports = {
        t + "_" + s: np.array([i for i in src if c.names[i] == t + "_" + s])
        for t in ["LC4", "LPLC2"]
        for s in "RL"
    }
    M = csr_matrix((c.counts.astype(np.float64), c.post, c.ptr), shape=(c.n, c.n))
    output = {}
    for name in [
        "intact",
        "PVLP151",
        "AMMC-A1",
        "noVisualReentry",
        "unsigned",
        "restore",
    ]:
        mag = c.sign.copy()
        if name in ("PVLP151", "AMMC-A1"):
            mag[[i for i, k in enumerate(c.types) if k == name]] = 0
        if name == "unsigned":
            mag[:] = 1
        seed = np.zeros((c.n, 2))
        seed[gf, [0, 1]] = den[gf]
        stages = []
        cum = np.zeros((c.n, 2))
        for j in range(10):
            # Keep the last-stage unit comparable to the direct contact count.
            seed = mag[:, None] * (M @ (scale[:, None] * seed))
            cum += seed
            amps = {p: cum[a].sum(0).round(7).tolist() for p, a in ports.items()}
            assert all(np.isfinite(v).all() for v in amps.values())
            stages.append(amps)
            seed[gf] = 0
            if name == "noVisualReentry":
                seed[src] = 0
        output[name] = stages
        print(name, stages[-1], flush=True)
    assert output["intact"] == output["restore"]
    assert output["intact"][0]["LPLC2_L"] == [0.0, 2642.0]
    assert output["intact"][0]["LC4_R"] == [2580.0, 0.0]
    save("paths.json", dict(targets=[10001, 10010], sides=["R", "L"], series=output))


if __name__ == "__main__":
    build()
