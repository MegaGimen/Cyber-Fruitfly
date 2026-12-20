"""Grade each trial from the time of clearance, landing, and actual intake."""
from pathlib import Path
import json, sys, math, hashlib
from retinal_report import digest

base = Path(__file__).resolve().parents[1]
root = base / "results/life"
h = hashlib.sha256(digest().encode())
for k in ["food.mjs", "FOOD.md", "bearing.mjs", "loads.mjs"]:
    h.update((base / "airborne" / k).read_bytes())
d = json.loads((root / "air-food.json").read_bytes())
assert d["tag"] == h.hexdigest()
names = dict(
    intact="完整",
    occluded="遮挡",
    deafferent="关闭刚毛",
    noDN="关闭 DNp03",
    odorless="去果香",
    prior="原公式",
    absent="无墙",
    maskedAbsent="无墙遮挡",
)
plan = [
    dict(seed=k, side=s, arm=a)
    for k in [622081, 687109]
    for s in (1, -1)
    for a in names
]
assert (
    d["plan"] == plan
    and d["columns"]
    == "ms x y z air supported strike wing food lip energy leftOdor rightOdor yaw".split()
)
records = d["records"]
if "--partial" not in sys.argv:
    assert len(records) == len(plan)
assert len(records) <= len(plan)
lines = [
    "# 从地面到墙后食物",
    "",
    "[登记方案](../../airborne/FOOD.md) · [完整记录](air-food.json) · [空中独立对照](air-load.md)",
    "",
    "每场 75 秒。完整条件在足部有支撑时采用快速补偿视路，飞行时有膨胀方位。实际吞咽达到 1 nL 记为取食。完整链要求在第一次摄入前已在同一段自主飞行中无碰清出、落地承重。无墙沿同一虚拟截面统计。",
    "",
    "| 处理 | 场次 | 有起飞 | 身体撞内墙 | 翅碰内墙 | 到远端 | 空中清出 | 实吞 | 空中清出再落地实吞 |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
]
detail = [
    "",
    "| 种子 | 侧 | 处理 | 起飞数 | 内墙 s | 外壁 s | 清出 s | 空中通过 s | 首触唇 s | 首吞 s | 食物 nL | 末位置 mm | 完整链 |",
    "|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|",
]
fmt = lambda t: "—" if t is None else f"{t/1000:.2f}"
groups = {k: [] for k in names}
for j, r in enumerate(records):
    assert plan[j] == {k: r[k] for k in plan[j]}
    a = r["arm"]
    z = r["final"]["flies"][0]
    events = r["events"]
    assert r["error"] < 1e-5 and z["alive"] and r["final"]["second"] == 75
    assert (
        min(r["peakKiB"], r["elapsed"], r["cpu"]) > 0
        and len(events) == z["motor"]["sustained"]
    )
    if a == "maskedAbsent":
        for k in ("events", "rows", "final"):
            assert r[k] == records[j - 1][k]
    y = r["rows"]
    by = {x[0]: x for x in y}
    assert y[-1][0] == 75000 and all(
        len(x) == 14 and all(map(math.isfinite, x)) for x in y
    )
    assert all(
        0 < v[0] - u[0] <= 140 and u[7] <= v[7] and u[8] <= v[8]
        for u, v in zip(y, y[1:])
    )
    assert abs(y[-1][8] - z["consumed"]) < 1e-6
    for field, test in [
        ("clear", lambda x: x[1] > -1.5),
        ("meal", lambda x: x[8] >= 1),
        ("firstHit", lambda x: x[6] > 0),
    ]:
        assert r[field] == next((x[0] for x in y if test(x)), None), field
    if r["sip"] is not None:
        assert r["lip"] is not None and r["lip"] <= r["sip"] and by[r["sip"]][8] > 0
    if a == "odorless":
        assert all(x[11] == x[12] == 0 for x in y)
    passes = []
    success = False
    for i, e in enumerate(events):
        assert e["serial"] == i + 1
        if e["touch"] is not None:
            assert by[e["touch"]][5] and e["touch"] > e["start"] * 1000
        if e["pass"] is None:
            continue
        start, end = e["from"], e["pass"]
        assert (
            e["start"] * 1000 <= start < end
            and by[start][1] < -5.86
            and by[end][1] > -1.5
        )
        assert all(
            x[3] >= 4
            and x[4] == i + 1
            and not x[5]
            and not x[6]
            and x[7] == by[start][7]
            for x in y
            if start <= x[0] <= end
        )
        passes.append(end)
        if (
            e["touch"] is not None
            and r["meal"] is not None
            and end < e["touch"] <= r["sip"]
        ):
            success = True
    groups[a].append(
        [
            bool(events),
            r["touch"] > 0,
            r["wing"] > 0,
            r["clear"] is not None,
            bool(passes),
            r["meal"] is not None,
            success,
        ]
    )
    detail.append(
        f"| {r['seed']} | {r['side']} | {names[a]} | {len(events)} | {r['touch']/1000:.2f} | {r['edge']/1000:.2f} | {fmt(r['clear'])} | {fmt(passes[0] if passes else None)} | {fmt(r['lip'])} | {fmt(r['sip'])} | {z['consumed']:.2f} | ({z['x']:.2f}, {z['y']:.2f}, {z['z']:.2f}) | {'是' if success else '否'} |"
    )
for k, g in groups.items():
    if not g:
        continue
    lines.append(
        f"| {names[k]} | {len(g)} | " + " | ".join(str(sum(x)) for x in zip(*g)) + " |"
    )
print("\n".join(lines[8:]))
if "--partial" in sys.argv:
    sys.exit()
lines += detail + [
    "",
    f"两个种子各两侧。累计 CPU {sum(r['cpu'] for r in records):.1f} 秒，内存峰值 {max(r['peakKiB']for r in records)/1024:.1f} MiB。到远端只要求中心越过远面 1.5 mm。空中通过还需在通过段离地至少 4 mm，连续无支撑、无身体碰撞、无翅接触。",
]
report = "\n".join(lines) + "\n"
if "--check" in sys.argv:
    assert (root / "air-food.md").read_text() == report
else:
    (root / "air-food.md").write_text(report)
