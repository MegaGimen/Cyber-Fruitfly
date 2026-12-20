"""Trace the same flight across both faces of the wall before ingestion."""
from pathlib import Path
import hashlib, json, math, sys
from retinal_report import digest

root = Path(__file__).resolve().parents[1]
out = root / "results/life"
h = hashlib.sha256(digest().encode())
field = "--field" in sys.argv
slug = "optic-field" if field else "forage"
folder = root / ("optomotor" if field else "airborne")
files = (
    [
        "field.mjs",
        "FIELD.md",
        "route.mjs",
        "contacts.json",
        "../airborne/bearing.mjs",
        "../airborne/loads.mjs",
        "../airborne/FORAGE.md",
    ]
    if field
    else ["forage.mjs", "FORAGE.md", "bearing.mjs", "loads.mjs", "FOOD.md"]
)
for k in files:
    h.update((folder / k).read_bytes())
d = json.loads((out / (slug + ".json")).read_bytes())
assert d["tag"] == h.hexdigest()
columns = "ms x y z food supported serial wall edge wing roof signal oa upper jump lip".split()
if field:
    columns += "dnR dnL torque vx vy yaw".split()
assert d["columns"] == columns
old = [622081, 687109]
new = [821117, 857137, 911153]
names = dict(
    history="仅移除起飞历史项", intact="保留历史项", noOA="再断 OA", noDN="再断 DNp03", absent="无墙"
)
if field:
    names = dict(combined="视动反馈与罗盘", noContrast="仅解除罗盘压制", noCord="仅视动反馈", off="两项均撤回")
    new = [921193, 952223, 980237]
main = next(iter(names))
plan = [
    dict(seed=s, side=q, arm=a)
    for s in old + new
    for q in [1, -1]
    for a in ([main] if s in old else names)
]
assert d["plan"] == plan and len(d["records"]) <= len(plan)
if "--partial" not in sys.argv:
    assert len(d["records"]) == len(plan)
short = {
    (r["seed"], r["side"]): r
    for r in json.loads(
        (out / ("slip.json" if field else "air-odor.json")).read_bytes()
    )["records"]
    if r["arm"] == main
}
groups = {"early": [], **{k: [] for k in names}}
lines = [
    "# 起飞支路中的气味历史是否妨碍飞行取食",
    "",
    "[事前登记](../../airborne/FORAGE.md) · [完整轨迹](forage.json) · [起飞信号](air-odor.md) · [原对照](air-food.md)",
    "",
    "每场从地面出发，观察 75 秒。移除历史项只改变起飞募集时的输入，保留嗅觉、气味记忆和转向。延长组四个起点已用于定位问题。新初态各测两侧，共六场，按每种条件分别给出。",
    "",
    "| 处理 | 场次 | 起飞 | 清出 | 连续飞过 | 实吞 | 飞过后落地实吞 |",
    "|---|---:|---:|---:|---:|---:|---:|",
]
more = [
    "",
    "| 种子 | 侧 | 处理 | 起飞数 | 触内墙 s | 首次清出 s | 空中清出 s | 该段落地 s | 触唇 s | 首吞 s | 摄入 nL | 完整链 |",
    "|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---|",
]
fmt = lambda t: "—" if t is None else f"{t/1000:.2f}"
winners = set()
after = []
for j, r in enumerate(d["records"]):
    assert {k: r[k] for k in plan[j]} == plan[j]
    s, q, k = r["seed"], r["side"], r["arm"]
    y = r["rows"]
    by = {x[0]: x for x in y}
    z = r["final"]["flies"][0]
    assert (
        r["error"] < 1e-5
        and z["alive"]
        and r["final"]["second"] == 75
        and y[-1][0] == 75000
    )
    assert (
        len(r["events"]) == z["motor"]["sustained"]
        and abs(y[-1][4] - z["consumed"]) < 1e-6
    )
    assert all(len(x) == len(columns) and all(map(math.isfinite, x)) for x in y)
    assert all(
        0 < v[0] - u[0] <= 140 and all(v[i] >= u[i] for i in [4, 7, 8, 9, 10])
        for u, v in zip(y, y[1:])
    )
    if field:
        assert 0 <= r["flightMS"] <= 10000 and r["totalTurn"] >= 0
        if k in ["off", "noContrast"]:
            assert all(v[16:18] == [0, 0] for v in y)
        else:
            assert max(max(v[16:18]) for v in y) > 0
        if s in old:
            ref = short[s, q]
            for x, v in zip(ref["rows"], r["early"], strict=True):
                assert x[:5] + x[18:] == v
            assert [ref[j] for j in ["ms", "turn", "up", "far"]] == [
                r[j] for j in ["flightMS", "totalTurn", "up", "far"]
            ]
    elif s in old:
        for x in short[s, q]["rows"]:
            a = by[x[0]]
            assert x[:5] == a[:5] and [x[9], x[10], x[12], x[13]] == a[11:15]
    if k == "noOA":
        assert all(v[12] == 0 for v in y)
    if k == "absent":
        assert not y[-1][7]
    for key, test in [
        ("meal", lambda a: a[4] >= 1),
        ("clear", lambda a: a[1] > -1.5),
        ("lip", lambda a: a[15] > 0),
        ("sip", lambda a: a[4] > 0),
    ]:
        assert r[key] == next((a[0] for a in y if test(a)), None), key
    if r["sip"] is not None:
        assert r["lip"] is not None and r["lip"] <= r["sip"]
    passes = []
    wins = []
    for i, e in enumerate(r["events"]):
        assert e["serial"] == i + 1
        if e["land"] is not None:
            assert by[e["land"]][5] and e["start"] * 1000 < e["land"]
        if e["pass"] is None:
            continue
        start, stop = e["from"], e["pass"]
        assert (
            e["start"] * 1000 <= start < stop
            and by[start][1] < -5.86
            and by[stop][1] > -1.5
        )
        assert all(
            v[3] >= 4 and not v[5] and v[6] == i + 1 and v[7:11] == by[start][7:11]
            for v in y
            if start <= v[0] <= stop
        )
        passes.append(e)
        if (
            e["land"] is not None
            and r["meal"] is not None
            and stop < e["land"] <= r["sip"]
        ):
            wins.append(e)
    if wins and field:
        last = wins[-1]
        extra = sum(last["land"] < v["start"] * 1000 < r["sip"] for v in r["events"])
        land = by[last["land"]]
        dist = math.hypot(land[1] - 6, land[2] - q * 3.2)
        before = by[r["sip"]]
        delay = (r["sip"] - last["land"]) / 1000
        url = f"https://megagimen.github.io/Cyber-Fruitfly/flight-food.html?seed={s}&side={q}&arm={k}&s={last['pass']/1000:.2f}"
        after.append(
            f"| [{s}，{q}，{names[k]}]({url}) | {dist:.2f} | {delay:.2f} | {extra} | {(before[8]-by[last['pass']][8])/1000:.2f} | {before[9]-by[last['pass']][9]:.2f} |"
        )
    if wins and s in new and k == main:
        winners.add(s)
    g = "early" if s in old else k
    groups[g].append(
        [
            bool(r["events"]),
            r["clear"] is not None,
            bool(passes),
            r["meal"] is not None,
            bool(wins),
        ]
    )
    first = next(iter(wins or passes), {})
    more.append(
        f"| {s} | {q} | {names[k]} | {len(r['events'])} | {y[-1][7]/1000:.2f} | {fmt(r['clear'])} | {fmt(first.get('pass'))} | {fmt(first.get('land'))} | {fmt(r['lip'])} | {fmt(r['sip'])} | {z['consumed']:.2f} | {'是' if wins else '否'} |"
    )
for k, g in groups.items():
    if g:
        lines.append(
            f"| {names.get(k,'延长组')} | {len(g)} | "
            + " | ".join(str(sum(v)) for v in zip(*g))
            + " |"
        )
print("\n".join(lines[8:]))
if "--partial" in sys.argv:
    sys.exit()
lines += [
    "",
    f"新初态的主条件有 {len(winners)} 个不同种子完成整条链。无墙按虚拟截面计算。首次清出不限姿态。连续飞过须在同一段飞行中从近面前进入、离地至少 4 mm，身体和翅无碰撞，越过远面 1.5 mm。完整链要求这一段落地承重后才首次摄食，累计至少 1 nL。没有要求落在果面上，落地后可能步行。",
    *more,
    "",
    f"四场延长均逐点核对前十秒的采样位置、摄入、启动证据、OA、展翼和起跳信号。累计 CPU {sum(r['cpu'] for r in d['records']):.1f} 秒，峰值 {max(r['peakKiB'] for r in d['records'])/1024:.1f} MiB。",
]
if field:
    from statistics import mean

    lines[0] = "# 双眼视觉反馈、罗盘与实际取食"
    lines[
        2
    ] = "[事先登记](../../optomotor/FIELD.md) · [完整轨迹](optic-field.json) · [十秒实验](slip.md)"
    lines[
        4
    ] = "各组从地面自由活动 75 秒。四个延长起点用于开发。新初态各测两侧，每个条件六场。所有处理都保留两触角的气味差，只改变是否让气味差压低罗盘转向，以及是否接通 DNp15。"
    lines[-1] = lines[-1].replace("启动证据、OA、展翼和起跳信号", "DNp15 信号、偏航和逆风位移")
    lines = [x.replace("无墙按虚拟截面计算。", "") for x in lines]
    lines += [
        "",
        "## 前十秒独立比较",
        "",
        "| 条件 | 平均飞行 s | 偏航圈当量 | 逆风 mm | 空中到远面 |",
        "|---|---:|---:|---:|---:|",
    ]
    for k, label in names.items():
        z = [r for r in d["records"] if r["seed"] in new and r["arm"] == k]
        lines.append(
            f"| {label} | {mean(x['flightMS'] for x in z)/1000:.2f} | {mean(x['totalTurn'] for x in z)/math.tau:.2f} | {mean(x['up'] for x in z):.2f} | {sum(x['far'] is not None for x in z)} |"
        )
if field and after:
    lines += [
        "",
        "## 清出后如何到达食物",
        "",
        "这是核对成功样本后增加的描述，不用于改变事前判据。按摄食前最后一次合格清出计算，离果心为该段落地时身体中心的水平距离，果面半径 4.9 mm。外壁和翅接触从清出到初次实吞统计。即使完成事件链也可能在落地后走动或再次飞行。",
        "",
        "| 回放 | 离果心 mm | 落地至初吞 s | 额外离地 | 外壁 s | 等效翅接触量 |",
        "|---|---:|---:|---:|---:|---:|",
        *after,
    ]
text = "\n".join(lines) + "\n"
if "--check" in sys.argv:
    assert (out / (slug + ".md")).read_text() == text
else:
    (out / (slug + ".md")).write_text(text)
