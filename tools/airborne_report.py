"""Score continuous airborne passage separately from turning away or landing."""
from pathlib import Path
import json, hashlib, math, sys

base = Path(__file__).resolve().parents[1]
out = base / "results/life"
h = hashlib.sha256()
held = "--independent" in sys.argv
angular = held or "--bearing" in sys.argv
slug = "bearing" if angular else "airborne"
files = ["airborne/PLAN.md", "airborne/trial.mjs", "wake/registration.json"]
if angular:
    files += [
        "airborne/BEARING.md",
        "airborne/bearing.mjs",
        "steering/transfer.mjs",
        "steering/field.mjs",
        "steering/inputs.json",
    ]
if held:
    slug = "air-load"
    files += ["airborne/HELD.md", "airborne/loads.mjs"]
for k in files:
    h.update((base / k).read_bytes())
ref = json.loads((out / "airborne.json").read_bytes())
d = json.loads((out / (slug + ".json")).read_bytes())
assert h.hexdigest() == d["tag"]
seeds = [
    314159,
    271828,
    141421,
    173205,
    223607,
    244949,
    264575,
    282843,
    316228,
    331662,
    346410,
    360555,
]
arms = ["intact", "occluded", "deafferent", "absent", "maskedAbsent"]
if angular:
    arms = ["intact", "occluded", "noDN", "central", "static", "deafferent"]
if held:
    seeds = [
        410011,
        420013,
        430019,
        440023,
        450029,
        460031,
        470037,
        480041,
        490043,
        500047,
        510053,
        520059,
    ]
    arms += ["prior", "absent", "maskedAbsent"]
assert d["seeds"] == seeds and d["arms"] == arms
cols = "ms forward side z vx vy speed yaw stroke near front hit rim roof supported flight wingWall wingRoof".split()
assert d["columns"] == cols
names = ["完整", "遮挡", "关闭刚毛", "无墙", "无墙遮挡"]


if angular:
    names = ["方位", "遮挡", "切断 DNp03", "无方位", "保留静态公式", "切断刚毛"]


if held:
    names += ["原公式", "无墙", "无墙遮挡"]


def first(rows, test):
    return next((x[0] for x in rows if test(x)), None)


def score(f, side, q):
    rows = q["rows"]
    assert all(len(x) == len(cols) and all(map(math.isfinite, x)) for x in rows)
    assert rows[0][0] == 0 and rows[-1][0] == 2000
    assert all(x[0] < y[0] for x, y in zip(rows, rows[1:]))
    assert rows[0][15] and not rows[0][14] and 4 <= rows[0][3] <= 34
    assert all(y[15] <= x[15] for x, y in zip(rows, rows[1:]))
    end = first(rows, lambda x: x[14] or not x[15])
    flying = [x for x in rows if end is None or x[0] < end]
    bump = first(flying, lambda x: x[11])
    outer = first(flying, lambda x: x[12] or x[13])
    if q["arm"] in ["absent", "maskedAbsent"]:
        assert not any(x[11] for x in rows)
    else:
        mid = f["mid"] - f["b0"] + 2 * side
        assert all(
            not (9.140001 < x[1] < 12.859999 and abs(x[2] - mid) < 5.359999)
            for x in rows
        )
    clear = first(flying, lambda x: x[1] > 13.5)
    success = clear is not None and all(t is None or t > clear for t in [bump, outer])
    speed = min(x[6] for x in flying if x[0] < (bump or 2001))
    return dict(
        hit=bump,
        other=outer,
        land=end,
        clear=clear,
        success=success,
        slowed=speed < 0.9 * rows[0][6],
        wing=flying[-1][16],
        reverse=any(x[1] < -1.5 for x in flying if x[0] < (bump or 2001)),
    )


def compare(a, b, x, y):
    stop = min(
        v for v in [a["hit"], b["hit"], a["land"], b["land"], 2001] if v is not None
    )
    path = {p[0]: p for p in x["rows"] if p[0] < stop}
    diff = max(
        math.hypot(p[1] - path[p[0]][1], p[2] - path[p[0]][2])
        for p in y["rows"]
        if p[0] in path
    )
    return dict(
        diff=diff,
        win=a["success"] and b["hit"] is not None and diff > 0.25,
        loss=b["success"] and a["hit"] is not None and diff > 0.25,
    )


def loadscore(t, f, z):
    pulse = away = loss = clipped = 0
    contact = rim = None
    for r, v in zip(t["rows"][1:], t["loads"], strict=True):
        assert len(v) == 5 and v[0] == r[0] + f["at"] and all(map(math.isfinite, v))
        assert min(v[1:]) >= 0
        if z["land"] is not None and r[0] >= z["land"]:
            continue
        pulse += v[1]
        away += v[2]
        loss += v[3]
        clipped += v[4]
        if v[1] and contact is None:
            contact = r[0]
        if v[2] and rim is None:
            rim = r[0]
    if t["arm"] in ("absent", "maskedAbsent"):
        assert pulse == 0
    clean = z["success"] and all(v is None or v > z["clear"] for v in [contact, rim])
    z.update(
        pulse=pulse,
        away=away,
        dissipation=loss,
        clips=clipped,
        wingHit=contact,
        rimHit=rim,
        clean=clean,
    )


def early(x, y, a, b):
    gate = min(
        v
        for v in [2001]
        + [z[k] for z in (a, b) for k in ["hit", "other", "land", "wingHit", "rimHit"]]
        if v is not None
    )
    old = {p[0]: p for p in x["rows"] if p[0] < gate}
    delta = max(
        math.hypot(q[1] - old[q[0]][1], q[2] - old[q[0]][2])
        for q in y["rows"]
        if q[0] in old
    )
    return dict(
        delta=delta,
        win=a["clean"] and b["wingHit"] is not None and delta > 0.25,
        loss=b["clean"] and a["wingHit"] is not None and delta > 0.25,
        both=a["clean"] and b["clean"],
    )


data = []
miss = []
assert [r["seed"] for r in d["records"]] == seeds[: len(d["records"])]
if "--partial" not in sys.argv:
    assert len(d["records"]) == len(seeds)
for r in d["records"]:
    f = r["frame"]
    seed = r["seed"]
    assert min(r["cpu"], r["elapsed"], r["peakKiB"]) > 0
    if not f:
        assert not r["conditions"] and r["time"] == 75000
        miss.append(seed)
        continue
    assert f["at"] == r["time"] and f["serial"] == r["starts"] > 0
    assert [q["side"] for q in r["conditions"]] == [1, -1]
    for group in r["conditions"]:
        side = group["side"]
        trials = group["trials"]
        assert [t["arm"] for t in trials] == arms
        assert all(
            t["rows"][0] == trials[0]["rows"][0]
            and t["flightStart"] == trials[0]["flightStart"]
            for t in trials
        )
        if not angular:
            assert trials[-1]["rows"] == trials[-2]["rows"]
        else:
            if held:
                for k in ["loads", "rows", "signals"]:
                    assert trials[-1][k] == trials[-2][k]
            else:
                baseline = ref["records"][seeds.index(seed)]
                assert baseline["frame"] == f
                expected = baseline["conditions"][0 if side == 1 else 1]["trials"][0]
                assert trials[0]["rows"][0] == expected["rows"][0]
            for t in trials:
                if t["arm"] == "prior":
                    continue
                for row, v in zip(t["rows"][1:], t["signals"], strict=True):
                    assert (
                        len(v) == 8
                        and all(map(math.isfinite, v))
                        and v[0] == f["at"] + row[0]
                    )
                    if t["arm"] == "noDN":
                        assert v[4:6] == [0, 0]
                    if t["arm"] == "central":
                        assert v[1] == 0 and v[2] == v[3]
        z = [score(f, side, q) for q in trials]
        extra = {}
        if held:
            for t, a in zip(trials, z, strict=True):
                loadscore(t, f, a)
            extra["wingPairs"] = {
                arms[j]: early(trials[0], trials[j], z[0], z[j]) for j in [1, 2]
            }
        data.append(
            dict(
                seed=seed,
                side=side,
                ms=f["at"],
                scores=dict(zip(arms, z)),
                **extra,
                **compare(z[0], z[1], trials[0], trials[1]),
            )
        )
wins = [u for u in data if u["win"]]
losses = [u for u in data if u["loss"]]
n = len(set(u["seed"] for u in wins))
passed = n >= 2 and len(wins) > len(losses)
print(
    len(data),
    "pairs",
    len(wins),
    "favorable",
    len(losses),
    "reverse",
    n,
    "seeds",
    passed,
)
if "--partial" in sys.argv:
    sys.exit()
lines = [
    "# 已在飞行时遇到新屏障",
    "",
    "[登记方案](../../airborne/PLAN.md) · [原始轨迹](airborne.json) · [各次指标](airborne-scores.json)",
    "",
    "所有昆虫自主离地，只有满足空间要求的时刻才复制状态。每个起点两侧各放一次屏障，各自从同一状态复算五种处理，观察两秒。无食物、无外加风，未用目标追踪。",
    "",
    f"12 个起点中 {12-len(miss)} 个给出合格空中状态。未达到的种子为"
    + ("、".join(map(str, miss)) or "无")
    + f"。共 {len(data)} 个配对。累计 CPU {sum(x['cpu'] for x in d['records']):.2f} 秒，峰值 {max(x['peakKiB'] for x in d['records'])/1024:.1f} MiB。",
    "",
    "| 处理 | 空中撞内墙 | 触外壁或顶 | 翅侧干涉 s | 接触前减速 | 后退超 1.5 mm | 首次支撑或结束原飞行 | 连续净通过 |",
    "|---|---:|---:|---:|---:|---:|---:|---:|",
]
for k, name in zip(arms, names):
    values = [u["scores"][k] for u in data]
    count = lambda key: sum(x[key] is not None for x in values)
    lines.append(
        f"| {name} | {count('hit')} | {count('other')} | {sum(x['wing'] for x in values):.3f} | {sum(x['slowed'] for x in values)} | {sum(x['reverse'] for x in values)} | {count('land')} | {sum(x['success'] for x in values)} |"
    )
lines += [
    "",
    "只统计从投放到第一次承重或本次飞行结束之前的记录。减速表示水平速率在撞内墙前曾降到初始的九成以下。后退按起点主轴反向位移判定。两者均为描述量。通过要求身体中心清出远面 1.5 mm，在此之前没有撞内外墙和触顶。另列翅干涉，不能保证整片翅都没有接触。无墙组按同一虚拟截面计算。",
    "",
    "| 种子 | 起点 ms | 侧 | 完整撞击 ms | 遮挡撞击 ms | 完整通过 | 遮挡通过 | 提前差异 mm | 配对 |",
    "|---|---:|---:|---:|---:|---|---|---:|---|",
]
for u in data:
    a, b = [u["scores"][k] for k in arms[:2]]
    flag = "正向" if u["win"] else "反向" if u["loss"] else "—"
    lines.append(
        f"| {u['seed']} | {u['ms']} | {u['side']} | {a['hit'] or '—'} | {b['hit'] or '—'} | {'是' if a['success'] else '否'} | {'是' if b['success'] else '否'} | {u['diff']:.3f} | {flag} |"
    )
lines += [
    "",
    f"正向 {len(wins)} 对，涉及 {n} 个种子，反向 {len(losses)} 对。"
    + ("达到" if passed else "未达到")
    + "多只主动避让的事前条件。要计入正向，完整组须连续绕过，遮挡组在原次飞行中实际撞击，且双方较早接触或结束飞行之前已出现超过 0.25 mm 的水平差异。若两侧都只是掉头，不能算绕行。",
]
if angular:
    lines[0] = "# 空中膨胀方位与 DNp03"
    lines[
        2
    ] = "[补充方案](../../airborne/BEARING.md) · [两侧神经活动](bearing.json) · [评分](bearing-scores.json) · [原始试验](airborne.md)"
    lines[4] = lines[4].replace("五种", "六种")
    lines += [
        "",
        "方位组撤去静态转向公式，保留原飞行回路。神经读数依次是时间、方位、左右视觉膨胀、左右 DNp03、左右 DNa04。以下比较两个方向和断路，不把神经响应本身算成成功。",
        "",
        "| 处理 | 单次最大左右 DNp03 差的均值 | 单次最大左右 DNa04 差的均值 |",
        "|---|---:|---:|",
    ]
    for j, name in enumerate(names):
        if arms[j] == "prior":
            continue
        vals = [
            g["trials"][j]["signals"] for r in d["records"] for g in r["conditions"]
        ]
        gap = lambda k: sum(max(abs(v[k] - v[k + 1]) for v in a) for a in vals) / len(
            vals
        )
        lines.append(f"| {name} | {gap(4):.5f} | {gap(6):.5f} |")
if held:
    lines[0] = "# 空中屏障独立试验"
    lines[
        2
    ] = "[登记方案](../../airborne/HELD.md) · [原始记录](air-load.json) · [逐对评分](air-load-scores.json)"
    lines[4] = lines[4].replace("六种", "九种")
    lines += [
        "",
        "## 翅接触的独立判据",
        "",
        "表中等效接触量由每次翼扫插值得到，可能为小数。只计原次飞行。外界列含房间边界和顶。无翅碰清出只统计通过前没有任何翼部负荷、躯干接触或落地的轨迹。无墙两组逐点复核一致。",
        "",
        "| 处理 | 碰内墙的场次 | 内墙等效接触量 | 外界等效接触量 | 无翅碰清出 |",
        "|---|---:|---:|---:|---:|",
    ]
    for k, label in zip(arms, names):
        a = [q["scores"][k] for q in data]
        lines.append(
            f"| {label} | {sum(z['pulse']>0 for z in a)} | {sum(z['pulse'] for z in a):.3f} | {sum(z['away'] for z in a):.3f} | {sum(z['clean'] for z in a)} |"
        )
    both = True
    for k in ["occluded", "noDN"]:
        picks = [u for u in data if u["wingPairs"][k]["win"]]
        inverse = sum(u["wingPairs"][k]["loss"] for u in data)
        count = len(set(u["seed"] for u in picks))
        both = both and count >= 2 and len(picks) > inverse
        lines += [
            "",
            f"对照为{names[arms.index(k)]}时，正向 {len(picks)} 对，来自 {count} 个种子，反向 {inverse} 对，两者均无翅碰通过 {sum(u['wingPairs'][k]['both'] for u in data)} 对。",
        ]
    lines += ["", ("达到" if both else "未达到") + "两项独立翅接触比较的登记条件。身体撞墙的判据仍在上方单列。"]
for file, body in [
    (slug + ".md", "\n".join(lines) + "\n"),
    (
        slug + "-scores.json",
        json.dumps(dict(missing=miss, pairs=data, passed=passed), indent=2) + "\n",
    ),
]:
    if "--check" in sys.argv:
        assert (out / file).read_text() == body
    else:
        (out / file).write_text(body)
