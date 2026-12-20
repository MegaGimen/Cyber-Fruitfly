"""Audit every held-out fast-vision trial and matched control."""
import json, hashlib, sys
from steering_report import old, read, save, out, base, verify, summarize, labels, clean
from ventilation_report import runhash, models
from retinal_report import digest, opts, desc
from screen_transfer import aggregate

folder = out / "held-air"
source = hashlib.sha256((runhash(models()) + digest()).encode())
for f in ["HELD.md", "held.mjs"]:
    source.update((base / "retinal" / f).read_bytes())

arms = ["intact", "occluded", "silent", "deafferent"]
pairs = [(k, d) for k in [189113, 216091, 258019] for d in [1, -1]]
records = {}
assert not set(old).intersection(k for k, d in pairs)
reference = read(out / "combined" / "148391-L.json")
for seed, side in pairs:
    fn = str(seed) + ("-L" if side == 1 else "-R") + ".json"
    d = read(folder / fn)
    assert d["source"] == source.hexdigest()
    assert d["seed"] == seed and d["side"] == side and d["conditions"] == opts
    for key in (
        "columns",
        "reference",
        "model",
        "channels",
        "settings",
        "state",
        "fields",
    ):
        assert d[key] == reference[key]
    plan = [
        dict(seed=seed, side=side, form=shape, arm=arm)
        for shape in ("high", "wide", "empty")
        for arm in (["absent", "maskedAbsent"] if shape == "empty" else arms)
    ]
    assert d["cases"] == plan
    starts = {}
    for q, r in zip(plan, d["rows"], strict=True):
        assert q == {k: r[k] for k in q}
        verify(r, d["columns"], d["channels"])
        assert len(r["activity"]) == len(r["reads"])
        for v, z in zip(r["samples"], r["points"], strict=True):
            assert v[0] == z[0] and len(v) == 9
            for k in (0, 1):
                c = v[5 + 3 * k]
                assert 0 <= c <= 1 and abs(z[13 + k] - 2.5 * c / (1 + 1.5 * c)) < 1e-6

        assert starts.setdefault(q["form"], r["samples"][0]) == r["samples"][0]
        if q["arm"] == "occluded" or q["form"] == "empty":
            assert not any(any(v) for v in r["activity"])
        records[seed, side, q["form"], q["arm"]] = r
    for col in ["samples", "clips", "reads", "activity", "points", "final"]:
        assert d["rows"][-1][col] == d["rows"][-2][col]
assert len(records) == 60
table, scores = summarize("held-air/", records, pairs, arms, "留出试验")
passed = all(z[k]["reached"] for z in scores.values() for k in ("high", "wide"))
lines = [
    "# 新初态的静态墙绕行与吞咽",
    "",
    "[登记方案](../../retinal/HELD.md) · [开发组](combined.md) · [逐对评分](held-air-scores.json)",
    "",
    "高墙和宽墙均不可越顶。两个时长来自同一次模拟。完整组用局部空气和快速视觉补偿，切断刚毛不改变身体碰撞。",
    "",
    *table,
    "",
    "留出试验" + ("达到" if passed else "未达到") + "全部事前条件。完整组和遮挡组都能无碰绕行时，不能据此证明视觉避免了碰撞。",
]
save(out / "held-air.md", "\n".join(lines) + "\n")
save(
    out / "held-air-scores.json",
    json.dumps(dict(passed=passed, scores=scores), indent=2) + "\n",
)
print("Verified 60 held-out trials", passed)
