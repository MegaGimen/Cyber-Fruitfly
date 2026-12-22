"""Report archived model behavior. The scoring code never runs in the room."""
import json, sys
from pathlib import Path
from statistics import median

root = Path(__file__).resolve().parents[1]
folder = root / "results/unified/social"


def data(name):
    return json.loads((folder / (name + ".json")).read_text())


def hits(items):
    return sum(x["first"] is not None for x in items)


age = data("maturation")
pairs = data("maturation_pairs")
prior = data("../maturation_pairs")
rivals = data("rivals")
life = data("../lineage")
competition = data("competition")
previous = data("../competition")
assert pairs["samples"] == prior["samples"] and pairs["arms"] == prior["arms"]
assert len(pairs["rows"]) == len(prior["rows"]) == 10
assert len(data("sight")["rows"]) == 16
assert len(age["rows"]) == 13 and len(rivals) == 9
assert len(competition["rows"]) == 12 and competition["plan"] == previous["plan"]
assert life["complete"] and len(life["history"]) == 451
assert all(r["error"] < 1e-5 for r in life["history"])
h = life["history"]
assert h[0]["transfer"] == h[0]["stored"] == h[0]["used"] == h[0]["laid"] == 0
assert h[-1]["laid"] == len(life["eggs"])
for p in h[:7]:
    f = competition["rows"][0]["history"][int(p["t"])]["flies"]
    assert p["adults"] == [
        [a[k] for k in ["alive", "energy", "water", "foodNL", "waterNL", "flights"]]
        for a in f
    ]
s = """# 统一观察室 · 同伴、资源和后代

[实验约定](../../../unified/social-plan.md) · [论文与实现](../../../essay.md#community) · [发育与产卵记录](../lineage.json)

## 生殖链

默认果园 4119 从未交配的一雄一雌开始，雌性有三枚成熟卵，无储精。两只亲代的感觉、身体和控制器连续运行 4500 秒。前一分钟的共同采样点与短窗复验逐项相等。接合读数记录到 10 ms，生殖账目每 10 秒采样。

"""
for e in life["attempts"]:
    s += f"- {e['at']:.2f} 秒{'接合' if e['locked'] else '分离'}，已转移 {e['sperm']} 个模型精子。\n"
for label, key in [
    ("接收", "transfer"),
    ("储存", "stored"),
    ("受精", "used"),
    ("产卵", "laid"),
]:
    first = next((p["t"] for p in h if p[key] > 0), None)
    s += f"- {label}首次见于 {first} 秒采样。\n" if first else f"- 观察期未见{label}。\n"
for sex, (alive, e, w, f, d, n) in zip(["雄", "雌"], h[-1]["adults"]):
    s += f"- {sex}蝇{'仍存活' if alive else '已死亡'}，能量 {e:.3f}、体水 {w:.3f}、摄入果汁 {f:.2f} nL、纯水 {d:.2f} nL，离地 {n} 次。\n"
s += """
### 子代分养

每枚卵原样复制到独立培养环境，母体编号、位置、受精状态和已经抽取的卵期时长都保留。发育时钟沿用亲代时间，不继承亲代运动噪声。没有成虫时快进到下一发育事件或一小时后。羽化个体使用同一 10 ms 身体与神经模型。该步骤不能证明亲子混养、第二代繁殖或跨代自持。

"""
names = ["卵", "一龄", "二龄", "三龄", "蛹", "羽化", "未受精", "未孵化", "未羽化"]
for i, entry in enumerate(life["eggs"]):
    e = entry["egg"]
    assert e["mother"] == 2
    s += f"第 {i+1} 枚在 {entry['at']:.2f} 秒产下，位置 ({e['x']:.2f}, {e['y']:.2f}) mm。"
    s += (
        "、".join(
            f"{t['age']/3600:.2f} 小时{names[t['stage']]}" for t in entry["transitions"]
        )
        + "。"
    )
    if "child" in entry:
        c = entry["child"]
        assert c["error"] < 1e-5 and 29.99 < c["elapsed"] < 30.01
        s += f"子代{'雄' if c['sex']=='M' else '雌'}蝇运行 30 秒，净位移 {c['distance']:.2f} mm，果汁 {c['food']:.2f} nL，水 {c['water']:.2f} nL，离地 {c['air']} 次。"
    s += "\n\n"
s += """
## 近距跟随

[镜像测试](sight.json)在四种距离、四个偏角检查 80 ms 后真实转动方向，另有遮挡测试。保留[原版](../maturation_pairs.json)与[新版](maturation_pairs.json)相同物体、雌性卵数、十种初态和 12 秒时长。前四组参与过排错，后六组为同一轮复测。一次接合不代表已成功授精。

|雌性条件|旧版|新版|新版接合时间，秒，按原始顺序|
|---|---:|---:|---|
"""
for j, name in enumerate(["18 小时", "36 小时", "36 小时阻断 LKR", "96 小时"]):
    old = [row[j] for row in prior["rows"]]
    new = [row[j] for row in pairs["rows"]]
    s += (
        f"|{name}|{hits(old)}/10|{hits(new)}/10|"
        + "、".join("—" if z["first"] is None else "%.2f" % z["first"] for z in new)
        + "|\n"
    )
s += """
[性成熟复验](maturation.json)追加四个未用于调节的种子。每个条件 3 秒，短窗计数不能推算长期概率。[调节前失败](failed-age.txt)保留。成虫求偶对照与受体干预的机械条件相同。

|新种子条件|鸣唱|接合|
|---|---:|---:|
"""
for i, (idx, hours, arm) in enumerate(age["cases"]):
    rows = [r[i] for r in age["rows"][9:]]
    label = " ".join(f"{k}={v}" for k, v in arm.items())
    s += f"|{'雌' if idx else '雄'} {hours} h {label}|{sum(q['peak'][1]>.2 for q in rows)}/4|{sum(q['contact'] is not None for q in rows)}/4|\n"
s += """
## 同性互动

[前扑与轨迹](rivals.json)每组 3 秒。九种初态包括前五个开发组和四个新初态。三蝇组中初次拉大间距导致个体与墙重叠，该配置无法启动。复测保留间距、角度和墙，将必要的双雄初始位置整体左移。肌肉发力超过 0.32 计一次，接触表示发力期间至少一帧发生身体接触。两个个体同时发力分别计数。持续到窗口边缘的脉冲不参与时长中位数。既往暴露仅代表气味史。

|条件|开发组次数|新四组次数|新四组有接触|新四组中位 ms|
|---|---:|---:|---:|---:|
"""
for j, name in enumerate(
    [
        "双雄",
        "既往暴露",
        "暴露期阻断 Or65a",
        "阻断 Or67d",
        "阻断 Gr32a",
        "阻断 CAP",
        "阻断 MAP",
        "阻断发力",
        "去除两种雄性化学信号",
        "两雄一雌",
        "阻断 Tk 样调制",
    ]
):
    pulses = [[p for a in r[j]["stats"] for p in a["swings"]] for r in rivals]
    test = sum(pulses[5:], [])
    lengths = [p["ms"] for p in test if p["ms"] + p["start"] <= 3000]
    s += f"|{name}|{sum(map(len,pulses[:5]))}|{len(test)}|{sum(p['touch'] for p in test)}|{median(lengths) if lengths else '—'}|\n"


def coincident(groups):
    total = sync = 0
    for r in groups:
        l, h = [{z["start"] for z in v["swings"]} for v in r[0]["stats"]]
        total += len(l | h)
        sync += len(l & h)
    return f"{sync}/{total}"


s += f"\n按两只个体的发力起始帧取并集，计算其中完全同时起始的比例。初版五组 {coincident(data('synchronous'))}，修改后的相同五组 {coincident(rivals[:5])}，四组新初态 {coincident(rivals[5:])}。\n"
s += """
## 食水与求偶

[同一果园](competition.json)每种初态 60 秒，只更改雄性储备。旧版[对照](../competition.json)和新版都记录雄性实际吞下量。每组三种行为可以同时出现。

|初态|种子|果汁 nL|纯水 nL|接合|离地|记忆写入|
|---|---:|---:|---:|---|---:|---:|
"""
for r in competition["rows"]:
    a = r["history"][-1]["flies"][0]
    s += f"|{r['id']}|{r['seed']}|{a['foodNL']:.2f}|{a['waterNL']:.2f}|{'有' if r['events'] else '无'}|{a['flights']}|{a['writes']}|\n"
s += """
## 复飞检查

[独立放置](dispersion.json)使用与果园相同的食水和障碍，分别放单只、近距离和远距离的个体。已交配雌性从 4000 个模型精子、其中 800 个已储存及一单位精液信号开始。雄性从标准未交配状态开始。属于新初态，不能当成真实分离后的连续记录。每组 60 秒。近距按间隔小于 4 mm 累计。

|配置|离地次数|落地次数|移动路程 mm|近距 s|最大间距 mm|
|---|---|---|---|---:|---:|
"""
for row in data("dispersion"):
    d = row["d"]
    name = "单雌" if d is None else ("单雄" if d == 0 else f"间隔 {d} mm")
    s += f"|{name}|" + "".join(
        "、".join(str(round(r[k], 1)) for r in row["record"]) + "|"
        for k in ("air", "landed", "walk")
    )
    s += f"{row['close']*.01:.2f}|{row['far']:.2f}|\n" if d else "—|—|\n"
s += """
同伴视觉分离改变了接近、惊跳和离地。求偶进展不能抵消重复饮水或复飞失败。新版本还没有完成 G2 的两昼夜新布局验收。
"""
flights = data("flight")
single, screen, pool = flights
s += f"""
[单只对照](flight.json)中，开阔地个体 60 秒内离地 {len(single['flights'])} 次，落地 {single['landings']} 次，最高 {single['height']:.2f} mm。墙后食物场景吞下 {screen['food']:.2f} nL 果汁，水源与果汁场景吞下 {pool['water']:.2f} nL 纯水。不同场景的营养和布局不完全相同。不能由此断言某一条神经支路单独造成复飞差异。
"""
s += """
## 口渴与同伴竞争的断路对照

[分步记录](thirst.json)沿用四组口渴初态，各运行前 12 秒。原模型只有 4119 接近纯水并完成吞咽。三组未喝水的个体在该短窗内水味觉足部与唇部接触均为零。两组出现接合。阻断 P1 后没有一个个体喝水。阻断视觉追踪后，原来成功的 4119 不再喝水，另两组喝到水。断路改变了轨迹，但不能由此把失败归因于单一求偶开关。各项干预只用于试验，没有在网页停用这些回路。
"""
checks = data("thirst")
assert len(checks) == 12
for arm, n in [("intact", 1), ("P1", 0), ("track", 2)]:
    group = [q for q in checks if q["arm"] == arm]
    assert len(group) == 4 and sum(q["waterNL"] > 0 for q in group) == n
    if arm == "intact":
        assert all(q["waterNL"] or (q["lip"] == q["foot"] == 0) for q in group)
out = folder / "README.md"
if "--check" in sys.argv:
    assert s == out.read_text()
else:
    out.write_text(s)
