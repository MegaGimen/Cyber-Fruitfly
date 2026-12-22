"""Validate forward kinematics and distal tarsus chemistry against MuJoCo geometry queries."""
from pathlib import Path
import sys, json, subprocess, copy
import numpy as np
import mujoco as mj

repo = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(repo / "native_fly"))
from sim import world

m, d = world()
# To measure contacts between flies we need two copies of each shape.
# Set their world poses from mj_forward, never from the JS contact sampler.
glist = [
    g[0]
    for obj in json.loads((repo / "unified/contact_geometry.json").read_text())["nodes"]
    for g in obj["shapes"]
]
shapes = []
for name in glist:
    g = m.geom(name)
    t, n = {
        2: ("sphere", 1),
        3: ("capsule", 2),
        4: ("ellipsoid", 3),
        5: ("cylinder", 2),
    }[int(g.type[0])]
    size = " ".join(map(str, g.size[:n]))
    shapes.append(f'<geom type="{t}" size="{size}"/>')
sub = mj.MjModel.from_xml_string(
    '<mujoco><option tolerance="1e-12"/><worldbody>'
    + "".join(shapes * 2)
    + "</worldbody></mujoco>"
)
sd = mj.MjData(sub)
N = len(shapes)
pads = np.array(
    [
        j
        for j, name in enumerate(glist)
        if name.startswith(("tarsus4_T", "tarsal_claw_T"))
    ]
)
assert len(pads) == 12
integrated = "--integrated" in sys.argv
proximal = integrated or "--proximal" in sys.argv
if proximal:
    pads = np.array(
        [
            i
            for i, name in enumerate(glist)
            if name.startswith(("tarsus_T1_", "tarsus2_T1_", "tarsus3_T1_"))
        ]
    )
    assert len(pads) == 6


def evaluate(q, offset):
    d.qpos[:] = m.qpos0
    d.qpos[:3] = np.array(q["root"]) * 0.1
    d.qpos[3:7] = np.roll(q["rotation"], 1)
    for key, v in q["angles"].items():
        j = m.joint(key)
        d.qpos[j.qposadr[0]] = np.clip(v, *j.range)
    mj.mj_forward(m, d)
    for i, label in enumerate(["left", "right"]):
        point = 10 * d.geom("antenna_" + label + "_collision").xpos
        assert np.max(np.abs(point - q["antennae"][i])) < 1e-9
        if not offset:
            first.append(point.copy())
    geom = q["geometry"]
    assert [g[0] for g in geom] == glist
    width = 0.0
    for i, (name, *pos) in enumerate(geom):
        a = d.geom(name)
        sd.geom_xpos[offset + i] = a.xpos
        sd.geom_xmat[offset + i] = a.xmat
        rotation = np.zeros(9)
        mj.mju_quat2Mat(rotation, np.roll(pos[3:], 1))
        width = max(
            width, np.abs(a.xpos * 10 - pos[:3]).max(), np.abs(rotation - a.xmat).max()
        )
    return width


p = subprocess.Popen(
    [
        "node",
        "--max-old-space-size=112",
        "unified/contact_samples.mjs",
        *(["--proximal"] if proximal else []),
        *(["--integrated"] if integrated else []),
    ],
    cwd=repo,
    stdout=subprocess.PIPE,
    text=True,
)
stats = {}
error = 0
maxSmell = 0
for line in p.stdout:
    r = json.loads(line)
    s = stats.setdefault(
        r["id"],
        dict(
            samples=0,
            allPairs=0,
            closePairs=0,
            JS=0,
            engine=0,
            mismatch=0,
            maxDiscrepancyMM=0,
        ),
    )
    s["samples"] += 1
    s["allPairs"] += len(pads) * N
    first = []
    error = max(error, evaluate(r["a"], 0), evaluate(r["b"], N))
    for point, dist0 in zip(first, r["distance"]):
        sphere = d.geom("abdomen_7_collision")
        real = max(
            0.0,
            np.linalg.norm(point - 10 * sphere.xpos)
            - 10 * m.geom("abdomen_7_collision").size[0],
        )
        maxSmell = max(maxSmell, abs(real - dist0))
    dist = np.linalg.norm(sd.geom_xpos[pads, None] - sd.geom_xpos[N:][None, :], axis=2)
    near = dist <= sub.geom_rbound[pads, None] + sub.geom_rbound[N:][None, :] + 0.0005
    matches = {(x, y) for x, y, _ in r["touches"]}
    s["JS"] += len(matches)
    for i, j in zip(*np.where(near)):
        s["closePairs"] += 1
        gap = mj.mj_geomDistance(sub, sd, int(pads[i]), int(j + N), 1.0, None) * 10
        label = (glist[pads[i]], glist[j])
        hit = label in matches
        if hit:
            matches.remove(label)
        s["engine"] += int(gap <= 0)
        if hit != (gap <= 0):
            s["mismatch"] += 1
            s["maxDiscrepancyMM"] = max(s["maxDiscrepancyMM"], abs(gap))
    assert not matches
assert p.wait() == 0
print(stats, error, "smell error in mm", maxSmell)
assert maxSmell < 1e-9
assert error < 1e-9
for s in stats.values():
    assert s["maxDiscrepancyMM"] < 0.002 and s["engine"] > 0
out = repo / (
    "results/unified/contact/geometry.json"
    if proximal
    else "results/unified/identity/legs.json"
)
if integrated:
    out = repo / "results/unified/contact/geometry_room.json"
report = dict(engine=mj.__version__, maxTransformError=float(error), rows=stats)
if "--check" in sys.argv:
    assert report == json.loads(out.read_text())
else:
    out.write_text(json.dumps(report, indent=2) + "\n")

if proximal:
    sys.exit(0)
p = repo / "results/unified/antenna/geometric.json"
antenna = dict(
    measurements=2 * sum(row["samples"] for row in stats.values()),
    maxErrorMM=float(maxSmell),
)
if "--check" in sys.argv:
    assert antenna == json.loads(p.read_text())
else:
    p.write_text(json.dumps(antenna, indent=2) + "\n")
