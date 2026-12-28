"""Compute the folded-wing reference inertial tensor and claw lever arms.

Run with the project MuJoCo Python environment. The supplied model is in
centimetres and grams. Positions and radii used at runtime are millimetres.
"""
import argparse
import hashlib
import json
from pathlib import Path

import mujoco
import numpy as np

p = argparse.ArgumentParser()
p.add_argument("--check", action="store_true")
args = p.parse_args()
root = Path(__file__).resolve().parents[1]
path = root / "fly-brain/public/body/fly_physics.xml"
model = mujoco.MjModel.from_xml_path(str(path))
d = mujoco.MjData(model)
# Same resting joint angles used in the anatomical renderer.
for side in ["left", "right"]:
    for joint, val in zip(["yaw", "roll", "pitch"], [1.5, 0.7, -1]):
        d.joint("wing_" + joint + "_" + side).qpos[0] = val
mujoco.mj_forward(model, d)
mass = model.body_mass
centre = d.subtree_com[model.body("thorax").id]
axes = d.ximat.reshape(-1, 3, 3)
local = np.sum(model.body_inertia * axes[:, 2, :] ** 2)
parallel = mass @ (((d.xipos - centre)[:, :2] ** 2).sum(axis=1))
radius2 = 100 * (local + parallel) / mass.sum()
legs = [
    "claw_T" + str(segment) + "_" + side
    for segment in range(1, 4)
    for side in ["left", "right"]
]
lever = [10 * (d.body(name).xpos - centre) for name in legs]
result = {
    "source": hashlib.sha256(path.read_bytes()).hexdigest(),
    "mg": round(float(mass.sum() * 1000), 10),
    "centreMM": np.round(centre * 10, 9).tolist(),
    "yawMM2": round(float(radius2), 9),
    "reference": legs,
    "offsetsMM": np.round(lever, 9).tolist(),
}
out = root / "thirst_circuit/ground.json"
text = json.dumps(result, indent=2) + "\n"
if args.check:
    assert out.read_text() == text
else:
    out.write_text(text)
print(result)
