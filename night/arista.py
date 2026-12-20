"""Geometric projection of an airflow force onto each FlyBody antennal axis.
Moment arms use the collision capsule centre as an estimate of the centre
of pressure. This is not a measured Johnston's organ tuning vector.
"""
from pathlib import Path
import sys, gzip, json, csv
import numpy as np
import mujoco as mj

here = Path(__file__).resolve().parent
repo = here.parent
b = json.load(gzip.open(repo / "docs/lab/body.gz"))
m = mj.MjModel.from_xml_string(b["xml"])
d = mj.MjData(m)
for k, v in b["override"].items():
    getattr(m, k)[:] = np.reshape(v, getattr(m, k).shape)
axes = ["abduct", "twist", "extend"]
joints = np.array(
    [
        [m.joint("antenna_" + ("" if k == "extend" else k + "_") + sd).id for k in axes]
        for sd in ["left", "right"]
    ]
)


def estimate(case):
    cols = []
    levers = []
    with (repo / "results/world" / (case + "-tdt.csv")).open() as f:
        for j, y in enumerate(csv.DictReader(f)):
            if not float(y["airborne"]) or float(y["stroke"]) < 0.85:
                continue
            if case == "hall-long" and j % 8:
                continue
            d.qpos[:] = [float(y["q" + str(i)]) for i in range(m.nq)]
            mj.mj_kinematics(m, d)
            rz = d.xmat[b["bodyID"]].reshape(3, 3)
            yaw = np.arctan2(rz[1, 0], rz[0, 0])
            C, S = np.cos(yaw), np.sin(yaw)
            level = np.array([[C, -S, 0], [S, C, 0], [0, 0, 1.0]])
            # tau = (axis x radius) . force. Express deflection per force in mm.
            r = (d.geom_xpos[b["antennaGeom"]][:, None] - d.xanchor[joints]) * 10
            n = np.cross(d.xaxis[joints], r) @ level
            # The two axes have different coordinate conventions. Define the
            # sign by a head-on incident airflow, consistently for all poses.
            levers.append(n)
            cols.append(
                np.sign(n[:, :, 0:1])
                * n
                / np.maximum(1e-8, np.linalg.norm(n, axis=2, keepdims=True))
            )
    values = np.asarray(cols)
    arms = np.asarray(levers)
    vec = values.mean(axis=0)
    vec /= np.linalg.norm(vec, axis=2, keepdims=True)
    return dict(
        record=case,
        poses=len(cols),
        unit=vec.round(6).tolist(),
        sd=values.std(axis=0).round(6).tolist(),
        armMM=np.linalg.norm(arms, axis=3).mean(axis=0).round(7).tolist(),
    )


data = dict(axes=axes, ensemble=estimate("hall-long"), check=estimate("scene-4"))
for k in ("ensemble", "check"):
    print(k, data[k])
p = here / "arista.json"
if "--check" in sys.argv:
    assert json.loads(p.read_text()) == data
else:
    p.write_text(json.dumps(data, indent=2) + "\n")
