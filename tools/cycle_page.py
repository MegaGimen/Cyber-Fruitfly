"""Build a lightweight, read-only viewer using only completed paired releases."""
from pathlib import Path
import sys, json, hashlib
from continuous_report import measure, plan

repo = Path(__file__).resolve().parents[1]
src = repo / "observe/cycle"
data = repo / "results/reproduction"
site = repo / "docs"
dest = site / "cycle"
dest.mkdir(exist_ok=True)


def emit(file, string):
    if "--check" in sys.argv:
        assert file.read_text() == string, file
    elif not file.exists() or file.read_text() != string:
        file.write_text(string)


def jsonline(obj):
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def events(origin, stats):
    use = {
        "song": "鸣唱",
        "open": "开启",
        "grasp": "前足抓握",
        "recruitment": "Crz 募集",
        "sperm": "开始转移",
        "stored": "开始储精",
        "lastSperm": "末次转移",
        "request": "终止请求",
        "separated": "接合解除",
        "apart": "拉开间距",
        "ovulation": "排卵",
        "fertilization": "受精",
        "contact": "后端触底",
        "deposition": "卵排出",
    }
    pairs = [(round(v, 2), use[k]) for k, v in stats["first"].items() if k in use]
    if stats["held"] is not None:
        pairs.append((round(stats["held"], 2), "最长接合开始"))
    if origin["arm"] in ("separate", "mid"):
        impact = next((e for e in origin["link"]["events"] if e["shear"] > 0), None)
        when = 240 if origin["arm"] == "separate" else 500
        pairs.append((when, "施加外力"))
        if impact and "separated" not in origin["first"]:
            pairs.append((round(impact["at"], 2), "接合解除"))
    return sorted(pairs)


manifest = []
for key in plan:
    file = data / (key + ".json")
    if not file.is_file():
        continue
    d = json.loads(file.read_bytes())
    assert key == d["id"]
    a = measure(d)
    target = dest / (key + ".json")
    report = dict(
        columns=d["columns"],
        history=d["history"],
        eggs=d["tract"]["eggs"],
        events=events(d, a),
        input=d["cfg"],
        id=key,
    )
    emit(target, jsonline(report) + "\n")
    manifest.append(
        dict(
            id=key,
            title=plan[key][0],
            seed=d["cfg"]["seed"],
            duration=d["duration"],
            samples=len(d["history"]),
            received=a["received"],
            used=a["used"],
            eggs=a["eggs"],
            fertile=a["fertile"],
            closed=bool(d["link"]["engaged"]),
            hash=hashlib.sha256(file.read_bytes()).hexdigest(),
            model=d["revision"],
        )
    )
assert manifest
order = [
    "continuous-motor-heldA-intact",
    "continuous-probe-heldA-intact",
    "continuous-motor-heldA-separate",
    "continuous-motor-heldA-mid",
    "continuous-develop-intact",
    "continuous-motor-develop-intact",
]
manifest.sort(key=lambda k: order.index(k["id"]))
page = (
    (src / "index.html")
    .read_text()
    .replace("/*CSS*/", (src / "style.css").read_text())
    .replace("/*MANIFEST*/", jsonline(manifest))
    .replace("/*VIEW*/", (src / "app.mjs").read_text())
)
emit(site / "cycle.html", page)
print(
    len(manifest),
    "paired releases",
    sum(m["samples"] for m in manifest),
    "actual recorded frames",
)
