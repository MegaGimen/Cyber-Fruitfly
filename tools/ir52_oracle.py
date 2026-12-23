"""Compare JS chamber tests against MuJoCo FK and closest-point queries.
Fixtures intentionally include gross overlaps, fore/aft, and remote controls."""
from pathlib import Path
from collections import Counter
import sys, subprocess, json
import numpy as np
import mujoco as mj

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "native_fly"))
from sim import world

m, d = world()
body = json.loads((root / "unified/contact_geometry.json").read_text())
shapes = json.loads((root / "unified/ir52_shapes.json").read_text())["wings"]
pads = [
    v["shapes"][0][0] for v in body["nodes"] if v["name"].startswith(("tarsus", "claw"))
]
targets = [s[0] for v in body["nodes"] for s in v["shapes"]] + [
    s[0] for w in shapes for s in w["surfaces"]
]
assert len(pads) == 30
N = len(targets)
# A 0.001 um test sphere approximates a point in the independent engine.
# Include the radius in the returned supporting gap.
epsilon = 1e-7


def geom(k):
    v = m.geom(k)
    label, dims = {
        2: ("sphere", 1),
        3: ("capsule", 2),
        4: ("ellipsoid", 3),
        5: ("cylinder", 2),
    }[int(v.type[0])]
    return f'<geom type="{label}" size="{" ".join(map(str,v.size[:dims]))}"/>'


xml = (
    "".join(map(geom, targets + pads)) + f'<geom type="sphere" size="{epsilon}"/>' * 240
)
sim = mj.MjModel.from_xml_string(
    '<mujoco><option tolerance="1e-12"/><worldbody>' + xml + "</worldbody></mujoco>"
)
state = mj.MjData(sim)


def pose(a, names, offset):
    d.qpos[:] = m.qpos0
    d.qpos[:3] = np.array(a["root"]) * 0.1
    d.qpos[3:7] = np.roll(a["rot"], 1)
    for k, val in a["angles"].items():
        j = m.joint(k)
        d.qpos[j.qposadr[0]] = np.clip(val, *j.range)
    mj.mj_forward(m, d)
    for j, k in enumerate(names):
        state.geom_xpos[offset + j] = d.geom(k).xpos
        state.geom_xmat[offset + j] = d.geom(k).xmat
    coords = []
    for v in shapes:
        wing = d.body("wing_" + v["side"])
        b = np.array(v["sites"]) @ wing.xmat.reshape(3, 3).T + 10 * wing.xpos
        coords.append(b)
    return np.array(coords)


src = subprocess.Popen(
    ["node", "--max-old-space-size=85", "unified/ir52_samples.mjs"],
    cwd=root,
    stdout=subprocess.PIPE,
    text=True,
)
n = 0
maxerr = 0
freq = Counter()
hits = Counter()
wrong = []
engine_wrong = []
# Every convex target contains a ball at its centre. A point inside
# that ball lies in the target regardless of orientation. A capsule
# contains its centre. This independent sufficient test also catches
# direction degeneracies in the GJK query at superimposed centres.
radii = np.array([min(s[s > 0]) for s in sim.geom_size[:N]])
assert np.all(radii > 0)

for line in src.stdout:
    t = json.loads(line)
    a = pose(t["a"], pads, N)
    b = pose(t["b"], targets, 0)
    maxerr = max(
        maxerr, np.abs(a - t["a"]["wings"]).max(), np.abs(b - t["b"]["wings"]).max()
    )
    state.geom_xpos[N + 30 :] = 0.1 * a.reshape(-1, 3)
    observed = np.array(t["layers"])
    assert np.all(observed[:, :30] == observed[0, :30])
    expected = np.concatenate((observed[0, :30], observed[:, 30:].T.ravel()))
    gap = np.full(len(expected), 1.0)
    guaranteed = np.zeros(len(expected), bool)
    if not t["far"]:
        d2 = np.sum(
            (state.geom_xpos[N:, None, :] - state.geom_xpos[None, :N, :]) ** 2, axis=2
        )
        near = d2 <= (sim.geom_rbound[N:, None] + sim.geom_rbound[None, :N] + 1e-5) ** 2
        guaranteed = np.any(d2 < radii[None, :] ** 2, axis=1)
        for i, j in zip(*np.nonzero(near)):
            value = mj.mj_geomDistance(sim, state, int(i + N), int(j), 1.0, None)
            if i >= 30:
                value += epsilon
            gap[i] = min(gap[i], 10 * value)
    else:
        assert (
            np.linalg.norm(
                state.geom_xpos[N:, None] - state.geom_xpos[None, :N], axis=2
            ).min()
            > max(sim.geom_rbound) * 2
        )
    engine = gap <= 0
    for j in np.flatnonzero(engine != expected):
        engine_wrong.append(
            [
                t["i"],
                int(j),
                float(gap[j]),
                int(expected[j]),
                bool(guaranteed[j]),
                float(np.sqrt(d2[j].min()) * 10),
            ]
        )
    freq["geometricallyInside"] += int(guaranteed.sum())
    mask = engine | guaranteed
    for j in np.flatnonzero(mask != expected):
        wrong.append([t["i"], int(j), float(gap[j]), int(expected[j])])
    hits.update(
        {
            k: int(mask[ix].sum())
            for k, ix in dict(
                leg=slice(30),
                edge=slice(30, None, 3),
                centre=slice(31, None, 3),
                rear=slice(32, None, 3),
            ).items()
        }
    )
    freq["geometry"] += len(mask)
    freq["wingToBody"] += int(mask[30:].any())
    freq["edgeWithoutCentre"] += int(mask[30::3].any() and not mask[31::3].any())
    freq["centreWithoutEdge"] += int(mask[31::3].any() and not mask[30::3].any())
    n += 1
assert src.wait() == 0 and n == 480
deviation = max((abs(row[2]) for row in wrong), default=0)
result = dict(
    engine=mj.__version__,
    n=n,
    maxError=float(maxerr),
    hits=hits,
    tests=freq,
    engineOnlyMismatch=len(engine_wrong),
    engineOnlyExamples=engine_wrong,
    mismatch=len(wrong),
    maxGap=deviation,
    examples=wrong[:25],
)
print(n, hits, freq, maxerr, len(engine_wrong), len(wrong), wrong[:3], flush=True)
assert maxerr < 1e-9 and hits["edge"] > 0 and hits["leg"] > 0
assert freq["edgeWithoutCentre"] and freq["centreWithoutEdge"]
assert not wrong
path = root / "results/unified/central/contact.json"
if "--check" in sys.argv:
    assert json.loads(path.read_text()) == result
else:
    path.write_text(json.dumps(result, indent=2) + "\n")
