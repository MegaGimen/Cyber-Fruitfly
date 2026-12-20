"""MaleCNS vinegar-sensitive ORNs and DM5 projection neurons, original CSR order."""
from pathlib import Path
import json, sys
import numpy as np
import pyarrow.feather as feather

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent / "ecology"))
from map import matrix, nodes, group, side

ann = feather.read_table(
    here.parent / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns=["bodyId", "rootSide"],
)
roots = dict(zip(ann["bodyId"].to_pylist(), ann["rootSide"].to_pylist()))
orn, pn = group("ORN_DM5"), group("DM5_lPN")
db = matrix(orn, pn)
db["side"] = [{"L": 0, "R": 1}.get(roots[int(nodes[i]["bodyId"])]) for i in orn]
db["body"] = [int(nodes[i]["bodyId"]) for i in np.r_[orn, pn]]
db["pnSide"] = (side[pn].astype(int) - 1).tolist()
assert set(db["side"]) == {0, 1, None}
print(db["pnSide"], db["side"].count(0), sum(map(sum, db["w"])))
for w in db["w"]:
    print([sum(n for j, n in zip(db["side"], w) if j == s) for s in (0, 1)])
(here / "dm5.json").write_text(json.dumps(db, separators=(",", ":")) + "\n")
