"""Effect of recurrent anatomical paths. Keep the denominator on cuts."""
import sys, hashlib
import numpy as np
from optic_flow import Pathways, strength, STEMS
from optic_source import root, cache, output, read, write, Cells
from optic_fields import aggregate, field_axes


def reverse(f, limit=10, batch=28):
    targets = f.groups["LC10a"]
    assert f.M.shape == (f.n, f.n)
    # Two path sums share the exact same tissue. "held" prevents an input
    # from being used again as an intermediate. "returned" allows that too.
    M = f.M.T.tocsr().astype(np.float32)
    M.data *= np.repeat(f.sign, np.diff(M.indptr)).astype(np.float32)
    a = np.zeros((len(targets), len(f.start)))
    b = np.zeros_like(a)
    profile = np.zeros((2, limit, len(STEMS)))
    for start in range(0, len(targets), batch):
        ix = targets[start : start + batch]
        x = np.zeros((f.n, len(ix)), np.float32)
        x[ix, np.arange(len(ix))] = 1
        for j, result in enumerate([a, b]):
            p = x
            for step in range(limit):
                p = M @ p
                sub = p[f.start]
                result[start : start + batch] += sub.T
                for k, name in enumerate(STEMS):
                    profile[j, step, k] += np.abs(p[f.groups[name]]).sum(
                        dtype=np.float64
                    )
                if j == 0:
                    p[f.start] = 0
        print(f.side, "recurrent", start + len(ix), flush=True)
    return a, b, profile


def tests(f):
    targets = [
        "C2",
        "C3",
        "Mi1",
        "L1",
        "L2",
        "L3",
        "Tm1",
        "Tm3",
        "T4a",
        "T5a",
        "LC9",
        "LC20b",
        "Li22",
        "LC10a",
    ]
    cases = {}
    for cut in ["none", "C2", "C3", "both", "restored"]:
        active = f.sign.copy()
        for k in ["C2", "C3"]:
            if cut == k or cut == "both":
                active[f.groups[k]] = 0
        initial = np.zeros(f.n)
        for k in STEMS[:3]:
            initial[f.groups[k]] = -1
        initial[f.groups["R7"]] = 1
        initial[f.groups["R8"]] = 1
        v = initial.copy()
        for step in range(10):
            v = f.M @ (active * v)
            v[f.start] = initial[f.start]
        cases[cut] = {k: round(float(np.mean(v[f.groups[k]])), 10) for k in targets}
    assert cases["none"] == cases["restored"]
    return cases


def study(side):
    c = Cells()
    den = strength(c)
    f = Pathways(c, side, den, lateral=True)
    x = tests(f)
    fixed, feedback, profile = reverse(f)
    report = {
        "graph": f.summary,
        "intensity": x,
        "paths": np.round(profile, 10).tolist(),
    }
    for name, z in [("held", fixed), ("returned", feedback)]:
        # Absolute endpoint weights stored separately from anatomically unsigned paths.
        r = aggregate(f, "LC10a", np.abs(z), z, variant="_" + name)
        report[name] = dict(hash=r["digest"], mass=round(float(np.sum(np.abs(z))), 10))
        print(side, name, report[name], flush=True)
    write("recurrent_" + side + ".json", report)


if __name__ == "__main__":
    study("L" if "--left" in sys.argv else "R")
