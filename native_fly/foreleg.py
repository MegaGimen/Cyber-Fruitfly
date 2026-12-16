"""CPU check of two independent published T1 networks, off the web path.
Use 'python tools/data.py --foreleg' first. Each matrix has its own index space.
"""

import argparse
from pathlib import Path
import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix
from scipy.signal import find_peaks

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "native_fly" / "foreleg_data"
REPORT = ROOT / "results" / "motor" / "foreleg"


def network(name):
    t = pd.read_csv(BASE / (name + "-table.csv"))
    a = np.loadtxt(BASE / (name + "-W.csv"), delimiter=",", dtype="f8", skiprows=1)
    assert np.array_equal(a[:, 0], t.bodyId.to_numpy())
    assert a.shape == (len(t), len(t) + 1)
    with (BASE / (name + "-W.csv")).open() as stream:
        cols = np.fromstring(stream.readline().strip().split(",", 1)[1], sep=",", dtype="i8")
    assert np.array_equal(cols, t.bodyId if name == "mcns" else np.arange(len(t)))
    w = csr_matrix(a[:, 1:].T * 0.03)
    assert w.min() < 0 < w.max()
    return t, w


def parameters(t, seed):
    size = t["size"].to_numpy().astype(float)
    size /= np.nanmedian(size)
    size[~np.isfinite(size) | (size <= 0)] = 1
    rng = np.random.default_rng(seed)

    def sample(mu, sigma):
        if seed == 0:
            return np.full(len(t), mu)
        a = rng.normal(mu, sigma, len(t))
        while (a <= 0).any():
            a[a <= 0] = rng.normal(mu, sigma, int((a <= 0).sum()))
        return a

    return sample(1.0, 0.10) / size, sample(7.5, 0.6) * size, sample(20.0, 2.0), sample(200.0, 10.0)


def run(t, w, index, amp, seed=0, cut="", step=1.0):
    gain, threshold, tau, cap = parameters(t, seed)
    rate = np.zeros(len(t))
    bias = -threshold
    bias[index] += amp
    shut = np.flatnonzero(t["type"] == cut)
    gain[shut] = 0
    inv = 1.0 / tau
    mult = gain / cap

    def slope(a):
        return (np.maximum(0, cap * np.tanh(mult * (w @ a + bias))) - a) * inv

    mn = np.flatnonzero(t["class"] == "motor neuron")
    trace = []
    for k in range(round(1980 / step)):
        rate += step * slope(rate + 0.5 * step * slope(rate))
        if k >= round(980 / step):
            trace.append(rate[mn].copy())
    tr = np.array(trace)
    assert np.isfinite(tr).all()
    # Per-cell temporal modulation. A full hertz for the one-second window.
    # This criterion is specified here, separate from the published score.
    counts = np.array([len(find_peaks(s, prominence=1.0)[0]) for s in tr.T])
    active = (counts >= 4) & (counts <= 35) & (np.ptp(tr, axis=0) > 1)
    results = dict(
        type=t.type.iloc[index],
        id=int(t.bodyId.iloc[index]),
        input=amp,
        seed=seed,
        lesion=cut or "intact",
        dtMS=step,
        motorCells=len(mn),
        rhythmic=int(active.sum()),
        maxExcursion=float(np.ptp(tr, axis=0).max()),
        medianHz=float(np.median(counts[active])) if np.any(active) else 0.0,
    )
    for mode in ["tibia extend", "coxa stance", "coxa swing"]:
        results[mode] = int((active & (t.iloc[mn]["motor module"].values == mode)).sum())
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--repeats",
        type=int,
        default=12,
        help="number of randomized preparations in addition to population means",
    )
    args = parser.parse_args()
    REPORT.mkdir(exist_ok=True, parents=True)
    data = []
    for name in ["manc", "mcns"]:
        t, w = network(name)
        print(name, len(t), "signed edges", w.nnz, flush=True)
        # Inputs for the two MANC example cells match the upstream YAML.
        for idx in np.flatnonzero(t.type.isin(["DNg100", "DNb08"])):
            is_b = t.type.iloc[idx] == "DNb08"
            amp = (65 if name == "manc" else 180) if is_b else (250 if name == "manc" else 350)
            for cut in ["", "INXXX466"]:
                for seed in range(args.repeats + 1):
                    r = run(t, w, idx, amp, seed, cut)
                    data.append(dict(dataset=name, **r))
                    print(
                        name,
                        r["type"],
                        r["id"],
                        cut or "intact",
                        seed,
                        r["rhythmic"],
                        r["medianHz"],
                        flush=True,
                    )
    pd.DataFrame(data).to_csv(REPORT / "motors.csv", index=False, float_format="%.6g")


if __name__ == "__main__":
    main()
