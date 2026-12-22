"""Mass and contact reference for the two middle coxae, in FlyBody units."""
import sys, json
from pathlib import Path
import mujoco as mj
import numpy as np
from scipy.optimize import least_squares

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "native_fly"))
from sim import world

m, d = world()
d.qpos[:] = m.qpos0
mj.mj_forward(m, d)
nodes = json.loads((root / "unified/contact_geometry.json").read_text())["nodes"]
ids = [m.body(r["name"]).id for r in nodes]
assert ids[0] == m.body("thorax").id
# Rigidly associate the small parts omitted by the skin contact rig
# (e.g. wings and halteres) with their first included ancestor.
mass = np.zeros(len(ids))
offset = np.zeros((len(ids), 3))
merged = []
for i in range(1, m.nbody):
    k = i
    while k not in ids:
        k = int(m.body_parentid[k])
        assert k > 0
    if k != i:
        merged.append([m.body(i).name, m.body(k).name])
    j = ids.index(k)
    local = d.xmat[k].reshape(3, 3).T @ (d.xipos[i] - d.xpos[k])
    mass[j] += m.body_mass[i]
    offset[j] += m.body_mass[i] * local * 10
assert abs(mass.sum() - m.body_mass.sum()) < 1e-14
offset /= np.where(mass > 0, mass, 1)[:, None]
sides = ["left", "right"]
claws = [m.geom("tarsal_claw_T2_" + s + "_collision").id for s in sides]


def measure():
    mj.mj_forward(m, d)
    com = d.body("thorax").subtree_com * 10
    tips = []
    for i in claws:
        u = d.geom_xmat[i].reshape(3, 3)[:, 2]
        lo = d.geom_xpos[i] - np.sign(u[2]) * u * m.geom_size[i, 1]
        tips.append(10 * (lo - np.array([0, 0, m.geom_size[i, 0]])))
    return np.array(tips), com


def rounded(a):
    return np.round(a, 12).tolist()


keys = ["coxa_abduct", "coxa_twist", "coxa"]
joints = [[m.joint(k + "_T2_" + s).id for k in keys] for s in sides]
natural, neutral = measure()
jacobian = np.empty((2, 3, 3))
for i, group in enumerate(joints):
    for j, k in enumerate(group):
        jacobian[i, j] = np.cross(d.xaxis[k], natural[i] - d.xanchor[k] * 10)
assert (np.argmax(abs(jacobian[:, :, 0]), axis=1) == 1).all()
angles = [m.jnt_qposadr[k] for it in joints for k in it[1:]]
bounds = np.array([m.jnt_range[k] for it in joints for k in it[1:]])


def error(q):
    d.qpos[angles] = q
    toes, com = measure()
    return (toes[:, [0, 2]] - np.array([com[0], -1.31])).ravel()


x = least_squares(
    error,
    np.zeros(4),
    bounds=(bounds[:, 0], bounds[:, 1]),
    gtol=1e-13,
    xtol=1e-13,
    ftol=1e-13,
)
print(x.x, error(x.x), x.cost, flush=True)
assert max(abs(error(x.x))) < 1e-7
a, c = measure()
print(natural, neutral, a, c, mass.sum() * 1000)
tests = []
for style, base in [("rest", np.zeros(4)), ("aligned", x.x)]:
    for delta in [0.0, -0.08, 0.08]:
        opt = base.copy()
        opt[::2] += delta
        d.qpos[angles] = opt
        pad, mid = measure()
        tests.append(
            dict(style=style, twist=delta, pad=rounded(pad), centre=rounded(mid))
        )
bundle = dict(
    names=[v["name"] for v in nodes],
    massMG=rounded(mass * 1000),
    localMM=rounded(offset),
    attached=merged,
    rest=rounded(x.x),
    axes=keys,
    tipJacobian=rounded(jacobian),
    tests=tests,
)
dst = root / "radial/stance.json"
raw = json.dumps(bundle, separators=(",", ":")) + "\n"
if "--check" in sys.argv:
    assert dst.read_text() == raw
else:
    dst.write_text(raw)
