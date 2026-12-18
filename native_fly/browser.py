"""Export the physical model and constants, not simulated states or commands."""

import gzip
import json
import subprocess

from closed_loop import ROOT, Body, CYCLE
from balance import CF, SF, FRAME, BEAT, DATA, PROFILES, PERIOD
from righting import SIGNALS
from haltere import OMEGA


def package():
    b = Body([])
    m = b.m
    eye = b.eyes
    info = dict(
        xml=b.xml,
        nq=m.nq,
        nu=m.nu,
        nv=m.nv,
        nbody=m.nbody,
        dt=m.opt.timestep,
        cycle=CYCLE,
        rays=eye.rays,
        step=PERIOD,
        profiles=PROFILES,
        signalKeys=SIGNALS,
        gains={
            k: getattr(b.balance, k)
            for k in ["wgain", "spinGain", "trim", "off", "lift", "feather", "kr", "kv", "vgain", "cross"]
        },
        HALdata=DATA,
        cf=CF,
        sf=SF,
        frame=FRAME,
        beat=BEAT,
        omega=OMEGA,
        parts=b.halteres.parts,
        drivers=b.halteres.drivers,
        headID=m.body("head").id,
        endID=m.body("abdomen_7").id,
        bodyID=m.body("thorax").id,
        antennaAct=[m.actuator("antenna_" + side).id for side in ("left", "right")],
        antennaGeom=[m.geom("antenna_" + side + "_collision").id for side in ("left", "right")],
        frontGeom=m.geom("head_collision").id,
        tailGeom=m.geom("abdomen_7_collision").id,
        firstLegGeom=m.geom("coxa_T1_left_collision").id,
        midLegGeom=m.geom("coxa_T2_left_collision").id,
        feet=[m.sensor("touch_claw_" + x.name[5:]).adr[0] for x in b.tarsi],
        lips=[x.id for x in b.lips],
        pads=[x.id for x in b.tarsi],
        membranes=[m.geom("wing_" + side + "_membrane_collision").id for side in ("left", "right")],
        wingIds=sorted(b.wingIds),
        gait=[b.gait["duty"], b.gait["adhPhase"]],
        g=b.g,
    )
    for k in [
        "idx",
        "acts",
        "legs",
        "adh",
        "kick",
        "head",
        "rostrum",
        "haustellum",
        "lab",
        "retracted",
        "fold_rate",
        "fold_gain",
        "stroke_gain",
        "neutral",
        "wl",
        "wr",
    ]:
        info[k] = getattr(b, k)
    info["override"] = {
        k: getattr(m, k).ravel()
        for k in [
            "jnt_axis",
            "jnt_range",
            "jnt_stiffness",
            "dof_armature",
            "dof_damping",
            "actuator_gainprm",
            "qpos_spring",
        ]
    }
    return info


def send(data):
    return json.dumps(data, default=lambda x: x.tolist(), allow_nan=False, separators=(",", ":")).encode()


def build_runtime():
    folder = ROOT / "docs/lab"
    folder.mkdir(exist_ok=True)
    payload = send(package())
    (folder / "body.gz").write_bytes(gzip.compress(payload, compresslevel=9, mtime=0))

    modules = ROOT / "node_modules"
    source = modules / "@mujoco/mujoco"
    assert json.loads((source / "package.json").read_text())["version"] == "3.7.0"
    raw = (source / "mujoco.wasm").read_bytes()
    (folder / "engine.gz").write_bytes(gzip.compress(raw, compresslevel=8, mtime=0))
    # Keep the canonical ESM loader separate. Its WASM is provided as bytes.
    js = (source / "mujoco.js").read_text()
    js = "// Google DeepMind MuJoCo, Apache-2.0. Trailing whitespace normalized. See LICENSE.txt.\n" + js
    (folder / "mujoco.js").write_text(
        "\n".join(line.expandtabs(2).rstrip() for line in js.splitlines()).rstrip() + "\n"
    )
    (folder / "LICENSE.txt").write_bytes((ROOT / "licenses/MuJoCo.txt").read_bytes())
    payload = subprocess.check_output(
        [modules / ".bin/rolldown", "native_fly/web/worker.mjs", "--format", "iife", "--minify"], cwd=ROOT
    )
    loader = b"import initPhysics from './mujoco.js';globalThis.initPhysics=initPhysics;\n"
    (folder / "worker.js").write_bytes(loader + payload)


if __name__ == "__main__":
    build_runtime()
