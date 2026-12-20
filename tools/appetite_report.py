"""Check every source, contact time and lesion comparison used in the case study."""
from pathlib import Path
import sys, json, math

R = Path(__file__).resolve().parents[1]
P = R / "results/habitat"
read = lambda name: json.loads((P / (name + "-3-02.json")).read_bytes())
study = read("choice")
short = read("approach")
assert (
    study["revision"] == short["revision"]
    and study["id"] == short["id"] == "3-02-normal"
)
assert study["matched"][0] == short["start"] and short["span"] == 12
lock = json.loads((R / "results/cohort/frozen.json").read_bytes())
assert lock["revision"] == study["revision"]
cfg = next(x["cfg"] for x in lock["cases"] if x["id"] == study["id"])
assert all(
    (s["x"], s["y"], s["pure"]) == (v["x"], v["y"], v["pure"])
    for s, v in zip(study["sources"], cfg["food"], strict=True)
)
src = R / "results/cohort/3-02-normal.json"
data = json.loads(src.read_bytes())
assert data["status"] == "finished" and data["state"]["ms"] == 172800000
assert (
    data["id"] == study["id"]
    and data["cfg"] == cfg
    and data["revision"] == study["revision"]
)
assert study["matched"] == data["trace"][12:15]
life = data["state"]["flies"][0]
records = {q["arm"]: q for q in short["rows"]}
assert set(records) == {"intact", "BiT", "Nan", "MN9", "restore"}
assert {**records["intact"], "arm": "restore"} == records["restore"]
for mode, v in records.items():
    assert v["maxError"] < 1e-5 and v["history"][-1][0] == 12
    assert all(
        len(row) == len(short["columns"]) and all(map(math.isfinite, row))
        for row in v["history"]
    )
    if v["food"] > 0:
        assert v["lip"] > 0 and v["tip"] <= 0.25 and v["first"] >= v["entry"]
    if not v["lip"]:
        assert v["entry"] is None and not v["food"] and not v["water"]
assert records["intact"]["foot"] > 0 and not records["intact"]["lip"]
assert records["BiT"]["food"] > 0
trace = [dict(zip(study["columns"], row, strict=True)) for row in study["readings"]]
markers = {
    k: trace[m["row"]]
    for m in study["markers"]
    for k in m["labels"]
    if k in ["water", "sugar"]
}
assert all(
    x["time"] < y["time"] and x["food"] <= y["food"] and x["waterNL"] <= y["waterNL"]
    for x, y in zip(trace, trace[1:])
)
assert all(
    t["lipTouch"] > 0 and t["source"] >= 0 for t in trace if t["deltaDraw"] > 1e-6
)
water, sugar = markers["water"], markers["sugar"]
assert abs(life["firstFood"] - sugar["time"]) < 1e-6
assert abs(life["firstWater"] - water["time"]) < 1e-6
assert life["meals"] == 9 and life["drinks"] == 3
assert (
    study["contacts"][2]["draw"]
    <= water["time"]
    < study["contacts"][0]["draw"]
    <= sugar["time"]
)
assert water["deltaWater"] > 0 and water["food"] == 0 and sugar["deltaFood"] > 0
assert study["contacts"][1] == {}
assert trace[-1]["time"] == 4200 and trace[-1]["waterNL"] > 0 and trace[-1]["food"] > 0
s = lambda n: "—" if n is None else f"{n:.2f}"
lines = [
    "# 一次先碰到糖液、后来先喝水的记录",
    "",
    "[原样运行](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=3-02-normal) · [连续读数](choice-3-02.json) · [同起点的五种处理](approach-3-02.json) · [程序](../../appetite/diagnose.mjs)",
    "",
    "观察到场地三第 2 号个体在第一个小时内曾进入糖液范围却没有摄入，故选这一段进行事后机制核查。复制第 3,600 秒的同一个体，只改变其中一项干预。没有改动正式试验或把结果写回去。它是单例，不能用来估计总体偏好。",
    "",
    "## 此后 12 秒内发生了什么",
    "",
    "足部甜味是前足糖刺激非零的总时长。高度为模拟唇瓣最低高度，必须不高于 0.25 mm 并且平面位置在液滴内才可能接触。MN9 读数、口器伸出和实际进入消化道的液量分开记录。",
    "",
    "| 处理 | 甜味足触 s | 唇触 s | 最低唇高 mm | MN9 峰值 | 口器伸出峰值 | 首次抽入 s | 首次吞咽 s | 吞入糖液 nL |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
]
for name, label in [
    ("intact", "完整"),
    ("BiT", "关闭 BiT"),
    ("Nan", "关闭 Nan"),
    ("MN9", "关闭 MN9"),
    ("restore", "完整组重跑"),
]:
    q = records[name]
    lines.append(
        f"| {label} | {q['foot']:.2f} | {q['lip']:.2f} | {q['tip']:.3f} | {q['maxMN']:.3f} | {q['peakHinge']:.3f} | {s(q['entry'])} | {s(q['first'])} | {q['food']:.2f} |"
    )
lines += [
    "",
    "关掉通路后没有清空已存在的神经活动，因而 MN9 断路组开始时可保留先前活动的衰减尾部。BiT 也能影响接触、移动和内分泌，不能把全部变化归给某一个末端突触。完整组重跑恢复到原有位置和读数。",
    "",
    f"## 不干预的连续十分钟",
    "",
    f"第 {study['contacts'][2]['draw']:.2f} 秒唇瓣触水并抽入，第 {water['time']:.2f} 秒首次咽入。另一个糖源在第 {study['contacts'][0]['draw']:.2f} 秒首次抽入，第 {sugar['time']:.2f} 秒开始吞咽。这两个时段相隔约 {sugar['time']-water['time']:.1f} 秒。",
    "",
    "| 自开始 s | 体水 | 能量 | 饥饿 | 渴感 | BiT | AKH | 胰岛素样 | 酪胺 | 纯水 nL | 糖液 nL |",
    "|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]
for key in [3601, water["time"], 4022, sugar["time"], 4115, 4200]:
    n = min(trace, key=lambda t: abs(t["time"] - key))
    lines.append(
        f"| {n['time']:.2f} | {n['water']:.1%} | {n['energy']:.1%} | "
        + " | ".join(
            f"{n[k]:.3f}"
            for k in ["hunger", "thirst", "BiT", "akh", "insulin", "tyramine"]
        )
        + f" | {n['waterNL']:.2f} | {n['food']:.2f} |"
    )
lines += [
    "",
    f"同一只[完整 48 小时记录](../cohort/3-02-normal.json)共有 {life['meals']} 轮取食和 {life['drinks']} 轮独立饮水，累计吞入糖液 {life['foodNL']:.2f} nL、纯水 {life['waterNL']:.2f} nL。两种首次吞咽时刻分别与正式记录吻合。表内内分泌读数均为归一化的模型状态。",
    "",
    "[活体 ISN–BiT 研究](https://elifesciences.org/articles/88143)中激活 BiT 会减少摄糖、增加饮水。模型的 ISN 传入使用解剖投射，净抑制方向由功能实验约束。BiT 到摄糖驱动的抑制用增益表达式估计，没有证明某一条突触单独决定了这个先后次序。",
    "",
    "从初态完整重构使用 `node --max-old-space-size=96 appetite/diagnose.mjs --follow --check`。连续段独立核对第 3,600、3,900、4,200 秒的正式采样和两次首次吞咽的原时刻。短段每约 50 ms 一行，连续段每约一秒一行并保留首次接触、抽入和吞咽事件。",
]
target = P / "choice-3-02.md"
report = "\n".join(lines) + "\n"
if "--check" in sys.argv:
    assert target.read_text() == report
else:
    target.write_text(report)
print(
    "Verified intake sites, paired perturbations and order across",
    len(trace),
    "samples",
)
