"""Test whether a common mechanical ceiling masks the effect of steering muscles."""

import json
from pathlib import Path
from statistics import mean

root = Path(__file__).resolve().parents[1] / "results/world"


def transmission_report():
    prior = json.loads((root / "chamber.json").read_text())["rows"]
    trials = json.loads((root / "transmission.json").read_text())["rows"]
    assert len(prior) == 42 and len(trials) == 48
    states = {"ordinary": "常规", "modulated": "PAM 调制", "noDNa10": "调制并关闭 DNa10"}
    texture = {"cube": "素色", "bands": "横纹"}

    def coord(r):
        return r["seed"], r["state"], r["habitat"]

    old = {coord(r): r for r in prior}
    new = {coord(r): r for r in trials if r["prelimit"]}
    assert old.keys() == new.keys()
    txt = [
        "# 控高信号会不会被拍幅上限抵消？",
        "",
        "[飞行箱](chamber.md) · [全部记录](transmission.json) · [计算程序](../../observe/world/chamber-study.mjs) · [机翼执行器](../../native_fly/web/plant.mjs)",
        "",
        "计算先取感受器输入、神经响应和肌肉活动，再给出左右翼共同的行程系数。"
        "令 M 为两侧转向肌传动系数的均值，P 为其他共同驱动。以 25°C 标准气压的这批试验为例，额外稀薄空气补偿为 1。"
        "原模型的共同系数为 `min(1.13, P × M)`。当两种神经响应都要求超过 1.13 时，其共同拍幅相同。"
        "左右差值、翼面姿态、反馈和实际受力仍可能不同。",
        "",
        "对照先对 P 应用相同的上限，再乘转向肌系数，保留末端上限，得到 `min(1.13, min(1.13, P) × M)`。"
        "这只改变饱和位置。它不会提高原上限，没有指定高度，也没有改变肌肉增益。"
        "两种顺序都是工程假说。表中的拍幅指标为送往关节控制的归一化行程，不能直接当作实际翅尖角。",
        "",
        "## 种子 495 的实际限幅",
        "",
        "先用仪器化的计算重跑原来六种条件，要求完整姿态摘要和运动读数不变。每毫秒读出一次信号。"
        "只要机翼运动控制活跃即计入，事件不以事后飞行判据筛选。“强驱动”取 DNg02 和 DNa08 的平均活动超过 0.4 的窗口。"
        "这些计数门槛不反馈到模拟。",
        "",
        "| 神经条件 | 墙面 | 活跃时长 ms | 原上限饱和 | 强驱动时长 ms | 强驱动饱和 | 强驱动限幅前均值 | 强驱动限幅后均值 |",
        "|---|---|---:|---:|---:|---:|---:|---:|",
    ]
    for r in trials:
        if r["prelimit"]:
            continue
        assert old[coord(r)]["poseDigest"] == r["poseDigest"]
        assert r["seed"] == 495
        x = r["sweep"]
        active = x["activeMs"]
        high = x["highDriveMs"]
        fraction = f"{x['combinedLimitedMs'] / active:.1%}" if active else "—"
        vals = (
            f"{x['highLimitedMs'] / high:.1%} | {x['highRaw'] / high:.3f} | {x['highApplied'] / high:.3f}"
            if high
            else "— | — | —"
        )
        txt.append(
            f"| {states[r['state']]} | {texture[r['habitat']]} | {active} | {fraction} | {high} | {vals} |"
        )
    txt.extend(
        [
            "",
            "## 六个另测初态",
            "",
            "每格顺序为原限幅方式、先限动力再调制。按场次取均值，触顶改为场数。"
            "有净空要求在已确认的飞行段内离开支撑、没有检测到边界接触、胸部距所有表面至少 4 mm。"
            "这六个初态与上一组飞行箱试验相同，用于同初态比较。没有把相同初态反复视作新样本。",
            "",
            "| 神经条件 | 墙面 | 空中 s | 有净空 s | 最长连续有净空 s | 胸部峰高 mm | 触顶场数 | 倒置 s |",
            "|---|---|---|---|---|---|---|---|",
        ]
    )

    def metrics(row):
        m = row["metrics"]
        return [
            m["airborne"] / 100,
            m["insideCount"] / 100,
            m["longest"] / 100,
            m["peakMm"],
            int(m["ceilingSamples"] > 0),
            row["animals"][0]["invertedTicks"] / 100,
        ]

    for state, label in states.items():
        for env, name in texture.items():
            group = [k for k in new if k[0] != 495 and k[1] == state and k[2] == env]
            assert len(group) == 6
            result = []
            for arm in (old, new):
                measured = [metrics(arm[k]) for k in group]
                result.append(
                    [
                        f"{sum(v)}/6" if i == 4 else f"{mean(v):.3f}"
                        for i, v in enumerate(zip(*measured, strict=True))
                    ]
                )
            cols = " | ".join(" / ".join(values) for values in zip(*result, strict=True))
            txt.append(f"| {label} | {name} | {cols} |")
    txt.extend(
        [
            "",
            "## 逐个条件",
            "",
            "“行程变化”以新计算自身的每一帧为准，统计同一输入如果采用两种上限时会得到不同共同系数的毫秒数。"
            "原有和新模型从第一帧独立运行，因此两条真实轨迹收到的反馈在分开后也会不同。",
            "",
            "| 种子 | 神经条件 | 墙面 | 行程变化 ms | 最长有净空 s | 峰高 mm | 倒置 s |",
            "|---|---|---|---:|---|---|---|",
        ]
    )
    for k, r in new.items():
        a, b = metrics(old[k]), metrics(r)
        cols = " | ".join(f"{a[j]:.2f} / {b[j]:.2f}" for j in [2, 3, 5])
        txt.append(
            f"| {k[0]} | {states[k[1]]} | {texture[k[2]]} | {r['sweep']['changedTargetMs']} | {cols} |"
        )
    txt.extend(
        [
            "",
            "原始文件中的 interval 每行统计 50 ms 的活动毫秒数、达到原限幅的毫秒数、两种顺序在相同输入下改变目标的毫秒数、限幅前系数总和、实际应用系数总和和转向肌传动系数总和。"
            "校验使用 `node observe/world/chamber-study.mjs --transmission --check`。",
        ]
    )
    return "\n".join(txt) + "\n"
