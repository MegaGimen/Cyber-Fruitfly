"""Report the OA to PAM assay independently of any live-controller settings."""

import json
from pathlib import Path
from statistics import mean

root = Path(__file__).resolve().parents[1] / "results/world"


def key(row):
    return row["seed"], row["space"], row["gain"], row["kinetics"], row["block"]


def summary(r):
    a = r["animals"][0]
    bouts = a["flights"]
    return {
        "duration": sum(b["air"] for b in bouts) / 100,
        "longest": max((b["air"] for b in bouts), default=0) / 100,
        "flights": len(bouts),
        "last": bouts[-1]["start"] / 100 if bouts else None,
        "first": bouts[0]["start"] / 100 if bouts else None,
        "inverted": a["invertedTicks"] / 100,
        "contact": a["rimTicks"] / 100,
        "up": a["endUprightCos"],
    }


def maintenance_report():
    data = json.loads((root / "maintenance.json").read_text())
    graph = data["anatomy"]
    names = data["columns"]
    rows = data["rows"]
    table = {key(r): r for r in rows}
    assert len(table) == len(rows) == 100
    content = [
        "# 只改变慢调制，能够延长飞行吗？",
        "",
        "[分组和逐次数据](maintenance.json) · [候选回路](../../motor/maintenance.mjs) · [试验](../../observe/world/maintenance-study.mjs) · [场地对照](duration.md) · [依据及局限](../../essay.md#world04)",
        "",
        "先在原有七个初态上比较不同增益和两组指示剂时标。另取六个新初态，只比较关闭反馈与预先选定的一倍增益。"
        "每次从站立开始，试验 12 s。有墙和开放地面都保留重力、空气、温湿和地面接触。"
        "采用完整脉冲图、局部模型、TDT、负荷反馈及前方视觉持续响应，无暗影、风、食物或外加动作。"
        "未起飞、碰撞和持续到结束的记录都保留。以每场最长一段的空中时间为主要比较量，同时检查累计在空中的时间、边界接触、倒置和起飞次数。"
        "观察结束时仍在空中的飞行按已观察的时间计。",
        "",
        "## 哪些信息到达了下行细胞",
        "",
        "用完整图上 OA 细胞在前一个 10 ms 的发放作为输入。其余各层使用局部变量表达慢调制。"
        "模型测试的是受体占据和解除抑制的候选作用。它没有重写全图的 PAM 或 MBON10 脉冲。"
        "滤波的时间尺度参考[OA1.0 报道](https://doi.org/10.1093/nsr/nwae112)的荧光动力学，网络中没有注入论文中的光或电刺激。"
        "慢变化的输入乘以由足部负荷和翼运动形成的活动量，最后加在 22 枚候选下行细胞各自的突触输入上。"
        "位置、仿真时钟、是否飞行的分类结果和上次飞行时间都不参与这条反馈。",
        "",
        "| 投射 | 源组细胞数 | 目标组细胞数 | 有向边 | 接触数 |",
        "|---|---:|---:|---:|---:|",
    ]
    for src, dst, tag in [
        ("oa", "pam", "OA 至 PAM13/14"),
        ("pam", "mbon", "PAM13/14 至 MBON10"),
        ("mbon", "relay", "MBON10 至所有可达中继"),
        ("relay", "drive", "中继至探索起飞候选群"),
    ]:
        edges = graph["paths"][src]
        content.append(
            f"| {tag} | {len(graph['groups'][src])} | {len(graph['groups'][dst])} | {len(edges)} | {sum(e[2] for e in edges)} |"
        )
    content.extend(
        [
            "",
            "“所有可达中继”是指接收过 MBON10 的化学突触且有化学投射至候选群的细胞。只要求两段各有至少一个接触。"
            "表中的计数未按行为挑选，后两段的功能尚不明确。实验采用的背景抑制、非线性、各层的归一化和反馈增益都需要进一步验证。",
            "",
            "## 长度、重复起飞与姿态",
            "",
            "时标 1 取上升 0.34 s 和衰减 5.90 s，时标 2 取 0.60 和 9.4 s。"
            "增益为零时仍计算候选回路，回传的电流为零。表中是每场平均，开头的启动与后续的复飞都可能影响总时长。",
            "",
            "| 初态 | 场地 | 增益 | 时标 | 场数 | 最长段 s | 累计空中 s | 起飞次数 | 边界接触 s | 倒置 s |",
            "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|",
        ]
    )
    for held, group in [(False, "先导"), (True, "另测")]:
        for space, site in [("room", "观察室"), ("floor", "开放地面")]:
            variants = [(0, "optical"), (1, "optical")]
            if not held:
                variants = [
                    (0, "optical"),
                    (0.5, "optical"),
                    (1, "optical"),
                    (2, "optical"),
                    (1, "electrical"),
                ]
            for gain, kinetics in variants:
                run = [
                    summary(r)
                    for r in rows
                    if r["held"] == held
                    and r["space"] == space
                    and r["gain"] == gain
                    and r["kinetics"] == kinetics
                    and not r["block"]
                ]
                assert len(run) == (6 if held else 7)
                vals = " | ".join(
                    f"{mean(a[z] for a in run):.3f}"
                    for z in ["longest", "duration", "flights", "contact", "inverted"]
                )
                content.append(
                    f"| {group} | {site} | {gain} | {1 if kinetics == 'optical' else 2} | {len(run)} | {vals} |"
                )
    content.extend(
        [
            "",
            "## 一倍增益与零增益逐对比较",
            "",
            "两组数字都先列零增益，再列一倍。初次离地用飞行段起点计。峰值采用实验期内各自群体中最大的单细胞代理量。"
            "OA 一列只统计有直接投射到 PAM13 或 PAM14 的 OA 细胞在每次反馈更新被读取的脉冲，最后一个 10 ms 窗口的脉冲尚未读取。",
            "",
            "| 初态 | 场地 | 首次离地 s | 最长段 s | 累计空中 s | 起飞次数 | 倒置 s | OA 脉冲 | PAM 峰值 | 解除抑制峰值 | 回传绝对峰值 |",
            "|---|---|---|---|---|---|---|---:|---:|---:|---:|",
        ]
    )
    for r in rows:
        if r["gain"] != 1 or r["kinetics"] != "optical" or r["block"]:
            continue
        baseline = table[r["seed"], r["space"], 0, "optical", None]
        a, b = map(summary, (baseline, r))

        def fmt(t):
            return "—" if t is None else str(t)

        values = " | ".join(
            fmt(a[k]) + " / " + fmt(b[k]) for k in ["first", "longest", "duration", "flights", "inverted"]
        )
        label = "另测" if r["held"] else "先导"
        place = "观察室" if r["space"] == "room" else "开放地面"
        count = sum(x[names.index("oaSpikes")] for x in r["samples"])
        peaks = " | ".join(f"{r['peak'][k]:.4f}" for k in ["binding", "disinhibition", "active"])
        content.append(f"| {label} {r['seed']} | {place} | {values} | {count} | {peaks} |")
    blocked = [r for r in rows if r["block"]]
    assert len(blocked) == 6
    for r in blocked:
        ref = table[r["seed"], r["space"], 0, "optical", None]
        assert ref["poseDigest"] == r["poseDigest"] and ref["animals"] == r["animals"]
    content.extend(
        [
            "",
            "## 断路核对",
            "",
            "种子 495 的两种场地各做三次单独干预。阻断额外的 OA 受体输入、阻断 PAM 代理对 MBON10 的调制、阻断 MBON10 对中继的去抑制都使回传为零。"
            "六次的已有神经、运动及生理读数和完整姿态摘要都与对应零增益条件一致。"
            "这是对候选支路的计算检查。活体中抑制整枚细胞会改变其他支路，不能从此直接得到相同预言。",
            "",
            "[原始文件](maintenance.json)的 anatomy 记录全图序号、标本 bodyId、原始接触和中继符号。"
            "samples 按 50 ms 汇总，第一列为当段脉冲数，其余为段内均值。"
            "实测解剖和文献中的调制方向并不能唯一确定背景活动、耦合方式或增益。",
        ]
    )
    return "\n".join(content) + "\n"
