"""Export physical initial conditions only, never a future outcome."""
import json, sys
from pathlib import Path

repo = Path(__file__).resolve().parents[1]
contact = "--contact" in sys.argv
data = "contact/life.json" if contact else "lineage.json"
source = json.loads((repo / "results/unified" / data).read_text())
assert source["complete"] or "--preview" in sys.argv
eggs = []
for entry in source["eggs"]:
    q = entry["egg"]
    assert not q["history"] and q["stage"] in (0, 6) and q["mother"]
    birth = {k: q[k] for k in ("x", "y", "mother", "elapsed")}
    birth["fertilized"] = q["stage"] == 0
    if birth["fertilized"]:
        birth["span"] = q["span"]
    eggs.append(
        dict(
            brood=[birth], seed=340171 + len(eggs), initialMs=round(entry["at"] * 1000)
        )
    )
out = repo / "unified" / ("deposited.json" if contact else "founders.json")
if "--check" in sys.argv:
    assert json.loads(out.read_text()) == eggs
else:
    out.write_text(json.dumps(eggs, indent=2) + "\n")
print("Deposited eggs for independent rearing:", len(eggs))
