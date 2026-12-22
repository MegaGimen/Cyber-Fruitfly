"""Check all original MaleCNS projection counts on the two TTMns and their paths."""
from optic_source import Cells, root
from radial_data import save
import numpy as np
import json, collections


def run():
    c = Cells()
    init = json.loads((root / "motor/initiation.json").read_text())
    vis = json.loads((root / "motor/projections.json").read_text())
    assert all(init["groups"][k] == vis["groups"][k] for k in ["long", "jump", "raise"])
    result = {}
    rows = {}

    def check(table, p):
        src, dst = [table["groups"][k] for k in p.split(">")]
        ix = set(dst)
        true = {}
        for j in src:
            assert table["cells"][str(j)][0] == c.ids[j]
            assert table["cells"][str(j)][3] == c.sign[j]
            posts, count = c.out(j)
            for k, n in zip(posts, count):
                if int(k) in ix:
                    true[j, int(k)] = int(n)
        val = table["edges"][p]
        taken = {
            (src[a], dst[b]): m for b, a, m in np.asarray(val).reshape(-1, 3).tolist()
        }
        assert len(taken) * 3 == len(val)
        assert taken == true, p
        by = collections.Counter()
        for (a, b), v in taken.items():
            by[c.types[a] + " → " + c.types[b]] += v
        rows[p] = taken
        result[p] = dict(edges=len(taken), synapses=sum(taken.values()), types=by)
        print(p, len(taken), sum(taken.values()))

    for route in [
        "long>inhibit",
        "long>upper",
        "long>lower",
        "long>legIN",
        "long>jump",
        "drive>jump",
        "drive>legIN",
        "inhibit>legIN",
        "lower>legIN",
        "legIN>legIN",
        "legIN>jump",
    ]:
        check(init, route)
    for route in ["gf>jump", "long>gfc", "gfc>jump", "long>raise", "loom>long"]:
        check(vis, route)
    assert all(
        rows["long>raise"][key] == value for key, value in rows["long>upper"].items()
    )
    assert (
        sum(result[k]["synapses"] for k in ("long>inhibit", "long>lower", "long>legIN"))
        == 1351
    )
    assert (
        sum(v for (a, b), v in rows["long>legIN"].items() if c.types[a] == "DNp11")
        == 311
    )
    assert not set(init["groups"]["drive"]).intersection(init["groups"]["long"])
    assert vis["edges"]["long>jump"] == init["edges"]["long>jump"] or sorted(
        np.array(vis["edges"]["long>jump"]).reshape(-1, 3).tolist()
    ) == sorted(np.array(init["edges"]["long>jump"]).reshape(-1, 3).tolist())
    cells = [
        {
            "index": j,
            "bodyId": int(c.ids[j]),
            "type": c.types[j],
            "instance": c.names[j],
            "sign": int(c.sign[j]),
        }
        for k in ["long", "lower", "inhibit", "legIN", "jump"]
        for j in init["groups"][k]
    ]
    save("ventral.json", dict(cells=cells, counts=result))


if __name__ == "__main__":
    run()
