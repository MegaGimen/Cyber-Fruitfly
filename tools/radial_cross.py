"""Compare every cell and every dendritic branch on the same CPU samples."""
from radial_data import root, save
from radial_voltage import Data
from radial_loom import ThreeSite, Lobula, Slide
from radial_dendrite import MODES, Fields
import numpy as np, subprocess, sys


def main():
    g = Data()
    x = ThreeSite(g)
    l = Lobula(g)
    f = Fields(g)
    z = np.zeros((5, 4, 185))
    stim = Slide(g, "dark", -42, 11, "R", rv=110, extent=45)
    rng = np.random.default_rng(5314639)
    names = [
        "trailing",
        "central",
        "leading",
        "motion",
        "terminals",
        "LPi",
        "excitatory",
        "inhibitory",
        "transfer",
    ]
    errors = np.zeros(len(names))
    count = 0
    with subprocess.Popen(
        ["node", "--max-old-space-size=80", "radial/oracle.mjs"],
        cwd=root,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
    ) as proc:
        for j in range(360):
            if j < 240:
                frame = stim(j - 10)[0]
            elif j < 320:
                frame = rng.uniform(-1, 1, g.n)
            else:
                frame = np.zeros(g.n)
            proc.stdin.write(np.ascontiguousarray(frame, dtype="<f8").tobytes())
            proc.stdin.flush()
            y = x.step(np.broadcast_to(frame, (9, g.n)))
            l.step(y)
            z += l.alpha * (f.integration(l) - z)
            expected = [
                x.a,
                x.b,
                x.c,
                y,
                l.Y,
                l.z,
                (f.P["T"] @ l.Y).reshape(4, -1).T,
                (f.P["LPi"] @ l.z).reshape(4, -1).T,
                z,
            ]
            for i, V in enumerate(expected):
                obs = np.frombuffer(proc.stdout.read(8 * V.size), "<f8")
                assert len(obs) == V.size
                delta = np.max(abs(obs - V.ravel()))
                errors[i] = max(errors[i], delta)
                assert np.isfinite(obs).all() and delta < 1e-10, (j, names[i], delta)
                count += V.size
        proc.stdin.close()
        assert proc.wait(timeout=12) == 0
    print(count, errors)
    if "--check" not in sys.argv:
        save(
            "oracle.json",
            dict(
                samples=360,
                scalars=count,
                seed=5314639,
                methods=MODES,
                absoluteMax={k: float(t) for k, t in zip(names, errors)},
            ),
        )


if __name__ == "__main__":
    main()
