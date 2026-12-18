"""Keep the failure of a free-trajectory prediction separate from sensory replay."""

import json
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "results/world"


def oral_report():
    transfer = json.loads((root / "oral-transfer.json").read_text())
    trials = json.loads((root / "oral-contact.json").read_text())["rows"]
    text = [
        "# 为什么改了视觉，旧口器也能吞咽了？",
        "",
        "[原预测与结果](oral-transfer.json) · [感觉记录与 64 次回放](oral-contact.json) · [程序](../../observe/world/oral-contact.mjs) · [试验汇总](README.md)",
        "",
        "**原来的一条预测没有通过。** 持续响应组的单侧果香、种子 495 采用旧口器时，曾记录到触液但无吞咽。"
        "在 L2 视觉适应组，同一个预测失败。旧口器不是关闭了吞咽运动神经的断路组。它保留原来的泵，只缺少新增的触液和压力反馈。",
        "",
        "| 前视 | 旧口器接触液面的累计时间 ms | 实际吞咽次数 | 实际吞入量 | 预测“触液但零摄入” |",
        "|---|---:|---:|---:|---|",
    ]
    for k, lab in [("source", "持续"), ("changed", "L2 适应")]:
        d = transfer[k]
        text.append(
            f"| {lab} | {d['contactSamples'] * 10} | {d['sips']} | {d['intake']:.6f} | {'符合' if d['replicated'] else '未通过'} |"
        )
    text.extend(
        [
            "",
            "## 保留原路线的接触和上游输入，换一套口器计算",
            "",
            "四场 9 s 试验都从头计算，逐场核对原来的姿态摘要和读数。记录左右唇瓣是否触液、味觉驱动、伸吻输入和温度相关的消化时标。"
            "另建孤立的口器与前肠模型，重放相同的输入。口内液量、咽泵、吞咽及嗉囊反馈仍从零自行演化。"
            "再交换新旧口器。这些离体计算不作用于观察室内的果蝇。原模型在四种输入上的吞咽次数、首吞时刻、吞入量及口内余量均须复现。",
            "",
            "| 前视 | 产生输入的口器 | 触液次数 | 最长连续触液 ms | 原摄入量 | 重放给新口器 | 重放给旧口器 | 旧口器的口内余量 |",
            "|---|---|---:|---:|---:|---:|---:|---:|",
        ]
    )

    def labels(r):
        return ("L2 适应" if r["frontAdapt"] else "持续", "旧" if r.get("cut") else "新")

    def get(r, mode="recorded", short=False):
        return [
            next(t for t in r["replay"] if t["circuit"] == c and t["drive"] == mode and t["short"] == short)
            for c in ("intact", "oldOral")
        ]

    for r in trials:
        front, model = labels(r)
        a, b = get(r)
        text.append(
            f"| {front} | {model} | {a['episodes']} | {10 * a['longest']} | {r['animals'][0]['intake']:.6f} | {a['ingested']:.6f} | {b['ingested']:.6f} | {b['residual']:.6f} |"
        )
    text.extend(
        [
            "",
            "每次触液是一个或两个唇瓣有液面接触的连续时段。持续响应下两段记录虽同为累计 80 ms，接触分布、左右侧和上游输入并不相同。"
            "即使只看旧口器，重放哪一条感觉记录也会改变结果。不能简单归因于累计接触时长。",
            "",
            "## 控制上游驱动与触液次数",
            "",
            "记录驱动使用原来的逐帧味觉和伸吻输入。固定驱动把两项都设为 1，与原来的[台架试验](feeding.json)相同。"
            "短刺激只保留原记录最初两个触液采样，时刻和侧别不变。每一格先列新口器再列旧口器的摄入量。",
            "",
            "| 前视 | 产生输入的口器 | 记录驱动，短刺激 | 固定驱动，完整触液 | 固定驱动，短刺激 |",
            "|---|---|---|---|---|",
        ]
    )
    for r in trials:
        front, model = labels(r)
        pairs = [
            " / ".join(f"{q['ingested']:.6f}" for q in get(r, m, short))
            for m, short in [("recorded", True), ("fixed", False), ("fixed", True)]
        ]
        text.append(f"| {front} | {model} | " + " | ".join(pairs) + " |")
    text.extend(
        [
            "",
            "将上游驱动固定，四种记录都只保留两个触液采样时，新口器均能吞入，旧口器均有口内残留且没有吞入。"
            "若保留记录中变化的上游驱动，旧口器有时也能完成吞咽。原先的短刺激效果依赖输入条件。"
            "单独阻断新口器的唇瓣触液输入或 MN11 排空，在全部重放对照中均未产生摄入。",
            "",
            "严格检验原预测可运行 `node observe/world/study.mjs --tdt --adapt --check`。这条命令在上述零摄入预测处报告失败。"
            "用 `--compare --check` 核对两种输入下保存的预测结果及其余判据。运行 `node observe/world/oral-contact.mjs --check` 重新执行四条记录的全部口器对照。",
        ]
    )
    assert sum(len(r["replay"]) for r in trials) == 64
    return "\n".join(text) + "\n"
