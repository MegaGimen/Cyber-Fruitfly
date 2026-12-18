"""Describe measured dorsal tilt without equating it to a roll about the body axis."""

import json
from pathlib import Path

folder = Path(__file__).resolve().parents[1] / "results/world"


def tilt_report(names):
    rows = json.loads((folder / "tilt.json").read_text())
    assert len(rows) == 2 * len(names)
    txt = [
        "# 身体倾斜了多大角度？",
        "",
        "[全部结果](README.md) · [原始时刻与角度](tilt.json) · [计算过程](../../observe/world/tilt-study.mjs) · [扰动与平衡](../../native_fly/BALANCE.md)",
        "",
        "逐一重算全部场景，含所有同伴。每个场景用种子 495，分别使用正面视觉持续响应和局部 L2 适应，脉冲跳肌与足部反馈保持开启。"
        "每个 10 ms 的场地和神经更新周期，额外读取 20 次身体姿态。检查整条轨迹的普通帧与相应主试验的逐帧摘要一致。",
        "",
        "用胸部四元数计算背侧轴与竖直向上方向的夹角。0° 为背侧完全向上，90° 为水平，180° 为完全朝下。"
        "这里的夹角同时反映横滚与俯仰。超过 90° 不能单独证明绕前后轴转了一整圈。另记录接近背朝下的采样（至少 170°）。"
        "一个采样算 0.5 ms。在这两个姿态采样点之间仍可能出现其他运动。",
        "",
        "| 视觉 | 个体记录 | 总姿态数 | 出现背轴朝下的记录 | 背轴朝下合计 ms | 接近完全朝下 ms | 峰值倾角 |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for flag, label in [(False, "持续"), (True, "L2 适应")]:
        group = [r for r in rows if r["frontAdapt"] == flag]
        subjects = [x for r in group for x in r["subjects"]]
        total = sum(r["steps"] * 20 * len(r["subjects"]) for r in group)
        txt.append(
            f"| {label} | {len(subjects)} | {total:,} | {sum(bool(s['count']) for s in subjects)} | {sum(s['count'] for s in subjects) / 2:.1f} | {sum(s['nearDown'] for s in subjects) / 2:.1f} | {max(s['peakTilt'] for s in subjects):.2f}° |"
        )
    txt.extend(
        [
            "",
            "## 分场景比较",
            "",
            "每格依次列持续响应和 L2 适应。末两列分别按 0.5 ms 和 10 ms 计，粗采样读的是求解器给出的背轴分量，细采样从记录的四元数重新计算。",
            "",
            "| 场景 | 个体 | 峰值角度 | 峰值时刻 s | 峰值时胸高 mm | 细采样背轴朝下 ms | 粗采样背轴朝下 ms |",
            "|---|---:|---|---|---|---|---|",
        ]
    )
    for a, b in zip(rows[::2], rows[1::2], strict=True):
        assert a["scene"] == b["scene"] and not a["frontAdapt"] and b["frontAdapt"]
        for j, (p, q) in enumerate(zip(a["subjects"], b["subjects"], strict=True), 1):
            txt.append(
                f"| {names[a['scene']]} | {j} | {p['peakTilt']:.2f}° / {q['peakTilt']:.2f}° | {p['peakTick'] / 2000:.4f} / {q['peakTick'] / 2000:.4f} | {p['atPeak']['zMm']:.2f} / {q['atPeak']['zMm']:.2f} | {p['count'] / 2:.1f} / {q['count'] / 2:.1f} | {p['tenMsInverted'] * 10} / {q['tenMsInverted'] * 10} |"
            )
    txt.extend(
        [
            "",
            "## 背轴朝下的片段",
            "",
            "下表按个体保留全部事件。边界接触和地面支撑在包含峰值的 10 ms 内汇总，不能据此断定接触与峰值恰好同时发生。"
            "正文给出倾角，原始表中另列峰值时的欧拉角。俯仰接近 90° 时，单个横滚角的解释尤其不稳定。",
            "",
            "| 场景与个体 | 视觉 | 背轴朝下的起止 s | 峰值时段边界接触 | 同段地面支撑 | 最终背轴竖直分量 |",
            "|---|---|---|---|---|---:|",
        ]
    )
    for r in rows:
        for j, u in enumerate(r["subjects"], 1):
            if not u["count"]:
                continue
            periods = "、".join(f"{e['start'] / 2000:.4f}–{e['last'] / 2000:.4f}" for e in u["episodes"])
            txt.append(
                f"| {names[r['scene']]} {j} | {'L2 适应' if r['frontAdapt'] else '持续'} | {periods} | {'有' if u['atPeak']['rimDuring10ms'] else '无'} | {'有' if u['atPeak']['supportDuring10ms'] else '无'} | {u['ending']:.3f} |"
            )
    txt.extend(
        [
            "",
            "这组记录只覆盖固定初态的场景。其他种子、强风或断路条件下的翻倒仍可能持续很久。另见[自然碰撞复测](impacts.md)。",
        ]
    )
    txt.extend(
        [
            "",
            "## 逆风循香中的顶盖接触",
            "",
            "这一例先在 10 ms 采样中发现，随后检查两种前视设置。每个设置再从头计算两个条件，"
            "保持视野、种子和力学积分方式不变，只改变顶盖是否产生机械碰撞。关闭碰撞是分离物理作用的对照。"
            "碰撞判据按每 0.25 ms 的接触点采样。多点、持续接触都可产生多次记录。",
            "",
            "| 前视 | 顶盖 | 首次接触 s | 末次接触 s | 接触点采样 | 其中翅部 | 前 1.2 s 峰值倾角 | 首段空中 s |",
            "|---|---|---:|---:|---:|---:|---:|---:|",
        ]
    )
    for caption, filename in [("持续", "canopy-static.json"), ("L2 适应", "canopy.json")]:
        data = json.loads((folder / filename).read_text())
        active, passive = data["rows"]
        assert active["contact"] and not passive["contact"]
        assert active["events"] and not passive["events"]
        diff = next(
            i + 1
            for i, (a, b) in enumerate(zip(active["digests"], passive["digests"], strict=True))
            if a != b
        )
        assert diff - 1 <= active["events"][0]["seconds"] * 100 <= diff
        for record in [active, passive]:
            samples = record["events"]
            times = " | ".join(f"{samples[i]['seconds']:.5f}" if samples else "—" for i in (0, -1))
            count = sum(x["wing"] for x in samples)
            peak = max(x[data["columns"].index("maxInclinationDeg")] for x in record["frames"][:120])
            duration = record["animal"]["flights"][0]["air"] / 100
            txt.append(
                f"| [{caption}]({filename}) | {'实体' if record['contact'] else '关闭碰撞'} | {times} | {len(samples)} | {count} | {peak:.2f}° | {duration:.2f} |"
            )
    txt.extend(
        [
            "",
            "两对试验的普通姿态摘要都从含第一次翼面碰顶的观测窗口开始不同。0.5 ms 姿态来自物理积分，10 ms 指标不会显示所有极短暂的倾斜。"
            "这里的 `maxWingIndentThroughBinMm` 表示到峰值所在 10 ms 窗口结束为止的最大翼面穿入深度。"
            "各翼面实际形变、碰撞损伤及真实果蝇在顶盖上的附着能力均未测定。",
        ]
    )
    return "\n".join(txt) + "\n"
