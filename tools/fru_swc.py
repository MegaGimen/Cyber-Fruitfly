"""A separate, activity-blind specimen panel selected by lineage only."""
from npf_skeleton import prepare
from fru_recordings import dest
import numpy as np, pyarrow.feather as ft, json, sys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

base = Path(__file__).resolve().parents[1]
a = ft.read_table(
    base / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns="status type bodyId somaSide synonyms".split(),
    use_threads=False,
)
a = a.filter(a["status"].to_numpy() == "Traced")
candidates = []
for i, s in enumerate(a["synonyms"].to_pylist()):
    tag = next((q for q in ["aSP-f", "aSP-g", "aSP-h"] if q in (s or "")), None)
    if tag is None:
        continue
    r = a.slice(i, 1).to_pylist()[0]
    candidates.append(
        dict(
            index=i,
            id=r["bodyId"],
            cluster=tag,
            type=r["type"],
            side=r["somaSide"],
            annotation=s,
        )
    )
assert len(candidates) == 100
with ThreadPoolExecutor(max_workers=2) as p:
    for j, (v, h) in enumerate(
        zip(candidates, p.map(prepare, [z["id"] for z in candidates]))
    ):
        v.update(h)
        assert h["bins"] > 0
        if j % 10 == 0:
            print(j, h["bins"], flush=True)
path = dest / "panel.json"
s = json.dumps(candidates, indent=2) + "\n"
if "--check" in sys.argv:
    assert s == path.read_text()
else:
    path.write_text(s)
