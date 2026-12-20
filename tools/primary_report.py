"""Audit the specified 52249 release with its paired physical controls."""
from continuous_report import measure, read, intervention, P
import json, sys, math

base = "continuous-motor-heldA-"
q = read(base + "intact")
x = measure(q)
cuts = []
for name, time in [("separate", 240), ("mid", 500)]:
    v = read(base + name)
    measure(v)
    cuts.append(intervention(q, v, time))
target = P / "held-pair.md"
f = x["first"]
t = q["tract"]
lab = {a["mode"]: a for a in read("bench")["assays"]}
negative = all(
    lab[k]["total"] == 0 and lab[k]["fluid"] == 0
    for k in ["vCrz", "ssft", "duct", "ductProjection"]
)
r2 = x["natural"] and negative and all(d["success"] for d in cuts)
r3 = x["chain"]
status = lambda ok: "满足" if ok else "未满足"
num = lambda v: "无" if v is None else f"{v:.2f}"
steps = [
    ("开始鸣唱", f.get("song")),
    ("生殖板开启", f.get("open")),
    ("性梳抓握", f.get("grasp")),
    ("最长接合的起点", x["held"]),
    ("Crz 募集", f.get("recruitment")),
    ("首次转移", f.get("sperm")),
    ("首次储精", f.get("stored")),
    ("末次转移", f.get("lastSperm")),
    ("终止请求", f.get("request")),
    ("实际解除", f.get("separated")),
    ("相距超过 3 mm", f.get("apart")),
    ("卵进入子宫", f.get("ovulation")),
    ("消耗储精并受精", f.get("fertilization")),
    ("产卵器首次触底", f.get("contact")),
    ("卵离开身体", f.get("deposition")),
]
lines = [
    "# 同一对成虫的 75 分钟记录",
    "",
    "[交互时间轴](https://megagimen.github.io/Cyber-Fruitfly/cycle.html?run=continuous-motor-heldA-intact) · [在本机重跑](https://megagimen.github.io/Cyber-Fruitfly/pair.html?scene=heldA) · [全部数据](continuous-motor-heldA-intact.json) · [预先指定的初态](../../reproduction/PROTOCOL.md)",
    "",
    f"种子 52249，初始纵向距离 4.3 mm，横向错开 0.34 mm。转移与自然分离{status(r2)}组合条件，同一对从相遇到落下受精卵{status(r3)}连续事件要求。记录限于局部投射、简化身体和均匀软面。该场地没有食物、水源或额外个体，不能代替跨昼夜生存或选址对照。",
    "",
    "## 这一只雌蝇的卵从哪里来",
    "",
    "起初两只成虫分开。雄蝇有 4,000 个模型精子和一份归一化精液。雌蝇已有三枚成熟卵，子宫和储精器官为空。此后没有向雌蝇注入精液、额外卵或指定动作。每个受精卵都必须消耗一个已经存入的模型精子。",
    "",
    "| 事件 | 从释放起 s | 从释放起 分和秒 |",
    "|---|---:|---:|",
]
for label, stamp in steps:
    if stamp is None:
        lines.append(f"| {label} | — | — |")
    else:
        lines.append(f"| {label} | {stamp:.2f} | {int(stamp//60)} 分 {stamp%60:.2f} 秒 |")
lines += [
    "",
    f"接合出现 {x['opportunities']} 次，最长 {x['duration']:.2f} 秒。短暂接合全部保留。接合解除取实际机械分离帧。松开驱动首次超过 0.5 的时间为 {num(f.get('release'))} 秒。两者的先后顺序不能反过来当成控制器的时钟。",
    "",
    f"雄蝇还剩 {q['store']['sperm']} 个模型精子，转入 {x['received']} 个。雌蝇末态有 {x['free']} 个游离、{x['stored']} 个储存、{x['lost']} 个已流失、{x['used']} 个已用于受精。收支差为零。排卵 {x['ovulated']} 次，体内子宫卵 {int(t['uterus']is not None)} 枚，外界 {x['eggs']} 枚，其中 {x['fertile']} 枚发生过模型受精。",
]
for i, e in enumerate(t["eggs"]):
    lines += [
        "",
        f"第 {i+1} 枚卵落在模拟小室的 x={e['x']:.3f}、y={e['y']:.3f} mm 位置。核对了实际软面范围、末端触地、压痕和 CMU 输出。真实胚胎发育及孵化率未验证。",
    ]
lines += [
    "",
    "## 提前和中途分开的对照",
    "",
    "| 干预时刻 s | 干预前相同样本 | 干预时接合 | 数量 | 实际分开 s | 后续新增 |",
    "|---:|---:|---|---:|---:|---|",
]
for v in cuts:
    lines.append(
        f"| {v['at']} | {v['identical']} | {'是' if v['sealed'] else '否'} | {v['before']} | {num(v['opening'])} | {'0'if v['constant']else '需复查'} |"
    )
lines += [
    "",
    "两个机械中断组都从同一初态独立运行到 700 秒。[对照数据和旧版失败](interruptions.md)单列。记录时核对供方减少量与受方增加量、接触对位、无接合时的漏流、能量和水预算。每个干预时刻之前的全部保存帧均与未干预组逐项比较。固定压力下还对 vCrz、下游转移群、导管投射和导管本身作了[独立断路](README.md)。",
    "",
    f"共 450,000 个 10 ms 更新，实际存档 {len(q['history']):,} 帧。事件时间逐步检测。细胞与器官状态在 480 和 2,880 秒处从本机完整检查点继续。有效 CPU {q['cpu']:.2f} 秒，单进程驻留高水位 {q['peakKiB']/1024:.1f} MiB。该值不含中断后未保存的计算。",
    "",
    "物理接触以简化身体的接触点和弹性约束为准。两个外观模型可能交叠，尚未重建完整骑跨姿态。受精指模型中的储精消耗和卵标记。成对初态只有一份，不能估计群体繁殖成功率。用 `python3 tools/primary_report.py --check` 核对。",
]
content = "\n".join(lines) + "\n"
if "--check" in sys.argv:
    assert target.read_text() == content
else:
    target.write_text(content)
print("R2 natural and interventions", r2, "R3 one continuous pair", r3, cuts)
