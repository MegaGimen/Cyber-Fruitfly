"""Force, foot and posture comparisons including the failed free releases."""
from pathlib import Path
import json, sys
from statistics import mean

base = Path(__file__).resolve().parents[1] / "results/life"
d = json.loads((base / "incline.json").read_text())
labels = {
    "intact": "步行",
    "proprioception": "关闭本体感觉",
    "camp": "关闭新增负荷支路",
    "smooth": "关闭足部黏附力",
    "free": "可飞",
}
assert len(d["rows"]) == 60
assert len({(t["seed"], t["angle"], t["arm"]) for t in d["rows"]}) == 60
lines = [
    "| 倾角 | 处理 | 位移 mm | 背轴余弦 | 支撑足数 | 足压总和 µN | 净切向力 µN | 净法向力 µN | 足端速度 mm/s | 落足 / 抬足 | 触边场数 | 飞离场数 |",
    "|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]


def group(angle, arm):
    return sorted(
        [x for x in d["rows"] if x["angle"] == angle and x["arm"] == arm],
        key=lambda x: x["seed"],
    )


def climb(x):
    return (
        x["rise"] >= 3
        and x["transfer"] >= 0.8 * (d["frames"] - 35)
        and x["contact"] >= 2
        and x["peel"] >= 2
        and not x["edge"]
    )


for a in d["levels"]:
    for g, label in labels.items():
        rows = group(a, g)
        assert len(rows) == 4
        m = lambda k: mean(r[k] for r in rows)
        for r in rows:
            assert r["span"] >= 0 and r["slip"] >= 0 and r["support"] <= 6
            assert len(r["series"]) == 65
        if a and g == "intact":
            assert sum(map(climb, rows)) >= 3
        if g == "camp":
            tests = []
            for control, row in zip(group(a, "intact"), rows):
                assert row["seed"] == control["seed"]
                tests.append(
                    max(abs(row[k] / control[k] - 1) for k in ["contact", "slipSpeed"])
                    > 0.1
                )
            assert sum(tests) >= 3
        numeric = " | ".join(
            f"{m(k):.2f}"
            for k in ("rise", "up", "support", "load", "netX", "netZ", "slipSpeed")
        )
        line = f"| {a}° | {label} | {numeric} | {m('contact'):.1f} / {m('peel'):.1f} | {sum(bool(r['edge']) for r in rows)}/4 | {sum(bool(r['detachment']) for r in rows)}/4 |"
        lines.append(line)
table = "\n".join(lines)
text = f"""# 表面负荷、足爪和步态

[清单](../../SURVIVAL.md) · [预定条件](MECHANICS.md) · [完整 60 场](incline.json) · [关节试验](../../observe/world/incline-study.mjs) · [黏附模型](../../motor/attachment.mjs)

## 关节个体能否上爬

每格四个留出初态。前四行处理均关闭翼动力，最后一种允许自由起飞。旋转的是重力方向，分析窗口内表面不动。初始能量 55%，气温 25°C。表中给出第 0.35–3.25 秒的均值，保留滑落、倒置和撞到下边缘的个体。正位移沿表面向前，在 35° 与 90° 为上坡方向。负位移同时包括主动向反方向走和被动滑落。

{table}

35° 和 90° 的步行组分别有 {sum(map(climb,group(35,'intact')))}/4 和 {sum(map(climb,group(90,'intact')))}/4 上爬超过 3 mm、重复抬足落足并保持承重，均未接触边框。关闭新增感受支路后，三种角度各 4 个配对初态的落足次数或足端速度变化超过 10%。竖直组 4/4 出现净下滑。该干预保留原有的节律神经输入，仅移除新增的负荷与耦合反馈。完全关闭本体感觉的效应不同。单脚落足数、抬足数分别在六足上相加。

**离墙仍有问题。** 第一轮自由飞行测试中，平地和斜面有飞行，竖直面 0/4 通过离墙条件。4/4 竖直个体接触下边界，不能把离开墙面后的坠落算作自主复飞。这里的天空随表面一起转动，身体承受的重力方向则保持相对地球竖直。此处只支持负荷反馈和短时附着行走。

## 量的含义

足压总和含黏附产生的对抗力。模型重约 9.66 µN。启用足垫黏附后，足压之和可以比体重大得多。每个关节子步另取自由根实际约束力与致动器力之和，水平面的净法向力和竖直面的净切向力接近一倍体重。80 或 200 个子步先在 10 ms 窗内平均，再按全段取平均。撞到边界时这个合力包含边界反力。

足端速度为两次相邻采样中该足皆有接触时，爪部体段原点在底面内的位移除以时间，包含滚动和足关节形变。它是打滑的近似。没有在体测量单根刚毛的切向位移。每 50 ms 保存一次轨迹，字段依次为步号、两轴位置、胸部离面距离、背轴余弦、偏航、前向速度分量、承重足数、足压之和、振幅、六足压力、净切向力、净法向力、负荷通路平均激活。

## 开发试验和反例

原来的[附着基线](incline-pilot.json)在斜面与竖直面滑落。[增大黏附](incline-pad.json)会把脚固定在原地。保留[先行尝试](incline-grip-dev.json)、[张力](incline-tension.json)、[对侧负荷](incline-support.json)、[降低身体](incline-low.json)、[相位和力臂](incline-phase.json)的全部记录。仅调关节角度后的[四个开发初态](incline-validation.json)，竖直方向仍仅 1/4 完成。再加入[局部支持和对侧卸载](incline-braced.json)后冻结参数，换用四个新种子。上述探索不计入表内的留出成绩。

运行 `node observe/world/incline-study.mjs` 重测关节条件，再用 `python3 tools/traction_report.py --check` 复核。不需要 GPU。
"""
path = base / "incline.md"
if "--check" in sys.argv:
    assert path.read_text() == text
else:
    path.write_text(text)
print("Verified 60 full-body paired surface trials.")
