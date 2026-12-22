"""Build an optional single-body 3-D wall experiment and its CPU solver."""
from pathlib import Path
import json, sys, os, hashlib, subprocess, gzip

root = Path(__file__).resolve().parents[1]
folder = root / "observe/screens"
web = root / "docs"


def package(script):
    return subprocess.check_output(
        [
            str(root / "node_modules/.bin/rolldown"),
            script,
            "--format",
            "iife",
            "--minify",
        ],
        cwd=folder,
        env={**os.environ, "RAYON_NUM_THREADS": "1"},
    ).decode()


def save(path, s):
    if "--check" in sys.argv:
        assert path.read_text() == s, path
    else:
        path.write_text(s)
    print(path.relative_to(root), len(s.encode()))


def assets():
    d = json.loads(
        (web / "classic.html")
        .read_text()
        .split("<script>window.assets=", 1)[1]
        .split("</script>", 1)[0]
    )
    return {key: d[key] for key in ("mesh", "lod", "body")}


a = assets()
for path in ("lab/mujoco.js", "lab/engine.gz", "lab/body.gz"):
    assert (web / path).stat().st_size > 30000
with gzip.open(web / "lab/body.gz") as f:
    assert a["body"]["nq"] == json.load(f)["nq"]
license = "\n".join(
    (root / t).read_text()
    for t in [
        "fly-brain/LICENSE",
        "licenses/FlySuite.txt",
        "flybody/LICENSE",
        "Drosophila_brain_model/LICENSE",
        "node_modules/three/LICENSE",
        "node_modules/meshoptimizer/LICENSE.md",
        "NOTICE.md",
    ]
)
worker = (
    "import initPhysics from './mujoco.js';globalThis.initPhysics=initPhysics;\n"
    + package("worker.mjs")
)
assert len(worker) > 100000 and "engine.gz" in worker and "body.gz" in worker
stamp = hashlib.sha256(worker.encode()).hexdigest()[:12]
code = package("main.mjs")
assert "WORKER_VERSION" in code and "lab/obstacle.js" in code
html = (
    (folder / "index.html")
    .read_text()
    .replace("/*CSS*/", (folder / "style.css").read_text())
    .replace("/*DATA*/", json.dumps(a, separators=(",", ":")))
    .replace("/*APP*/", code.replace("WORKER_VERSION", stamp))
    .replace("LICENSE_TEXT", license)
)
assert "WORKER_VERSION" not in html and "/*APP*/" not in html
save(web / "lab/obstacle.js", worker)
save(web / "obstacle.html", html)
