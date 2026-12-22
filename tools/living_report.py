"""Rebuild independent observation-room checks, without steering the simulation."""
from chemical_report import read, save, row, cell
from pathlib import Path
import math, sys, json, hashlib
from statistics import mean, median
from collections import Counter

SEEDS = [4119, 105821, 271723, 891211]
LABELS = dict(
    orchard="饱足，有同伴",
    hungry="饥饿，有同伴",
    thirst="口渴，有同伴",
    orchardSolo="饱足，单只",
    hungrySolo="饥饿，单只",
    thirstSolo="口渴，单只",
    fruit="单侧果汁",
    pool="水源和果汁",
    screen="墙后果实",
    open="开阔地，储能 0.49",
    openFed="开阔地，储能 0.89",
)


def check_numeric(s):
    if isinstance(s, list):
        for v in s:
            check_numeric(v)
    if isinstance(s, dict):
        for v in s.values():
            check_numeric(v)
    if isinstance(s, (float, int)):
        assert math.isfinite(s)


def resources():
    q = read("resources")
    check_numeric(q)
    assert [(x["seed"], x["id"]) for x in q] == [(v, k) for v in SEEDS for k in LABELS]
    for x in q:
        assert x["ms"] == 60000 and x["error"] < 1e-5
        hs = x["history"]
        assert [p["ms"] for p in hs] == [4500, 12000, 24000, 36000, 48000, 60000]
        assert all(
            len(p["flies"]) == (2 if x["id"] in ["orchard", "hungry", "thirst"] else 1)
            for p in hs
        )
        for a, b in zip(hs, hs[1:]):
            for i, u in enumerate(a["flies"]):
                for k in ["fruit", "drink", "landings", "flights", "relaunched"]:
                    assert b["flies"][i][k] >= u[k] >= 0
            assert all(b["tally"][k] >= u >= 0 for k, u in a["tally"].items())
        for p in hs:
            if p["flies"][0]["drink"] > 0:
                assert (
                    p["tally"]["lip"]
                    and x["onset"]["lip"] <= x["onset"]["water"] <= p["ms"]
                )
        assert all(p["spikes"] == 0 for p in hs)
    return q


def sec(when):
    return "—" if when is None else f"{when/1000:.2f}"


def food():
    trials = resources()
    s = """# 饥渴、同伴与离地的同场复测

[实验约定](../../../unified/living-plan.md) · [44 场逐项记录](resources.json) · [起飞信号](LIFT.md) · [化学投射](README.md)

使用提交 `5c46765` 的同一套动力学。每场 60 秒，同一雄蝇的四种随机初态沿用历史实验，均已用于诊断。每组分别列果汁和单独饮水量，单位 nL，顺序为 4119、105821、271723、891211。发生过即算一次有该事件的场次。计数分母均为 4。雌蝇各自的摄入与位置包含在原始记录中。

|场景|果汁 nL|纯水 nL|接合场次|离地场次|承重后复飞场次|
|---|---|---|---:|---:|---:|
"""
    for k, v in LABELS.items():
        h = [x["history"][-1] for x in trials if x["id"] == k]
        males = [a["flies"][0] for a in h]
        amounts = lambda key: cell(f"{b[key]:.1f}" for b in males)
        count = lambda key: sum(b[key] > 0 for b in males)
        s += row(
            v,
            amounts("fruit"),
            amounts("drink"),
            sum(x["tally"]["engaged"] > 0 for x in h),
            count("flights"),
            count("relaunched"),
        )
    s += """
## 四对口渴果园

距离按雄蝇身体参考点到水盘中心的三维距离减半径计算。负值表示已到半径以内。口器和脚的接触另算。唇部碰水不保证吞水。泵动要求碰水时泵驱动大于 0.2。接合时长和鸣唱时长均以 10 ms 为单位累计，表内为秒。鸣唱指翼肌模型的振动输出超过 0.2。

|种子|同伴|最近距离 mm|首次触足 s|首次触唇 s|首次泵动 s|首次吞水 s|纯水 nL|接合 s|鸣唱 s|
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
"""
    for x in trials:
        if x["id"] not in ("thirst", "thirstSolo"):
            continue
        v = x["history"][-1]
        t = v["tally"]
        s += row(
            x["seed"],
            "有" if len(v["flies"]) == 2 else "无",
            f"{x['depth']['water']:.2f}",
            *(sec(x["onset"].get(k)) for k in ("foot", "lip", "pump", "water")),
            f"{v['flies'][0]['drink']:.2f}",
            f"{t['engaged']/100:.2f}",
            f"{t['song']/100:.2f}",
        )
    s += """
有同伴时 1/4 吞水，单只时 4/4 吞水。三个失败个体都没有触水。105821 和 891211 在开场后约一秒接合，4119 未接合，走动时距水盘最近也有 5.04 mm。271723 同时有鸣唱和吞水记录。移除同伴会同时改变接触、视觉、气味、双体求解和随机流的消耗。因此不能仅凭这张表归因到一种信号。

## 墙后果实

墙的横坐标范围是 −6 至 −4 mm，纵坐标为 −9 至 2.5 mm，高 22 mm。起点位于墙左侧，水果在右侧。逐步核对身体参考点没有穿墙。取第一次穿越墙体横坐标中线的时刻，另列吞下果汁的时刻。这一记录说明可从地面绕行，没有加入遮挡或碰撞对照，不能证明每次都是主动视觉避障。

|种子|中线时刻 s|纵坐标 mm|高度 mm|首次吞果汁 s|吞入 nL|
|---:|---:|---:|---:|---:|---:|
"""
    for x in trials:
        if x["id"] != "screen":
            continue
        (tm, y, z), *_ = x["crossings"]
        assert (y > 2.5 or y < -9 or z >= 22) and tm < x["onset"]["fruit"]
        s += row(
            x["seed"],
            sec(tm),
            f"{y:.2f}",
            f"{z:.2f}",
            sec(x["onset"].get("fruit")),
            f"{x['history'][-1]['flies'][0]['fruit']:.2f}",
        )
    alive = sum(a["alive"] for x in trials for a in x["history"][-1]["flies"])
    s += f"""
各场末共 {alive}/56 只成虫存活，最大账目误差 {max(x['error']for x in trials):.3g}。同伴场雄蝇的全图 pC1 采样累计均为零。单只条件没有其他成虫，未实例化多体社交全图，不能把单只记录里的零解释成神经测量。短窗结果无法判断跨昼夜补给与繁殖。
"""
    save("RESOURCES.md", s)


def lift():
    t = read("lift")
    check_numeric(t)
    data = {(v["seed"], v["id"]): v for v in resources()}
    assert len(t) == 8 and [(v["seed"], v["id"]) for v in t] == [
        (k, c) for k in SEEDS for c in ["open", "openFed"]
    ]
    s = """# 同一开阔地的起飞信号

[44 场对照](RESOURCES.md) · [独立重算的八份记录](lift.json) · [起飞依据](../../../essay.md#91-自主起飞的证据和假设) · [离地判据](../../../observe/world/flights.mjs)

初始储能取 0.49 或 0.89，其他设置与开阔地一致。每场 60 秒。分别读取[启动回路](../../../motor/initiation.mjs)的调制量、22 个候选下行细胞的平均活动、胸部动力肌、两边跳肌、气动力和真实位移。表中「启动」是该下行群平均活动的峰值。跳肌计数是两侧跳肌运动神经元脉冲合计。气动力是[近地气动修正](../../../wake/field.mjs)后作用于身体的垂直合力，包含身体承受的压力，与仅翅部受力的数值不同。「超重力」是合力持续大于 9.66 µN 的最长时段。

|种子|储能|输入峰值|OA 峰值|启动峰值|跳肌脉冲|峰值 µN|超重力 ms|最高 mm|离地|接地|承重后复飞|
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
"""
    for x in t:
        q = data[x["seed"], x["id"]]
        v = q["history"][-1]["flies"][0]
        p = x["peaks"]
        assert x["weight"] == 0.98462147 * 9.81
        assert (x["flights"], x["landings"], x["repeat"], p["z"]) == (
            v["flights"],
            v["landings"],
            v["relaunched"],
            q["maxHeight"],
        )
        assert abs(x["points"][-1]["energy"] - v["energy"]) < 1e-8
        s += row(
            x["seed"],
            0.49 if x["id"] == "open" else 0.89,
            *(f"{p[b]:.5f}" for b in ["evidence", "oa", "candidateDN"]),
            p["tdt"],
            f"{p['force']:.3f}",
            x["longest"]["aboveWeight"],
            f"{p['z']:.3f}",
            x["flights"],
            x["landings"],
            x["repeat"],
        )
    s += """
四只饱足雄蝇都有短促翼肌脉冲，气动力曾超过重力 10–20 ms，最高离地不足 0.05 mm。启动支路候选群和跳肌均为零。储能较低的四只均出现跳肌脉冲、持续飞行与承重后复飞。运动判据要求持续无支撑的有效拍翅、垂直位移和气动冲量，短暂卸载不会记作持续飞行。

**证据边界**　这里的 OA 是原有局部模型对 37 颗标注细胞施加的共同调制值，输入中含手工估计的饥饿等项，转换中心 0.73 也未实测。下行解剖有据，不能从差异反推出活体饱足时必然不起飞。现象在这四个种子里一致，应继续检查真实上游输入和时间常数。没有通过调低飞行标准或在地面停留后强制发出起飞指令修正。
"""
    save("LIFT.md", s)


ARMS = {
    "intact": "完整",
    "P1": "关闭局部 P1",
    "track": "断开两组追逐投射",
    "joint": "两者都关闭",
    "VA1v_adPN": "沉默 8 颗 VA1v_adPN",
    "Or47b": "去除 Or47b 传入",
    "restore": "完整重跑",
}


def choice(minute=False):
    groups = read("choice")
    spans = [(12, groups)]
    if minute:
        spans.append((60, read("choice_minute")))
    s = """# 口渴与求偶的配对干预

[约定](../../../unified/living-plan.md) · [原有 60 秒观察](RESOURCES.md) · [12 秒干预](choice.json)"""
    if minute:
        s += " · [全部延长至 60 秒](choice_minute.json)"
    s += """

四组历史种子，顺序为 4119、105821、271723、891211。水盘、墙体和两只成虫的初始状态相同。记录从 50 ms 开始，最初一秒内每 50 ms，之后每 500 ms。摄入、触足、触唇、泵动、鸣唱和接合累计值按 10 ms 的物理步长记录。单次干预从初态重新计算。恢复对照在第一步前移除干预，不能据此判断个体是否能在中途中断后恢复。

**操作的含义**　P1 是局部求偶变量。追逐投射指 LC10a 经过 AOTU019、AOTU025 的局部通道，不删除视野、触角或同伴，也不关闭其余所有视觉输入。VA1v_adPN 是全图神经元沉默，Or47b 干预移除感觉电流。干预只用于定位问题，不进入普通场景。"""
    for secn, data in spans:
        check_numeric(data)
        assert [(x["seed"], x["arm"]) for x in data] == [
            (i, j) for i in SEEDS for j in ARMS
        ]
        out = {}
        for i, r in enumerate(data):
            hs = r["samples"]
            assert [s["ms"] for s in hs] == list(range(50, 1000, 50)) + list(
                range(1000, secn * 1000 + 1, 500)
            )
            assert hs[: len(groups[i]["samples"])] == groups[i]["samples"]
            assert all(a["sp"] == 0 for a in hs)
            for a, b in zip(hs, hs[1:]):
                assert all(a[k] <= b[k] for k in ["water", "food", "orn", "pn"])
            if r["arm"] == "restore":
                assert {**r, "arm": "intact"} == data[i - 6]
            out.setdefault(r["arm"], []).append(hs[-1])
        s += f"""

## 开场后 {secn} 秒

|干预|各组吞水量 nL|有摄入|触足|触唇|鸣唱过|接合过|VA1v_adPN 累计脉冲|
|---|---|---:|---:|---:|---:|---:|---|
"""
        for k, name in ARMS.items():
            a = out[k]
            s += row(
                name,
                cell(f"{x['water']:.2f}" for x in a),
                sum(x["water"] > 0 for x in a),
                *(
                    sum(x["t"][z] > 0 for x in a)
                    for z in ("foot", "lip", "song", "engaged")
                ),
                cell(x["pn"] for x in a),
            )
        s += """
|种子|干预|距盘边最近 mm|首次触足 s|首次触唇 s|首次泵动 s|首次摄入 s|吞水 nL|接合 s|
|---:|---|---:|---:|---:|---:|---:|---:|---:|
"""
        for r in data:
            z = r["samples"][-1]
            s += row(
                r["seed"],
                ARMS[r["arm"]],
                f"{z['depth']:.2f}",
                *(sec(r["first"].get(k)) for k in ("foot", "lip", "pump", "drink")),
                f"{z['water']:.2f}",
                f"{z['t']['engaged']/100:.2f}",
            )
        ok = sum(
            all(
                x["observed"] == y["observed"]
                for x, y in zip(data[j + 4]["samples"], data[j + 5]["samples"])
            )
            for j in range(0, 28, 7)
        )
        s += f"""
VA1v_adPN 沉默与阻断 Or47b 后，{ok}/4 组有相同的两只成虫位置采样。全图 pC1 群在本窗口的所有条件累计为零。完整重跑与原试验的全部存档采样逐项相符。"""
    s += """

12 秒内 4119 仅关局部 P1 时喝到水，另三个种子反而仅关两组追逐输出就有摄入。这些方向并不一致。原始 60 秒试验的 271723 第一次吞水在 14.73 秒，超过短窗。不能由一次干预得出实蝇口渴时必然压低求偶，或用摄入率决定哪些通路该永久删除。
"""
    save("CHOICE.md", s)


if __name__ == "__main__":
    food()
    lift()
    if "--choice" in sys.argv or "--minute" in sys.argv:
        choice("--minute" in sys.argv)
