"""FlyBody camera centres in the head frame (mm), plus identity registers."""
from pathlib import Path
import sys, json, csv
import numpy as np

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "native_fly"))
import mujoco as mj
from sim import world

m, d = world()
d.qpos[:] = m.qpos0
mj.mj_forward(m, d)
head = d.body("head")
local = {}
for k in ["left", "right"]:
    q = m.cam("eye_" + k)
    assert q.bodyid[0] == m.body("head").id
    x = head.xmat.reshape(3, 3).T @ (d.cam(q.id).xpos - head.xpos) * 10
    assert np.allclose(x, q.pos * 10)
    local[k] = x.round(10).tolist()
local["neutral"] = head.xquat.round(14).tolist()
with open(root / "results/unified/optic/axes.csv") as inp:
    axes = {
        (r["side"], r["hex1"], r["hex2"]): i for i, r in enumerate(csv.DictReader(inp))
    }
with open(root / "results/unified/optic/columns.csv") as inp:
    assigned = {
        int(r["index"]): axes.get((r["instance"][-1], r["hex1"], r["hex2"]), -1)
        for r in csv.DictReader(inp)
        if r["instance"].startswith("R")
    }
r = json.loads((root / "fly-brain/public/data/bodymap.json").read_text())
eyes = [i for o in r["eyes"] for i in o["idx"]]
assert len(eyes) == 4107 and set(eyes) == set(assigned)
local["registered"] = [assigned[i] for i in eyes]
path = root / "radial/camera.json"
print(local["left"], local["right"], local["neutral"], local["registered"].count(-1))
s = json.dumps(local, separators=(",", ":")) + "\n"
if "--check" in sys.argv:
    assert path.read_text() == s
else:
    path.write_text(s)
