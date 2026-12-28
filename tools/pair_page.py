"""Build the optional live preparation using the same meshes and pose decoder as the observation room."""
from pathlib import Path
import json, subprocess, os, sys, gzip, base64

repo = Path(__file__).resolve().parents[1]
name = (
    "community"
    if "--community" in sys.argv
    else "adult"
    if "--adult" in sys.argv
    else "pair"
)
central = name == "community" and "--central" in sys.argv
integrated = name == "community" and (
    "--integrated" in sys.argv
    or not any(k in sys.argv for k in ("--central", "--drops", "--labella", "--preview"))
)
if integrated and (central or "--drops" in sys.argv):
    raise ValueError("Choose one worker")
droplets = name == "community" and (integrated or central or "--drops" in sys.argv)
src = repo / "observe" / name


def code(path):
    if integrated or central or "--compact" in sys.argv:
        return subprocess.check_output(
            ["node", str(repo / "tools/chamber_bundle.mjs"), path],
            cwd=src,
            env={**os.environ, "RAYON_NUM_THREADS": "1"},
        )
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


worker = base64.b64encode(
    gzip.compress(
        code(
            "integrated-worker.mjs" if integrated else "central-worker.mjs"
            if central
            else "drop-worker.mjs"
            if droplets
            else "worker.mjs"
        ),
        compresslevel=6,
        mtime=0,
    )
).decode()
app = code("main.mjs").decode()
base = (repo / "docs/classic.html").read_text()
marker = "<script>window.assets="
assets = json.loads(base.split(marker, 1)[1].split("</script>", 1)[0])
view = {k: assets[k] for k in ["body", "mesh", "lod"]}
if droplets:
    view["drops"] = True
if central:
    view["central"] = True
if integrated:
    view["integrated"] = True
    view["sensory"] = "peripheral"
    # Only the page reads these summaries. The worker is already sealed.
    results = repo / "results/integrated"
    odor = {q["key"]: q["turns"] for q in json.loads((results / "orbit.json").read_text())}
    view["guide"] = {}
    for q in json.loads((results / "guide-trials.json").read_text()):
        key = q["key"]
        view["guide"][key] = (
            dict(lip=q["first"].get("lip"), sip=q["first"].get("swallow"),
                 amount=q["account"]["subjects"][0]["swallowed"],
                 orbit=q["orbitTurns"], off=odor.get(key))
            if key.startswith("drop")
            else dict(lc4=q["peaks"]["lc4"], lplc=q["peaks"]["lplc"],
                      spikes=q["spikes"], air=q["air"], flight=q["first"].get("flight"))
        )
view["worker"] = worker
del base, assets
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
    .replace("/*APP*/", app)
    .replace("LICENSE_TEXT", license)
)
out = repo / "docs" / ("index.html" if name == "community" else name + ".html")
if central:
    out = repo / "docs" / "central.html"
elif droplets and not integrated:
    out = repo / "docs" / "droplet.html"
elif name == "community" and "--labella" in sys.argv:
    out = repo / "docs" / "labella.html"
elif name == "community" and "--preview" in sys.argv:
    out = repo / "docs" / "optic-preview.html"
if "--out" in sys.argv:
    out = Path(sys.argv[sys.argv.index("--out")+1]).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
if "--check" in sys.argv:
    assert page == out.read_text(), out
else:
    out.write_text(page)
print(name, "bundle", len(page.encode()), "bytes")
