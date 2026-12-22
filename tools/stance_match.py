"""Independent MuJoCo forward kinematics of recorded browser joint positions."""
from pathlib import Path
import os, json, sys
import numpy as np
import mujoco as mj

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "native_fly"))
from sim import world

m, d = world()
sample = json.loads(Path(os.environ["CYBER_POSE_SAMPLES"]).read_text())


def tip(i):
    axis = d.geom_xmat[i].reshape(3, 3)[:, 2]
    p = d.geom_xpos[i] - np.sign(axis[2]) * axis * m.geom_size[i, 1]
    return 10 * (p - np.array([0, 0, m.geom_size[i, 0]]))


groups = [
    [
        j
        for j in range(m.ngeom)
        if m.body(m.geom_bodyid[j]).name in ["claw_T2_" + s, "tarsus4_T2_" + s]
        and m.geom_type[j] == mj.mjtGeom.mjGEOM_CAPSULE
    ]
    for s in ["left", "right"]
]
assert len(groups[0]) == len(groups[1]) == 2
results = []
for i, v in enumerate(sample):
    d.qpos[:] = m.qpos0
    d.qpos[:3] = np.array(v["root"][:3]) / 10
    d.qpos[3:7] = v["root"][3:]
    for k, angle in v["angles"].items():
        j = m.joint(k)
        d.qpos[j.qposadr[0]] = np.clip(angle, *j.range)
    mj.mj_forward(m, d)
    p = np.array([min([tip(j) for j in row], key=lambda x: x[2]) for row in groups])
    center = d.body("thorax").subtree_com * 10
    results.append(
        [float(np.max(abs(p - v["tips"]))), float(np.max(abs(center - v["com"])))]
    )
print(len(sample), "MuJoCo high error", np.max(results, axis=0), "mm")
assert np.max(results) < 1e-7
