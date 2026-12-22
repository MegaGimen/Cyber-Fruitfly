import base64
import gzip
import hashlib
import json
import subprocess
import sys
from copy import deepcopy
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "native_fly"))
from browser import build_runtime
from closed_loop import Body
from sim import world

H = Path(__file__).resolve().parent
R = H.parent
P = R / "fly-brain/public/body"

m, _ = world()
assert not m.jnt_pos.any() and not m.qpos0[7:].any()
hd = json.loads((P / "fly_hd.json").read_text())
hd["parts"] = json.loads((P / "fly_visual.json").read_text())["parts"]
hd["local"] = {}
for i in range(1, m.nbody):
    b = m.body(i)
    joints = [
        (
            m.joint(j).name,
            m.jnt_axis[j].tolist(),
            m.jnt_range[j].tolist(),
            int(m.jnt_qposadr[j]),
            float(m.qpos_spring[m.jnt_qposadr[j]]),
        )
        for j in range(1, m.njnt)
        if m.jnt_bodyid[j] == i
    ]
    hd["local"][b.name] = [m.body(int(m.body_parentid[i])).name, b.pos.tolist(), b.quat.tolist(), joints]
assert sorted(j[3] for obj in hd["local"].values() for j in obj[3]) == list(range(7, m.nq))
hd["gait"] = json.loads((P / "gait.json").read_text())
hd["stroke"] = np.load(R / "fly-brain/body/flysuite/wing_pattern_fmech.npy")[::5].round(5).tolist()


def bundle(path):
    return subprocess.check_output(
        [R / "node_modules/.bin/rolldown", path, "--format", "iife", "--minify"], cwd=H
    ).decode()


def pack(x):
    return base64.b64encode(gzip.compress(x, compresslevel=6, mtime=0)).decode()


worker = bundle("worker.mjs")
js = bundle("main.mjs")
data = {
    "body": hd,
    "lod": pack((H / "lod.bin").read_bytes()),
    "mesh": pack((P / "fly_visual.bin").read_bytes()),
    "anatomy": pack((H / "anatomy.bin").read_bytes()),
    "worker": pack(worker.encode()),
}
licenses = "\n".join(
    (R / n).read_text()
    for n in [
        "fly-brain/LICENSE",
        "node_modules/three/LICENSE",
        "node_modules/meshoptimizer/LICENSE.md",
        "licenses/FlySuite.txt",
        "flybody/LICENSE",
        "Drosophila_brain_model/LICENSE",
    ]
)
# Record the actual hinge axes in the main page as well. The optional
# lightweight mode still uses its original kinematic sensor frame.

data["body"] = deepcopy(hd)
physical = {"body": hd, "mesh": data["mesh"]}

build_runtime()
physical_body = Body([])
rig = physical_body.m
physical["initialPose"] = physical_body.d.qpos.tolist()
assert rig.nq == m.nq
for name, (_, __, ___, joints) in hd["local"].items():
    if not name.startswith(("wing_", "haltere_")):
        continue
    for i, (joint, axis, limit, adr, spring) in enumerate(joints):
        j = rig.joint(joint)
        assert j.qposadr[0] == adr
        joints[i] = (joint, j.axis.tolist(), j.range.tolist(), adr, float(rig.qpos_spring[adr]))
physical["nq"] = rig.nq
data["body"]["physicsAxes"] = {j[0]: j[1] for v in hd["local"].values() for j in v[3]}
data["body"]["nq"] = rig.nq
loader = "import initPhysics from './mujoco.js';globalThis.initPhysics=initPhysics;\n"
(R / "docs/lab/arena.js").write_text(loader + bundle("world/worker.mjs"))
html = (
    (H / "page.html")
    .read_text()
    .replace("/*APP*/", js)
    .replace("/*DATA*/", json.dumps(data, separators=(",", ":")))
    .replace("LICENSE_TEXT", licenses)
)
(R / "docs/classic.html").write_text(html)


html = (
    (H / "physics.html")
    .read_text()
    .replace("/*APP*/", bundle("physics.mjs"))
    .replace("/*DATA*/", json.dumps(physical, separators=(",", ":")))
    .replace("LICENSE_TEXT", licenses)
)
# Normalize generated shader indentation for the new standalone page.
(R / "docs/physics.html").write_text("\n".join(line.expandtabs(2).rstrip() for line in html.split("\n")))


# Independent 100 Hz trajectories, with lossless 2 kHz movement fetched
# on demand. Neither recording is imported by the live simulation.
def recording(key, tdt, name):
    source = R / "results/world"
    suffix = "-tdt" if tdt else ""
    table = np.loadtxt(source / (key + suffix + ".csv"), delimiter=",", skiprows=1, dtype="<f4")
    assert np.isfinite(table).all()
    righting = key.startswith("right-")
    vision = key.startswith("vision-")
    hall = key.startswith("hall-")
    path = source / ("twitch.json" if tdt else "trials.json")
    override = "--tdt-results" if tdt else "--graded-results"
    withdrawal = key in ("withdraw", "return")
    if withdrawal or key == "continuous":
        path = source / "food-access.json"
        override = "--access-results"
    if override in sys.argv:
        path = Path(sys.argv[sys.argv.index(override) + 1])
        if path.is_dir():
            path /= key + ".json"
    if righting or vision or hall:
        path = source / (key + ".json")
    items = json.loads(path.read_text())
    if isinstance(items, dict):
        items = [items]
    trial = (
        items[0]
        if righting or vision or hall
        else next(t for t in items if t.get("trial", t.get("name")) == key)
    )
    assert bool(trial.get("tdt")) == tdt
    columns = (
        34
        if vision or hall
        else 36
        if righting
        else 41
        if withdrawal
        else (40 if trial["scene"] == 1 else 26)
    )
    window = trial.get("window", {})
    start = window.get("left", 0)
    stop = window.get("right", trial["steps"])
    assert np.array_equal(table[:, 0], np.arange(start + 1, stop + 1))
    assert len(table) == stop - start and table.shape[1] == rig.nq + columns
    assert hashlib.sha256(table[:, -rig.nq :].tobytes()).hexdigest() == window.get(
        "digest", trial["poseDigest"]
    )
    with (R / "docs/recordings" / name).open("rb") as stream:
        fine_digest = hashlib.file_digest(stream, "sha256").hexdigest()
    return {
        "width": table.shape[1],
        "ticks": len(table),
        "poses": pack(table.tobytes()),
        "bouts": trial["animals"][0]["flights"],
        "subframes": 20,
        "file": name,
        "portion": trial.get("portion"),
        **({"move": trial["move"]} if withdrawal else {}),
        **({"offset": start, "seed": trial["seed"]} if righting or vision else {}),
        **({"pairedThrough": window["pairedThrough"], "maxZ": float(table[:, 3].max())} if vision else {}),
        **(
            {
                "seed": trial["seed"],
                "habitat": trial["habitat"],
                "condition": trial.get("cut", "intact"),
                "prelimit": trial["prelimit"],
                "nearLid": next((j for j, row in enumerate(table) if row[3] > 350), -1),
            }
            if hall
            else {}
        ),
        "digest": fine_digest,
    }


template = (
    (H / "flight.html").read_text().replace("/*APP*/", bundle("flight.mjs")).replace("LICENSE_TEXT", licenses)
)


def playback(name, series):
    html = template
    if name == "meal":
        html = html.replace("空场飞行记录", "进食与复飞记录")
    if name == "late":
        html = html.replace("空场飞行记录", "75 秒进食与复飞记录")
    if name == "righting":
        html = html.replace("空场飞行记录", "碰壁与翻身记录")
    if name == "vision":
        html = html.replace("空场飞行记录", "近壁视觉与复飞")
    if name == "hall":
        html = html.replace("空场飞行记录", "飞行箱控高试验")
    if name == "long":
        html = html.replace("空场飞行记录", "75 秒连续起落记录")
    page = {"body": data["body"], "mesh": data["mesh"], "lod": data["lod"], "type": name, "series": series}

    def render():
        text = html.replace("/*DATA*/", json.dumps(page, separators=(",", ":")))
        return "\n".join(line.expandtabs(2).rstrip() for line in text.split("\n"))

    (R / "docs" / (name + ".html")).write_text(render())
    flag = "--offline-" + name
    if flag in sys.argv:
        target = Path(sys.argv[sys.argv.index(flag) + 1])
        # Do not keep all high-speed streams and multiple copies of their
        # expanded HTML in memory. A multiple of 3 keeps base64 padding at
        # the very end, so this produces the same bytes as one large write.
        marker = "@@CYBER_FINE_DATA@@"
        for record in series.values():
            record["fine"] = marker
        parts = render().split(marker)
        assert len(parts) == len(series) + 1
        with target.open("wb") as out:
            out.write(parts[0].encode())
            for record, tail in zip(series.values(), parts[1:], strict=True):
                with (R / "docs/recordings" / record["file"]).open("rb") as stream:
                    while chunk := stream.read(3 * 64 * 1024):
                        out.write(base64.b64encode(chunk))
                out.write(tail.encode())


playback(
    "flight",
    {
        "graded": recording("scene-4", False, "free-flight.bin"),
        "tdt": recording("scene-4", True, "tdt-flight.bin"),
    },
)
playback(
    "meal",
    {
        "sip": recording("one-sip", True, "one-sip.bin"),
        "drop": recording("small-drop", True, "small-drop.bin"),
        "withdraw": recording("withdraw", True, "withdraw.bin"),
        "return": recording("return", True, "return.bin"),
    },
)
playback("late", {"continuous": recording("continuous", True, "continuous.bin")})
playback(
    "righting",
    {k: recording("right-" + k, True, "right-" + k + ".bin") for k in ("basic", "feedback", "hind")},
)
playback(
    "vision",
    {k: recording("vision-" + k, True, "vision-" + k + ".bin") for k in ("static", "l2")},
)
playback(
    "hall",
    {
        k: recording("hall-" + k, True, "hall-" + k + ".bin")
        for k in ("power", "combined", "disabled", "ordinary")
    },
)
playback("long", {"power": recording("hall-long", True, "hall-long.bin")})

# Compact five-minute sample histories, fetched on demand.
subprocess.run([sys.executable, R / "tools/life_page.py"], check=True)
subprocess.run([sys.executable, R / "tools/pair_page.py"], check=True)
subprocess.run([sys.executable, R / "tools/pair_page.py", "--adult"], check=True)
subprocess.run([sys.executable, R / "tools/cycle_page.py"], check=True)
subprocess.run([sys.executable, R / "tools/obstacle_page.py"], check=True)

subprocess.run([sys.executable, R / "tools/pair_page.py", "--community"], check=True)
