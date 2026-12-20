"""Reconstruct a wing-tip envelope from the existing articulated poses."""
from pathlib import Path
import csv
import gzip
import json
import numpy as np
import mujoco as mj

here = Path(__file__).resolve().parent
root = here.parent
body = json.load(gzip.open(root / "docs/lab/body.gz"))
m = mj.MjModel.from_xml_string(body["xml"])
d = mj.MjData(m)
for key, values in body["override"].items():
    getattr(m, key)[:] = np.reshape(values, getattr(m, key).shape)
# Only the membrane and leading-edge ellipsoids collide. A body's
# aerodynamic and inertia geoms must not inflate its collision envelope.
ids = [
    i
    for i in body["wingIds"]
    if m.geom_contype[i] and int(m.geom_type[i]) == int(mj.mjtGeom.mjGEOM_ELLIPSOID)
]
assert len(ids) == 4, ids
poses = []
with (root / "results/world/hall-long-tdt.csv").open() as f:
    for row in csv.DictReader(f):
        if float(row["airborne"]) == 0 or float(row["stroke"]) < 0.85:
            continue
        d.qpos[:] = [float(row["q%d" % i]) for i in range(body["nq"])]
        mj.mj_kinematics(m, d)
        t = body["bodyID"]
        axis = d.xmat[t].reshape(3, 3)
        distances = []
        for j in ids:
            center = (d.geom_xpos[j] - d.xpos[t]) @ axis
            rot = axis.T @ d.geom_xmat[j].reshape(3, 3)
            reach = np.linalg.norm(rot * m.geom_size[j][None, :], axis=1)
            distances.append(np.r_[center + reach, -center + reach])
        poses.append(10 * np.max(distances, axis=0))
a = np.asarray(poses)
cs = [0.05, 0.25, 0.5, 0.75, 0.95, 0.99]
data = {
    "geoms": ids,
    "poses": len(a),
    "axes": ["front", "left", "top", "rear", "right", "bottom"],
    "quantiles": cs,
    "extentMM": np.quantile(a, cs, axis=0).round(5).tolist(),
}
print(data)
(here / "envelope.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")
