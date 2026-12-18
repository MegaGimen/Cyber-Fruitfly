"""Report flight away from all surfaces in the large chamber."""

import json
from pathlib import Path
from statistics import mean

root = Path(__file__).resolve().parents[1] / "results/world"


def chamber_report():
    data = json.loads((root / "chamber.json").read_text())
    rows = data["rows"]
    assert len(rows) == 42
    groups = {
        "ordinary": ("常规", "intact"),
        "modulated": ("PAM 调制", "slowPAM"),
        "noDNa10": ("调制并阻断 DNa10", None),
    }
    texture = {"cube": "素色", "bands": "横纹"}
    s = [
        "# 在 36 厘米飞行箱里，墙面纹理会改变飞行吗？",
        "",
        "[素色飞行箱](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=495&vision=l2&habitat=cube) · [横纹飞行箱](https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed=495&vision=l2&habitat=bands) · [全部记录](chamber.json) · [试验代码](../../observe/world/chamber-study.mjs)",
        "",
        "去掉四壁和顶盖后，加入候选慢调制的试验出现了持续爬升。现在增加一个 360 mm 立方体，保留实体顶盖与侧壁。墙为素色或具有 80 mm 周期的水平明暗纹。"
        "没有目标高度、路径、定时暗影或外加动作。两种墙面都投影到单个感光位置和大视野运动通道。几何只用于生成刺激、物理接触和事后计分。",
        "",
        "每个种子在两种箱内各做三次 12 s 试验。常规组和另外两组都使用完整脉冲图、L2 适应、脉冲跳肌与负荷反馈。"
        "第二组增加一倍增益的候选慢调制。第三组保留该项调制，再关闭局部 DNa10 和全图中相应细胞的输出。"
        "全都从地面开始。除示例初态 495 外再取六个初态，均保留在下表。",
        "",
        "## 六个新初态的结果",
        "",
        "为避免把抵住顶盖振翅解释成可控飞行，另算“有净空的飞行”。只统计已经达到飞行判据的无支撑振翅采样，同时要求没有边界接触，胸部与地面、顶盖和四壁都至少相距 4 mm。"
        "净空取自模拟完成后的记录。表中的时长、高度和脉冲活动均先按场次计算再取平均。最长连续有净空的飞行不跨越任何未满足净空条件的采样。"
        "触顶记录列为六场中发生过触顶的场数。倒置统计按 10 ms 取样。",
        "",
        "| 神经条件 | 墙面 | 空中 s | 有净空 s | 最长连续有净空 s | 峰高 mm | 触顶场数 | 倒置 s | DNa10 相对活动 |",
        "|---|---|---:|---:|---:|---:|---:|---:|---:|",
    ]

    def summarize(r):
        a = r["animals"][0]
        m = r["metrics"]
        v = mean(t[data["columns"].index("DNa10")] for t in r["samples"])
        return [
            m["airborne"] / 100,
            m["insideCount"] / 100,
            m["longest"] / 100,
            m["peakMm"],
            int(m["ceilingSamples"] > 0),
            a["invertedTicks"] / 100,
            v,
        ]

    for k, (label, _) in groups.items():
        for h, wall in texture.items():
            z = [summarize(r) for r in rows if r["state"] == k and r["habitat"] == h and r["seed"] != 495]
            assert len(z) == 6
            fields = " | ".join(
                f"{sum(col)}/6" if i == 4 else f"{mean(col):.3f}"
                for i, col in enumerate(zip(*z, strict=True))
            )
            s.append(f"| {label} | {wall} | {fields} |")
    s.extend(
        [
            "",
            "升高、悬停和持续大幅爬升都可能产生较高的空中时长。不能只用这个量判断控高是否成功。"
            "DNa10 为局部输出的时间平均。飞向哪里会反过来影响进入视野的条纹，所以自然飞行的均值和给定视动刺激下的响应并不相同。",
            "",
            "## 逐个初态",
            "",
            "下表同一格先列素色，再列横纹。可在网页直接重算前两类，第三类为命令行的联合干预。飞行段持续至记录结束时只计已观察的部分。"
            "“水平路程”在连续有净空的样本上累加胸部水平位移的绝对值，包含往返。",
            "",
            "| 种子 | 神经条件 | 飞行段 | 有净空 s | 最长连续 s | 水平路程 mm | 峰高 mm | 触顶 | 倒置 s |",
            "|---|---|---|---|---|---|---|---|---|",
        ]
    )
    for a, b in zip(rows[::2], rows[1::2], strict=True):
        assert (
            a["state"] == b["state"]
            and a["seed"] == b["seed"]
            and a["habitat"] == "cube"
            and b["habitat"] == "bands"
        )
        label, cut = groups[a["state"]]

        def detail(r):
            fly = r["animals"][0]
            m = r["metrics"]
            return [
                str(fly["takeoffs"]),
                f"{m['insideCount'] / 100:.2f}",
                f"{m['longest'] / 100:.2f}",
                f"{m['travelMm']:.2f}",
                f"{m['peakMm']:.2f}",
                "是" if m["ceilingSamples"] else "否",
                f"{fly['invertedTicks'] / 100:.2f}",
            ]

        cols = " | ".join(" / ".join(pair) for pair in zip(detail(a), detail(b), strict=True))
        if cut:
            url = f"https://megagimen.github.io/Cyber-Fruitfly/?scene=blank&seed={a['seed']}&cut={cut}&vision=l2&habitat="
            label += f" [素色]({url}cube) / [横纹]({url}bands)"
        s.append(f"| {a['seed']} | {label} | {cols} |")
    s.extend(
        [
            "",
            "原始文件每 50 ms 汇总一次胸部高度、位置、LPT 和 DNa10 局部读数、振翅、支撑、边界接触、背轴、感光亮度与竖直气动力。"
            "另存全程逐帧姿态摘要和每个飞行段的起止。取样方法和视野近似见[观察室说明](../../observe/WORLD.md)，实验的生物学边界见[论文记录](../../essay.md#world04)。",
        ]
    )
    return "\n".join(s) + "\n"
