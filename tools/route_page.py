"""Generate one small trajectory per request. No synthetic between-frame poses."""
from pathlib import Path
import sys, json

base = Path(__file__).resolve().parents[1]
source = base / "observe/route"
preview = "--preview" in sys.argv
dest = base.parent / "observe/dist" if preview else base / "docs"


def put(file, text):
    if "--check" in sys.argv:
        assert file.read_text() == text, file
    else:
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(text)


def compact(obj):
    return json.dumps(obj, allow_nan=False, separators=(",", ":"))


raw = json.loads((base / "results/life/optic-field.json").read_bytes())
records = raw["records"]
assert preview or len(records) == len(raw["plan"]) == 28
assert (
    raw["columns"]
    == "ms x y z food supported serial wall edge wing roof signal oa upper jump lip dnR dnL torque vx vy yaw".split()
)
catalog = []
for j, r in enumerate(records):
    key = raw["plan"][j]
    assert key == {k: r[k] for k in key} and r["rows"][-1][0] == 75000
    name = f"{key['seed']}-{'p' if key['side']==1 else 'm'}-{key['arm']}.json"
    catalog.append(dict(**key, file=name, dev=j < 4))
    put(
        dest / "routes" / name,
        compact(
            {
                **key,
                **{k: r[k] for k in ("events", "rows", "clear", "lip", "sip", "meal")},
                "columns": raw["columns"],
            }
        )
        + "\n",
    )
html = (
    (source / "index.html")
    .read_text()
    .replace("/*CSS*/", (source / "style.css").read_text())
    .replace("/*SCRIPT*/", (source / "main.js").read_text())
    .replace("/*DATA*/", compact(catalog))
)
assert len({x["file"] for x in catalog}) == len(records)
put(dest / "flight-food.html", html)
print("Route replays", len(records))
