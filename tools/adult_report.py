"""Audit continuous adult physiology, the dry lip gate and sensor transfer."""
from pathlib import Path
import json, sys, math, statistics

folder = Path(__file__).resolve().parents[1] / "results/habitat"


def read(name):
    return json.loads((folder / (name + ".json")).read_text())


def report():
    d = read("subsystems")
    m = read("overlap")["rows"]
    assert (
        len(m) == 12
        and len(d["timing"]) == 12
        and len(d["demand"]) == 18
        and len(d["groom"]) == 20
    )
    for row in m:
        assert row["err"]["intakeNL"] < 1e-7 and max(row["err"].values()) < 1e-7
        assert (row["referenceNL"] > 0) == (row["cut"] == "intact")
    eps = max(r["err"]["intakeNL"] for r in m)
    table = ["| 液体 | 温度 | 关节身体吞咽 nL | 回放吞咽 nL |", "|---|---:|---:|---:|"]
    for x in m:
        if x["cut"] == "intact":
            label = "水" if x["key"] == "water" else "糖液"
            table.append(
                f"| {label} | {x['env']['temperature']}°C | {x['referenceNL']:.5f} | {x['replayNL']:.5f} |"
            )
    matches = "\n".join(table)
    error = [
        max(r["errors"][k] for r in d["timing"] if r["ms"] != 10) for k in range(9)
    ]
    assert all(x < 0.001 for x in error)
    for col in d["groom"]:
        sig = col["series"][-1]
        if col["cut"] == "noWipe":
            assert sig[1:4] == col["dust"]
        if col["cut"] == "intact":
            assert sig[4] < 0.001
            for y, x in zip(col["dust"], sig[1:4]):
                assert x < y if y else x == 0
    demand = d["demand"]
    for side in [-1, 1]:
        pairs = {r["arm"]: r for r in demand if r["side"] == side}
        assert pairs["intact"]["turn"] == pairs["restored"]["turn"]
        assert pairs["intact"]["turn"] * side > 0.8
        assert abs(pairs["npfSMP"]["turn"]) < 0.3 and pairs["hygro"]["turn"] == 0
        assert pairs["gammaPAM"]["reward"] == 0 and pairs["betaPAM"]["reward"] > 0
    table = ["| 条件 | 水估值 | γ4 水味响应 | 湿度调制 | 转向幅度 |", "|---|---:|---:|---:|---:|"]
    for label, x in pairs.items():
        table.append(
            f"| {label} | {x['value']:.3f} | {x['reward']:.3f} | {x['janu']:.3f} | {abs(x['turn']):.3f} |"
        )
    signals = "\n".join(table)
    r = read("compare-profile")
    assert len(r["rows"]) == 132 and max(x["maxError"] for x in r["rows"]) < 1e-5
    table = [
        "| 试验 | 场次 | 关节水 / 糖 | 长时水 / 糖 | 人均独立水 nL | 人均糖液 nL | 总支出相对差 |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for a in r["summary"]:
        p, q = a["burn"]
        group = a["group"]
        if group in (
            "water/near/intact/0.64",
            "resource-study/water/intact/0.64",
            "vinegar-study/thirsty/intact/0.64",
            "vinegar-study/hungry/intact/0.94",
        ):
            assert a["reference"] == a["reduced"]
        if any(
            x in group
            for x in (
                "ppk28",
                "waterRelay",
                "/MN9",
                "/MN11",
                "/BiT",
                "/isnBiT",
                "/hygro/",
                "/tarsus",
            )
        ):
            assert a["reference"] == a["reduced"] == [0, 0]
        hit = lambda k: " / ".join(str(i) for i in a[k])
        avg = lambda k: " / ".join(f"{i:.2f}" for i in a[k])
        table.append(
            f"| {group} | {a['count']} | {hit('reference')} | {hit('reduced')} | {avg('meanWater')} | {avg('meanFood')} | {q/p-1:+.1%} |"
        )
    doses = "\n".join(table).replace("人均", "场均")
    return f"""# 两套身体在相同输入下有多接近

[预定检验](../../habitat/PROTOCOL.md) · [解剖、文献与假设](../../essay.md#923-从胸部神经放电到离地和触地)

## 同一串感觉和动作负荷

[12 条输入回放](overlap.json)使用独立关节个体提供的感觉和热交换边界，持续 1.3 秒，种子 76403。水组初始能量 65%，体水 64%。糖组初始能量 32%，体水 94%。第二套模型维护自己的口腔、咽泵、消化、激素和储备。无人指定吞入量。固定的是关节模型实际测得的接触、表面运动和温度边界，两个身体没有独立走动。每帧都查误差。

{matches}

其余八场分别移除 MN9 和 MN11，两种身体都没有吞咽。所有帧的吞入量最大绝对差 {eps:.2e} nL。这只说明共用的生理和口器算子在这些输入下相容。代码见[回放实验](../../habitat/overlap.mjs)。

## 真实秒数和积分间隔

[静息准备](subsystems.json)中前两组先自行吞入纯水或糖液 5 秒，另一组接受 39°C 外界热环境。随后保持同样休息条件运行 600 秒，每 10 秒比较一次。以 10 ms 结果为基准，40、250 和 500 ms 步长合计的最大偏差为能量 {error[0]:.2e}、体水 {error[1]:.2e}、胸温 {error[2]:.2e}°C、AKH {error[3]:.2e}、胰岛素 {error[4]:.2e}、酪胺 {error[5]:.2e}。未将生命过程按比例加速。飞行、吞咽、碰撞与转向不能借用这些静息误差估计。

## 独立运动

[新的 132 场重合试验](compare-profile.json)从原有初态重新开始。[原简化身体](compare.json)和[第一轮接入飞行肌后的结果](compare-integrated.json)另存。每行剂量是关节版 / 长时版，按全组平均，含零。水和食物成功数可以在同一场同时发生。最后一列为长时版相对关节版的平均能量支出差异。近端剂量与主要切断方向一致。肌肉活动、几何和感觉滤波不同，远端相遇时刻会分离。

{doses}

尤其普通水果双选和关闭 DM5 后的选择概率不能互换。水足近水组虽同样没有喝水，起步代价也不一致。不能把长时个体等同于全关节个体或完整神经网络。原始结果含每个种子、动作时刻、剂量和活动能量成本。

## 缺水的慢调制

固定渗透压代理，连续 6 小时后给左右可交换的 1.4 个百分点相对湿度差。下面列左侧较湿的结果。只比较感觉通路输出，不将其计为喝水。两侧均有水味以分开检测 γ4。全部实际接触、体内变量、断路和清洁条件见[原始记录](subsystems.json)与[测试脚本](../../tools/adult_subsystems.mjs)。

{signals}

切断 NPFL1-I 到 SMP108 使转向幅度降低。切断 β′2 候选和 γ4 候选的效果不同。去掉 ITP 后，该强刺激下的水估值已饱和，未见转向变化。不能据此主张 ITP 是本任务的必要条件。分区清洁的姿态近似用[表面距离](../../habitat/surfaces.json)，仍保留未清除的污染。首轮不加感受适应时出现持续擦拭而无有效摩擦的问题。适应后 30 秒内清洁驱动回落，关闭擦拭的个体没有减少污染。

重新测量可运行 `node habitat/overlap.mjs`、`node tools/adult_subsystems.mjs`、`node habitat/compare.mjs --integrated --revision`。校验命令为 `python3 tools/adult_report.py --check`。
"""


path = folder / "agreement.md"
text = report()
if "--check" in sys.argv:
    assert text == path.read_text()
else:
    path.write_text(text)
print("Verified matched-input, multirate, ablation and free-motion experiments.")
