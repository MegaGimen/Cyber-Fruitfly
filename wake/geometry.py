"""Reach of the two wing-fluid ellipsoids in the same packaged FlyBody."""
from pathlib import Path
from xml.etree import ElementTree as ET
import json, gzip, sys, math

here = Path(__file__).resolve().parent
d = json.load(gzip.open(here.parent / "docs/lab/body.gz"))
root = ET.fromstring(d["xml"])


def numbers(node, key):
    return list(map(float, node.attrib[key].split()))


def wing(side):
    g = root.find('.//geom[@name="wing_' + side + '_fluid"]')
    pos = [10 * x for x in numbers(g, "pos")]
    rad = [10 * x for x in numbers(g, "size")]
    q = numbers(g, "quat")
    w, x, y, z = [v / math.hypot(*q) for v in q]
    # Unit position in the ellipsoid's coordinate system.
    m = [
        [1 - 2 * y * y - 2 * z * z, 2 * x * y + 2 * w * z, 2 * x * z - 2 * w * y],
        [2 * x * y - 2 * w * z, 1 - 2 * x * x - 2 * z * z, 2 * y * z + 2 * w * x],
        [2 * x * z + 2 * w * y, 2 * y * z - 2 * w * x, 1 - 2 * x * x - 2 * y * y],
    ]
    t = [sum(v * p for v, p in zip(a, pos, strict=True)) for a in m]
    assert abs(math.hypot(*t) - math.hypot(*pos)) < 1e-10

    # Farthest point of the fluid surrogate from the wing joint.
    def unit(k):
        return [r * p / (k - r * r) for r, p in zip(rad, t, strict=True)]

    lo = max(rad) ** 2
    hi = lo + 2 * math.hypot(*pos) * max(rad)
    for i in range(65):
        mid = 0.5 * (lo + hi)
        if math.hypot(*unit(mid)) > 1:
            lo = mid
        else:
            hi = mid
    vec = unit(hi)
    assert abs(math.hypot(*vec) - 1) < 1e-8
    extent = math.hypot(*(p + r * a for p, r, a in zip(t, rad, vec, strict=True)))
    assert max(rad) < extent <= max(rad) + math.hypot(*pos)
    return dict(side=side, center=pos, axes=rad, quat=q, reach=round(extent, 8))


wings = list(map(wing, ("left", "right")))
assert abs(wings[0]["reach"] - wings[1]["reach"]) < 1e-6
data = {
    "wings": wings,
    "effectiveMM": sum(w["reach"] for w in wings) / 2,
    "COMproxyMM": 1.32,
    "reference": {
        "doi": "10.1371/journal.pone.0152072",
        "R": 2.83,
        "near": 0.48,
        "far": 2.4,
        "frequency": 218,
        "total": 1.06,
        "wing": 0.963,
        "late": 27,
        "settled": 10,
    },
    "secondary": {"doi": "10.1299/jbse.8.344", "total": 1.085, "wing": 1.007},
}
target = here / "geometry.json"
s = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
if "--check" in sys.argv:
    assert s == target.read_text()
else:
    target.write_text(s)
print("Wing-fluid radius mm", data["effectiveMM"])
