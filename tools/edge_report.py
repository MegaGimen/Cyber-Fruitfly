"""Summarise the preselected long wall encounters and matched intervention controls."""

import json
from pathlib import Path
from statistics import mean


def edge_report():
    root = Path(__file__).resolve().parents[1] / "results/world"
    dataset = json.loads((root / "edge.json").read_text())
    rows = dataset["rows"]
    names = dataset["columns"]
    text = [
        "# 靠墙停留还是失去起飞能力？",
        "",
        "[整体报告](README.md) · [逐秒记录](edge.json) · [干预代码](../../observe/world/edge-study.mjs) · [论文依据](../../essay.md#world04)",
        "",
        "从两批长试验里各取一条静风下接近场地边缘、很久没有继续飞的记录。"
        "这是看到现象后选取的诊断案例。没有改变原试验的结果，也不把两例计入独立验证样本。",
        "",
        "每个条件从地面重新计算。前 60 秒的逐帧姿态摘要和逐秒读数须相同。"
        "连续观察组再算 60 秒，其余三组在 60 秒时只改变一个条件并继续观察 15 秒。"
        "连续组的前 75 秒还与原试验中的 7,500 帧逐一累计校验。",
        "",
        "## 正常感觉下的长时间记录",
        "",
        "近壁指胸部水平位置离任一垂直边界不超过约 5 mm、身体正立且有支撑。"
        "面向壁面还要求到最近墙面的正向夹角小于 45°。这两项比例均以整段时间为分母。"
        "触壁统计物理引擎检测到侧壁或顶盖接触的时间窗。沿壁移动量累加近壁时平行于墙面的位移绝对值，"
        "含往返、步态振荡和打滑。位置跨度是整段所有帧各轴最大与最小值之差，包含飞行。"
        "若沿壁累计位移很大而位置跨度很小，身体主要在局部反复移动。静止是落地且平滑水平速率低于 1 mm/s 的采样。",
        "",
        "| 种子 | 窗口 s | 近壁 | 面向壁面 | 触壁 | 静止 | 沿壁移动 mm | 位置跨度 x × y mm | 窗末 x，y mm | 新离地时间 s |",
        "|---|---|---:|---:|---:|---:|---:|---|---|---|",
    ]
    put = text.append

    def starts(r, a, b):
        return (
            "、".join(
                f"{f['start'] / 100:.2f}"
                for f in r["animals"][0]["flights"]
                if 100 * a < f["start"] <= 100 * b
            )
            or "—"
        )

    def get(r, lo, hi, k, method=mean):
        v = r["perSecond"][lo:hi]
        assert len(v) == hi - lo
        return method(x[names.index(k)] for x in v)

    for row in rows:
        if row["perturbation"] != "continue":
            continue
        for a, b in [(0, 20), (20, 40), (40, 60), (60, 75), (75, 90), (90, 105), (105, 120)]:
            col = " | ".join(
                f"{get(row, a, b, k):.1%}" for k in ["nearWall", "forwardFacing", "rim", "still"]
            )
            x, y = row["perSecond"][b - 1][:2]
            dx, dy = (get(row, a, b, "max" + k, max) - get(row, a, b, "min" + k, min) for k in ("X", "Y"))
            put(
                f"| {row['seed']} | {a}–{b} | {col} | {get(row, a, b, 'tangentMm', sum):.2f} | {dx:.2f} × {dy:.2f} | {x:.2f}，{y:.2f} | {starts(row, a, b)} |"
            )
    text.extend(
        [
            "",
            "## 第 60 秒改变一项条件",
            "",
            "- **继续观察**保留原有输入和所有反馈。",
            "- **移除一项抑制**只取消正前方视野占据信号对探索起飞候选群的负增益。视野、触觉、转向和物理接触都保留。",
            "- **一次暗影**由外界产生一次逼近刺激，观察逃逸起飞是否仍然可用。",
            "- **关闭两枚 AVLP476**只阻止全图里的这两枚细胞产生新脉冲，保留其他局部和全图驱动。",
            "",
            "下表比较 60 至 75 秒。正前方视野、前部触碰、MDN、回撤和 OA 是局部感觉或响应代理量，"
            "前部触碰按出现过触觉传入的采样比例计。MDN 和 AVLP476 的发放数另取自完整图。"
            "各组前 60 秒接受相同的刺激，轨迹分开后接收到的刺激也会改变。",
            "",
            "| 种子 | 条件 | 正前方视野 | 前部触碰 | MDN | 回撤 | OA | 全图 MDN 脉冲 | AVLP476 左 / 右 | 新离地时间 s |",
            "|---|---|---:|---:|---:|---:|---:|---:|---:|---|",
        ]
    )
    labels = {
        "continue": "继续观察",
        "front": "移除一项抑制",
        "shadow": "一次暗影",
        "silence": "关闭两枚 AVLP476",
    }
    for row in rows:
        avg = " | ".join(
            f"{get(row, 60, 75, k):.5f}" for k in ["front", "touch", "mdn", "reverse", "arousal"]
        )
        mdn, left, right = (int(get(row, 60, 75, k, sum)) for k in ["mdnSpikes", "dpLeft", "dpRight"])
        put(
            f"| {row['seed']} | {labels[row['perturbation']]} | {avg} | {mdn} | {left} / {right} | {starts(row, 60, 75)} |"
        )
    text.extend(
        [
            "",
            "### 感觉、转向与主动起飞的输入",
            "",
            "同样取 60 至 75 秒。TLA 为触觉中继的平均活动，转向列为左右转向驱动差经压缩后的绝对值均值，"
            "不能据此确定身体是否真的转了弯。唤醒输入峰值一栏是[探索起飞支路](../../motor/initiation.mjs)中"
            "积分信号相对 OA 响应曲线中点的最大差值。负值表示所有采样均在中点以下。"
            "中点是估计的增益参数，没有用它来决定是否计作飞行。"
            "DNg100 和 DNa02 取自全图左右两侧的脉冲总数。",
            "",
            "| 种子 | 条件 | TLA | 转向 | 向前驱动 | 制动 | 唤醒输入峰值相对中点 | DNg100 | DNa02 |",
            "|---|---|---:|---:|---:|---:|---:|---:|---:|",
        ]
    )
    for row in rows:
        avg = " | ".join(f"{get(row, 60, 75, k):.3f}" for k in ["tla", "turnDrive", "advance", "brake"])
        dmax = get(row, 60, 75, "peakRelative", max)
        speed, turn = (int(get(row, 60, 75, k, sum)) for k in ["speedPoolSpikes", "steerSpikes"])
        put(f"| {row['seed']} | {labels[row['perturbation']]} | {avg} | {dmax:+.3f} | {speed} | {turn} |")
    text.extend(
        [
            "",
            "## DopaMeander 的输入与输出",
            "",
            "按 MaleCNS v1.0 的 AVLP476 注释对有向边和原始突触数计数。边表涵盖 Traced 子图的所有正接触数。"
            "原论文提供的 [FlyWire 计算代码](https://github.com/MertErginkaya/DopaMeander/blob/28580fade2d226fbfa85d7244240305bd0c462e6/DopaMeander_connectivity.R)用于辨认对应类型。"
            "另一只个体的数值单列在[补充数据复核](literature.json)。",
            "",
            "| 侧别 | bodyId | 传入边 | 传入接触 | 传出边 | 传出接触 | 来自 DNg100 | 直达 DNa02 |",
            "|---|---:|---:|---:|---:|---:|---:|---:|",
        ]
    )
    for label, s in zip(["左", "右"], dataset["stats"], strict=True):
        put(
            f"| {label} | {s['bodyId']} | {s['inputs']} | {s['incoming']} | {s['outputs']} | {s['outgoing']} | {s['fromDNg100']} | {s['toDNa02']} |"
        )
    text.extend(
        [
            "",
            "两枚细胞没有另加电流，也未赋予向某一边行走的直接驱动。"
            "全图使用通用的化学突触电流近似，缺少特定多巴胺受体、释放扩散及时间尺度。"
            "无效的断路对照只能说明这个计算模型在当前刺激下的情况。",
        ]
    )
    return "\n".join(text) + "\n"
