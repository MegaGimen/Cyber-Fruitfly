"""Build the optional live preparation using the same meshes and pose decoder as the observation room."""
from pathlib import Path
import json, subprocess, os, sys, gzip, base64

repo = Path(__file__).resolve().parents[1]
name = "community" if "--community" in sys.argv else "adult" if "--adult" in sys.argv else "pair"
src = repo / "observe" / name
base = (repo / "docs/classic.html").read_text()
marker = "<script>window.assets="
assets = json.loads(base.split(marker, 1)[1].split("</script>", 1)[0])


def code(path):
    return subprocess.check_output(
        [
            str(repo / "node_modules/.bin/rolldown"),
            path,
            "--format",
            "iife",
            "--minify",
        ],
        cwd=src,
        env={**os.environ, "RAYON_NUM_THREADS": "1"},
    )


view = {k: assets[k] for k in ["body", "mesh", "lod"]}
view["worker"] = base64.b64encode(
    gzip.compress(code("worker.mjs"), compresslevel=6, mtime=0)
).decode()
license = "\n".join(
    (repo / p).read_text()
    for p in [
        "fly-brain/LICENSE",
        "node_modules/three/LICENSE",
        "node_modules/meshoptimizer/LICENSE.md",
        "licenses/FlySuite.txt",
        "flybody/LICENSE",
        "Drosophila_brain_model/LICENSE",
        "NOTICE.md",
    ]
)
page = (
    (src / "index.html")
    .read_text()
    .replace("/*BASE*/", (repo / "observe/pair/style.css").read_text())
    .replace("/*CSS*/", (src / "style.css").read_text())
    .replace("/*DATA*/", json.dumps(view, separators=(",", ":")))
    .replace("/*APP*/", code("main.mjs").decode())
    .replace("LICENSE_TEXT", license)
)
out = repo / "docs" / ("index.html" if name=="community" else name + ".html")
if name == "community" and "--preview" in sys.argv:
    out = repo / "docs" / "optic-preview.html"
if "--check" in sys.argv:
    assert page == out.read_text()
else:
    out.write_text(page)
print(name, "bundle", len(page.encode()), "bytes")
