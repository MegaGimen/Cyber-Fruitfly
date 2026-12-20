"""Two-hop MaleCNS water taste candidates, preserving proboscis pool order."""
from pathlib import Path
import json, sys
import numpy as np
import pyarrow.feather as feather

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent / "ecology"))
from map import nodes, group, ptr, q, counts, outflow, typ, sign, side

ann = feather.read_table(
    here.parent / "doomfly/connectome_data/malecns_v1/annotations.feather",
    columns=["bodyId", "rootSide"],
)
roots = dict(zip(ann["bodyId"].to_pylist(), ann["rootSide"].to_pylist()))
motor = json.loads((here / "projections.json").read_text())["groups"]["proboscis"]
water = group("LB3a").tolist()


def links(ids, targets):
    index = {cell: j for j, cell in enumerate(targets)}
    for i, src in enumerate(ids):
        for k in range(ptr[src], ptr[src + 1]):
            if q[k] in index:
                yield index[q[k]], i, int(counts[k])


def export(name, inputs, motor, pn=None):
    first = np.flatnonzero(outflow(inputs if pn is None else pn)).tolist()
    relay = [first[j] for j in sorted({i for _, i, _ in links(first, motor)})]
    groups = (
        dict(water=inputs, relay=relay, motor=motor)
        if pn is None
        else dict(receptors=inputs, pn=pn, bridge=relay, motor=motor)
    )
    edges = {}
    for a, b in zip(groups, list(groups)[1:]):
        edges[a + ">" + b] = [v for row in links(groups[a], groups[b]) for v in row]
    cells = {}
    for ids in groups.values():
        for i in ids:
            body = int(nodes[i]["bodyId"])
            cells[i] = [
                body,
                str(typ[i]),
                {"L": 1, "R": 2}.get(roots[body], int(side[i])),
                round(float(sign[i]), 6),
            ]
    print(
        {k: len(v) for k, v in groups.items()},
        {k: (len(e) // 3, sum(e[2::3])) for k, e in edges.items()},
    )
    assert all(cells[i][2] in (1, 2) for i in inputs)
    (here / name).write_text(
        json.dumps(dict(cells=cells, groups=groups, edges=edges), separators=(",", ":"))
        + "\n"
    )


assert not list(links(water, motor))
export("water.json", water, motor)
# Separate IR8a candidate. Retain all matching exits, regardless of sign.
turn = json.loads((here / "periphery.json").read_text())["groups"]["dNa02"]
export(
    "dp1m.json",
    group("ORN_DP1m").tolist(),
    turn,
    group("DP1m_adPN", "DP1m_vPN").tolist(),
)

# Test direct input to the already published sugar-to-stop intermediates.
from map import matrix

halt = json.loads((here.parent / "endocrine/extra.json").read_text())["male"]["halt"]
rows = matrix(np.array(water), np.array(halt[0]["dst"]))
print("LB3a to candidate stop relays", np.sum(rows["w"]))
(here / "water-halt.json").write_text(json.dumps(rows, separators=(",", ":")) + "\n")
