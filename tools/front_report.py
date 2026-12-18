"""Compare paired flight trials while retaining failed flights and trial endings."""

import csv
import io
import json
from itertools import pairwise
from pathlib import Path
from statistics import mean

root = Path(__file__).resolve().parents[1] / "results/world"
labels = {"replication": "首批", "validation": "第二批", "independent": "新增验证"}
climates = {18: "微风", 4: "静风"}


def read(name):
    return json.loads((root / (name + ".json")).read_text())


def archive():
    out = {}
    for k in ("replication", "validation"):
        for r in read(k):
            if r["scene"] in climates:
                out[r["seed"], r["scene"]] = {**r, "cohort": k, "frontAdapt": False}
    return out


def windows(a):
    return [sum(k < f["start"] <= k + 2500 for f in a["flights"]) for k in (0, 2500, 5000)]


def extra(r, key, op=mean):
    ps = r["perSecond"]
    j = ps["columns"].index(key)
    return op(v[j] for v in ps["samples"])


def details(r):
    a = r["animals"][0]
    bouts = a["flights"]
    end = r["steps"]
    last = bouts[-1]["last"] if bouts else 0
    pauses = [(c["start"] - b["last"] - 1) for b, c in pairwise(bouts)]
    checks = windows(a)
    assert sum(checks) == a["takeoffs"]
    support = r["perSecond"]["columns"].index("supported")
    orientation = r["perSecond"]["columns"].index("inverted")
    real = 0
    for before, after in pairwise(bouts):
        slots = r["perSecond"]["samples"][(before["last"] + 99) // 100 : (after["start"] - 1) // 100]
        real += int(any(s[support] == 1 and s[orientation] == 0 for s in slots))
    return {
        "cohort": r["cohort"],
        "seed": r["seed"],
        "scene": r["scene"],
        "vision": "l2" if r["frontAdapt"] else "static",
        "first25": checks[0],
        "middle25": checks[1],
        "last25": checks[2],
        "flights": len(bouts),
        "repeated": max(len(bouts) - 1, 0),
        "repeatedAfterFullSupportBin": real,
        "airS": a["airTicks"] / 100,
        "rimS": a["rimTicks"] / 100,
        "invertedS": a["invertedTicks"] / 100,
        "endUp": a["endUprightCos"],
        "touchingGroundS": round(extra(r, "supported", sum), 2),
        "stillS": a["stationary"] / 100,
        "lastLiftS": bouts[-1]["start"] / 100 if bouts else None,
        "tailS": (end - last) / 100,
        "longestFinishedGapS": max(pauses) / 100 if pauses else None,
        "averageFront": round(extra(r, "front"), 5),
        "averageInhibitorySignal": round(extra(r, "inhibitoryInput" if r["frontAdapt"] else "front"), 5),
        "arousal": round(extra(r, "arousal"), 6),
        "spikes": a["cns"]["spikes"],
        "motorSpikes": a["cns"]["motor"],
        "poseDigest": r["poseDigest"],
    }


def compare():
    source = archive()
    for r in read("contrast"):
        if not r["frontAdapt"]:
            assert r["cohort"] == "independent" and (r["seed"], r["scene"]) not in source
            source[r["seed"], r["scene"]] = r
    pairs = []
    for live in read("contrast"):
        if not live["frontAdapt"]:
            continue
        old = source[live["seed"], live["scene"]]
        for flag in ["seed", "scene", "tdt", "grip", "environment", "stimulus", "cohort", "steps"]:
            assert old[flag] == live[flag]
        assert not old["stimulus"]
        pairs.append((old, live))
    assert len(pairs) == len(source) == 36
    assert len({a["seed"] for a, b in pairs}) == 18
    return pairs


def report():
    data = compare()
    records = [(details(a), details(b)) for a, b in data]
    out = io.StringIO()
    writer = csv.DictWriter(out, fieldnames=list(records[0][0]), lineterminator="\n")
    writer.writeheader()
    for pair in records:
        writer.writerows(pair)
    text = [
        "# 如果正前方的画面一直不变",
        "",
        "[全部场景](README.md) · [视觉机制](../../essay.md#world04) · [逐次表](contrast.csv) · [逐秒读数](contrast.json) · [前视断路对照](edge.md)",
        "",
        "原先两批长试验中有部分个体贴着墙很久不再飞。取消前视对探索起飞的全部抑制会改变结果。另一个问题是能否保留初次看见表面的反应，同时允许视觉系统逐渐适应。",
        "",
        "每对试验使用相同初态，比较持续响应与局部 R1–R6 到 L2 的[视觉适应模型](../../motor/front.mjs)。"
        "前后两组都从第一帧开始积分。输入没有给出姿态目标、飞行时刻或地面停留时间。"
        "每次 75 s，25°C，脉冲跳肌和前后足负荷反馈，无暗影、食物、同伴或移动暗点。"
        "转向与着陆仍使用完整的场地视觉输入。位置一旦分开，新的感觉反馈也会分开。",
        "",
        "首批和第二批沿用[第一次复测](replication.json)与[后一次验证](validation.json)的持续响应组。两批中有些轨迹已用于发现问题。"
        "新增验证使用另外六个种子，每种风况从头计算两种设置，只用这一批衡量能否迁移到新初态。",
        "",
        "![60 秒切换前视模型的个案](vision.svg)",
        "",
        "上图是另做的[延迟接入试验](https://megagimen.github.io/Cyber-Fruitfly/vision.html?event=after)，用来比较已经靠墙的同一只模拟果蝇。下表中所有视觉模型都从第 1 帧启用。",
        "",
        "## 各组结果",
        "",
        "“三段均起飞”要求前、中、后三个 25 s 时段内各有起飞。以起点归属区间，每一风况沿用至少 4/6 个初态达标的复飞检验。"
        "表中列出的等待为最后一次飞行的末个振翅离地采样至试验结束的观察长度。没有起飞时记为 75 s。"
        "“支撑核实”沿用[独立支撑检查](landings.md)。边界包括侧壁和顶盖。边界与倒置总时长按 10 ms 采样累计，不能换算成碰撞次数。",
        "",
        "| 批次 | 风况 | 前方视觉 | 三段均起飞 | 总离地次数 | 支撑核实 / 复飞次数 | 空中 s | 边界接触 s | 倒置 s | 末尾等待超 25 s 的场数 |",
        "|---|---|---|---:|---:|---:|---:|---:|---:|---:|",
    ]

    def score(r):
        return int(min(r[k] for k in ("first25", "middle25", "last25")) > 0)

    for group, title in labels.items():
        for scene, climate in climates.items():
            for j, tag in enumerate(["持续", "L2 适应"]):
                sub = [
                    pair[j] for pair in records if pair[j]["scene"] == scene and pair[j]["cohort"] == group
                ]
                assert len(sub) == 6
                totals = {
                    k: sum(x[k] for x in sub)
                    for k in (
                        "flights",
                        "repeatedAfterFullSupportBin",
                        "repeated",
                        "airS",
                        "rimS",
                        "invertedS",
                    )
                }
                text.append(
                    f"| {title} | {climate} | {tag} | {sum(map(score, sub))}/6 | {totals['flights']} | {totals['repeatedAfterFullSupportBin']} / {totals['repeated']} | {totals['airS']:.2f} | {totals['rimS']:.2f} | {totals['invertedS']:.2f} | {sum(x['tailS'] > 25 for x in sub)} |"
                )
    text.extend(
        [
            "",
            "![新增六个初态的完整时间记录](contrast-activity.svg)",
            "",
            "## 每一对初态",
            "",
            "每格先列持续响应，再列视觉适应。点击种子或模型名可以在网页重新计算。跨引擎的接触积分可能逐渐偏离保存记录。"
            "各批次从同一解剖标本出发，结果不能作为活体行为概率。",
            "",
            "| 批次 | 风况 | 初态 | 配对 | 飞行段 | 末尾等待 s | 边界接触 s | 倒置 s | 平均前方占据 | 平均抑制输入 |",
            "|---|---|---|---|---:|---:|---:|---:|---:|---:|",
        ]
    )
    for a, b in sorted(
        records, key=lambda p: (list(labels).index(p[0]["cohort"]), p[0]["seed"], -p[0]["scene"])
    ):
        link = f"https://megagimen.github.io/Cyber-Fruitfly/?scene={a['scene']}&seed={a['seed']}&jump=tdt&vision="
        cols = " | ".join(
            f"{a[k]:.3f} / {b[k]:.3f}"
            for k in ("tailS", "rimS", "invertedS", "averageFront", "averageInhibitorySignal")
        )
        text.append(
            f"| {labels[a['cohort']]} | {climates[a['scene']]} | [{a['seed']}]({link}static) | [持续]({link}static) / [适应]({link}l2) | {a['flights']} / {b['flights']} | {cols} |"
        )
    text.extend(
        [
            "",
            "平均抑制输入是乘以 0.33 以前的归一化值。持续组等于平均前方占据。适应组在每一帧先按该帧的视觉输入计算，随后再取整场平均。"
            "两条轨迹会采到不同的图像，改变感受性后若更多时间近墙，整场均值也可能反而更高。",
            "",
            "## 复查",
            "",
            "使用 `node observe/world/contrast-study.mjs --check` 校验记录。种子和条件由[试验文件](../../observe/world/contrast-study.mjs)生成。"
            "用 `--list` 显示所有试验。可指定 `TRIAL_DIR` 分批运行，`--resume` 复用已完成的条目。"
            "视觉时间尺度另见[论文测量](contrast-reference.json)。",
        ]
    )
    return {"contrast.md": "\n".join(text) + "\n", "contrast.csv": out.getvalue()}


def primary_report(names):
    prior = read("twitch")
    compared = read("contrast-primary")
    assert len(prior) == len(compared) == 172
    pairs = list(zip(prior, compared, strict=True))
    for a, b in pairs:
        assert b["frontAdapt"] and not a.get("frontAdapt")
        for k in (
            "scene",
            "trial",
            "seed",
            "portion",
            "initialEnergy",
            "tdt",
            "grip",
            "cut",
            "repeat",
            "bodyOnly",
            "steps",
            "history",
            "environment",
            "stimulus",
            "groundSteps",
            "wingSteps",
        ):
            assert a.get(k) == b.get(k), (a["trial"], k)
        assert len(a["animals"]) == len(b["animals"])
    levels = [
        ("首页全部场景", lambda r: r["trial"].startswith("scene-")),
        ("另测早期越障", lambda r: r["trial"].startswith("clear-")),
        ("十二个空场初态", lambda r: r["trial"].startswith("free-")),
        ("全部脉冲跳肌条件", lambda r: True),
    ]
    txt = [
        "# 切换前方视觉后，其他行为有没有改变？",
        "",
        "[返回实验](README.md) · [持续响应](twitch.json) · [适应响应](contrast-primary.json) · [逐次表格](contrast-primary.csv) · [75 秒记录](contrast.md)",
        "",
        "复用脉冲跳肌组的全部 172 个条件。从第 1 帧开始计算。每对试验共用种子、场地、神经图、食量、气候和干预，仅更换正前方抑制信号的计算。"
        "两组都保留原有的侧向转向、触觉和着陆支路。不同的初期运动可导致后续接收不同的刺激。",
        "",
        "表中同一格先列持续响应，再列 L2 适应。姿态摘要比较全程所有个体的 109 个坐标。发生倒置的场次包括短暂翻转，累计时长按所有个体相加。"
        "最后一行含故意阻断神经、去掉空气和其他压力条件。分组间存在包含关系。",
        "",
        "| 范围 | 配对数 | 姿态相同 | 至少一只离地 | 至少一只吞咽 | 发生倒置 | 倒置合计 s | 接触边界合计 s |",
        "|---|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for label, select in levels:
        subset = [q for q in pairs if select(q[0])]

        def both(field, count=True, subset=subset):
            outputs = []
            for k in [0, 1]:
                if count:
                    outputs.append(str(sum(any(v[field] > 0 for v in pair[k]["animals"]) for pair in subset)))
                else:
                    outputs.append(
                        f"{sum(v[field] for pair in subset for v in pair[k]['animals']) / 100:.2f}"
                    )
            return " / ".join(outputs)

        agree = sum(a["poseDigest"] == b["poseDigest"] for a, b in subset)
        txt.append(
            f"| {label} | {len(subset)} | {agree} | {both('takeoffs')} | {both('intake')} | {both('invertedTicks')} | {both('invertedTicks', False)} | {both('rimTicks', False)} |"
        )
    txt.extend(
        [
            "",
            "## 种子 495 的 20 个场景",
            "",
            "下表的起飞次数、空中时间、摄入量和倒置时间均属于第一只成虫。单独列出所有障碍被从上方越过的情况，横线表示没有障碍。"
            "通过上方只约束躯干，不能排除翅膀或足触墙。链接可重开相同的条件。",
            "",
            "| 场景 | 时长 s | 起飞次数 | 空中 s | 摄入量 | 越过所有墙 | 倒置 s |",
            "|---|---:|---:|---:|---:|---|---:|",
        ]
    )

    def crossings(row):
        return "—" if not row.get("walls") else "是" if all(w["over"] > 0 for w in row["walls"]) else "否"

    for old, live in pairs:
        if not old["trial"].startswith("scene-"):
            continue
        assert old["seed"] == 495
        scene = old["scene"]
        u, v = old["animals"][0], live["animals"][0]
        link = f"https://megagimen.github.io/Cyber-Fruitfly/?scene={scene}&seed=495&jump=tdt&vision="
        txt.append(
            f"| {names[scene]} [持续]({link}static) / [适应]({link}l2) | {old['steps'] / 100:g} | {u['takeoffs']} / {v['takeoffs']} | {u['airTicks'] / 100:.2f} / {v['airTicks'] / 100:.2f} | {u['intake']:.5f} / {v['intake']:.5f} | {crossings(old)} / {crossings(live)} | {u['invertedTicks'] / 100:.2f} / {v['invertedTicks'] / 100:.2f} |"
        )
    txt.extend(["", "## 空场与另测的越障条件", ""])
    for collection, title in ((prior, "持续响应"), (compared, "L2 适应")):
        empty = [r for r in collection if r["trial"].startswith("free-")]
        assert len(empty) == 12
        extra = [r for r in collection if r["trial"].startswith("clear-")]
        assert len(extra) == 8
        txt.append(
            f"- {title}下，空场前六个种子中 {sum(r['animals'][0]['takeoffs'] >= 2 for r in empty[:6])}/6 在 12 秒内至少离地两次，另六个种子中为 {sum(r['animals'][0]['takeoffs'] >= 2 for r in empty[6:])}/6。另测的矮墙和双墙条件中，{sum(crossings(r) == '是' for r in extra)}/8 越过所有障碍，{sum(bool(r['animals'][0]['invertedTicks']) for r in extra)} 个条件出现倒置。"
        )
    txt.extend(
        [
            "",
            "逐次表包含所有配对的实际首飞时刻、边界接触、摄入、倒置、姿态摘要、接触翼面样本和脉冲计数。改变轨迹的原因可能是接触动力学对早期差异的放大。不能把个体上的改进直接解释成神经回路已被活体验证。",
        ]
    )
    data = []
    for old, live in pairs:
        for k, row in enumerate((old, live)):
            for j, a in enumerate(row["animals"]):
                data.append(
                    {
                        "trial": row["trial"],
                        "scene": row["scene"],
                        "seed": row["seed"],
                        "vision": "l2" if k else "static",
                        "animal": j + 1,
                        "durationS": row["steps"] / 100,
                        "cut": row.get("cut"),
                        "flights": a["takeoffs"],
                        "firstLiftS": a["flights"][0]["start"] / 100 if a["flights"] else None,
                        "airS": a["airTicks"] / 100,
                        "invertedS": a["invertedTicks"] / 100,
                        "rimS": a["rimTicks"] / 100,
                        "endUp": a["endUprightCos"],
                        "wingContactSamples": a["wingContactSamples"],
                        "intake": a["intake"],
                        "firstIngestionS": a["firstIngestion"] / 100
                        if a["firstIngestion"] is not None
                        else None,
                        "spikes": (a["cns"] or {}).get("spikes"),
                        "motorSpikes": (a["cns"] or {}).get("motor"),
                        "wallOverCounts": " ".join(str(w["over"]) for w in row.get("walls", [])),
                        "poseDigest": row["poseDigest"],
                    }
                )
    report_table = io.StringIO()
    w = csv.DictWriter(report_table, fieldnames=list(data[0]), lineterminator="\n")
    w.writeheader()
    w.writerows(data)
    return {"contrast-primary.md": "\n".join(txt) + "\n", "contrast-primary.csv": report_table.getvalue()}


def near_plot():
    """Read the actual paired 10 ms display traces; keep both trajectories."""
    series = []
    for mode in ("static", "l2"):
        with (root / ("vision-" + mode + "-tdt.csv")).open() as stream:
            reader = csv.DictReader(stream)
            series.append(
                [
                    {
                        k: float(r[k])
                        for k in ("tick", "front", "frontalInhibition", "octopamineModel", "thoraxMm")
                    }
                    for r in reader
                ]
            )
    run = read("vision-l2")
    left, right = run["window"]["left"], run["window"]["right"]
    start = run["adaptAfterTick"]
    lift = next(b["start"] for b in run["animals"][0]["flights"] if b["start"] > start)
    assert len(series[0]) == len(series[1]) == right - left
    assert series[0][: start - left] == series[1][: start - left]
    w, h = 1140, 654
    x0, x1 = 190, 1092

    def px(t):
        return x0 + (t - left) * (x1 - x0) / (right - left)

    ink = "#183b36"
    teal = "#017664"
    grey = "#6e568c"
    mid = "#566d68"
    s = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img" aria-labelledby="ttl detail">',
        '<title id="ttl">相同的前 60 秒，接入视觉适应后发生了什么？</title>',
        '<desc id="detail">两组从同一个初态重算。下图从上到下分别是前方占据、起飞抑制、候选唤醒活动、胸部高度。金色虚线标注适应组再次离地的时刻。</desc>',
        f'<rect x="0" y="0" width="{w}" height="{h}" rx="17" fill="#f6faf8"/>',
        f'<g fill="{ink}" font-family="system-ui,Noto Sans CJK SC,sans-serif">',
        '<text x="36" y="40" font-size="23" font-weight="650">正前方仍有墙，起飞抑制却逐渐减弱</text>',
        f'<text x="37" y="70" font-size="15" fill="{mid}">静风空场　·　种子 {run["seed"]}　·　两组保留墙壁和触觉　·　10 ms 采样</text>',
        f'<path d="M765 37h42" stroke="{grey}" stroke-width="3" fill="none" stroke-dasharray="6 4"/>',
        '<text x="818" y="43" font-size="16">持续响应</text>',
        f'<path d="M939 37h42" stroke="{teal}" stroke-width="3" fill="none"/>',
        '<text x="992" y="43" font-size="16">L2 适应</text>',
        f'<text x="{px(start):.1f}" y="106" text-anchor="middle" font-size="15" fill="{teal}">接入视觉适应</text>',
        f'<text x="{px(lift):.1f}" y="106" text-anchor="middle" font-size="15" fill="#966019">{lift / 100:.2f} s 再离地</text>',
    ]
    for i, (key, title, caption, top) in enumerate(
        [
            ("front", "正前方占据", "视觉输入", 1),
            ("frontalInhibition", "起飞抑制", "仅前方分量", 0.33),
            ("octopamineModel", "唤醒 OA", "相对信号", 1),
            ("thoraxMm", "胸部高度", "毫米", 15),
        ]
    ):
        y0 = 127 + i * 109
        y1 = y0 + 88
        s.append(f'<text x="36" y="{y0 + 36}" font-weight="600" font-size="17">{title}</text>')
        s.append(f'<text x="36" y="{y0 + 60}" fill="{mid}" font-size="14">{caption}</text>')
        for y, val in ((y0, top), (y1, 0)):
            s.append(
                f'<text x="{x0 - 15}" y="{y + 5}" text-anchor="end" fill="{mid}" font-size="14">{val}</text>'
            )
            s.append(f'<path d="M{x0} {y}H{x1}" stroke="#d2e1db" fill="none"/>')
        for tick in [5800, 6000, 6200, 6400, 6600, 6800, 7000, 7200, 7400, 7500]:
            x = px(tick)
            if i == 3:
                s.append(
                    f'<text x="{x:.2f}" y="574" text-anchor="middle" fill="{mid}" font-size="14">{tick // 100} s</text>'
                )
            s.append(f'<path d="M{x:.2f} {y0}V{y1}" stroke="#dee8e3"/>')
        for mark, color in [(start, teal), (lift, "#ae7223")]:
            s.append(
                f'<path d="M{px(mark):.2f} {y0 - 7}V{y1 + 5}" stroke="{color}" stroke-width="1.6" opacity=".7" stroke-dasharray="4 3"/>'
            )
        for rows, stroke, dash in [(series[1], teal, ""), (series[0], grey, 'stroke-dasharray="6 4"')]:
            pts = []
            for j, r in enumerate(rows):
                assert r["tick"] == left + j + 1
                assert 0 <= r[key] <= top + 1e-7
                pts.append((px(r["tick"]), y1 - r[key] * (y1 - y0) / top))
            # Discard redundant interior vertices on exact horizontal runs.
            visible = [
                f"{x:.2f},{y:.2f}"
                for j, (x, y) in enumerate(pts)
                if j == 0 or j + 1 == len(pts) or not pts[j - 1][1] == y == pts[j + 1][1]
            ]
            s.append(
                f'<polyline points="{" ".join(visible)}" stroke="{stroke}" stroke-width="2.1" fill="none" stroke-linejoin="round" {dash}/>'
            )
    s.append(
        f'<text x="36" y="620" font-size="15" fill="{mid}">第 60 秒只切换前视模型。起飞时刻由运动记录判定。唤醒是模型代理量。两条曲线重叠表示读数相同。</text>'
    )
    s.append("</g></svg>")
    return "\n".join(s) + "\n"


def independent_plot():
    """One aligned row per treatment; show every held-out bout and the full tail."""
    pairs = {(a["seed"], a["scene"]): (a, b) for a, b in compare() if a["cohort"] == "independent"}
    seeds = sorted({seed for seed, _ in pairs})
    assert len(seeds) == 6 and len(pairs) == 12
    style = [("持续", "#826090"), ("适应", "#087966")]
    left, right, top = 230, 971, 126
    h = top + 6 * 110 + 75

    def px(k):
        return left + (right - left) * k / 7500

    lines = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="1136" height="{h}" viewBox="0 0 1136 {h}" role="img" aria-labelledby="ttl desc">',
        '<title id="ttl">新初态下，视觉适应能改变复飞吗？</title>',
        '<desc id="desc">六个新种子，各自以持续视觉和适应视觉在静风和微风下运行 75 秒。每段颜色表示一段实际飞行，虚线分隔 25 秒窗口。</desc>',
        f'<rect x="0" y="0" width="1136" height="{h}" rx="20" fill="#f6faf8"/>',
        '<g fill="#183b36" font-family="system-ui,Noto Sans CJK SC,sans-serif">',
        '<text x="30" y="40" font-size="24" font-weight="650">落地后还会再飞吗？</text>',
        '<text x="30" y="72" font-size="16" fill="#526962">独立验证　·　同一初态，前视通路从第 1 帧开始参与　·　无食物、同伴或外加暗影</text>',
        '<path d="M770 35h21" stroke="#826090" stroke-width="9"/><text x="805" y="41" font-size="16">持续响应</text>',
        '<path d="M930 35h21" stroke="#087966" stroke-width="9"/><text x="965" y="41" font-size="16">L2 视觉适应</text>',
        '<g font-size="14" fill="#536b65" text-anchor="middle">',
        '<text x="73" y="109">种子</text><text x="140" y="109">风况</text><text x="187" y="109">前视</text>',
        '<text x="1050" y="109">段数 / 空中时间</text>',
    ]
    for i in range(7):
        x = px(i * 1250)
        major = i in [2, 4]
        attr = 'stroke="#8aa69c" stroke-width="1.5" stroke-dasharray="5 4"' if major else 'stroke="#dce5e1"'
        lines.extend(
            [
                f'<text x="{x:.1f}" y="109">{i * 12.5:g} s</text>',
                f'<path d="M{x:.1f} {top}V{h - 75}" {attr}/>',
            ]
        )
    for i, seed in enumerate(seeds):
        y = top + 110 * i
        lines.extend(
            [
                f'<text x="73" y="{y + 60}" fill="#183b36">{seed}</text>',
                f'<path d="M25 {y}H1110M120 {y + 55}H1110" stroke="#d9e5df"/>',
            ]
        )
        for j, scene in enumerate((4, 18)):
            lines.append(f'<text x="140" y="{y + 32 + j * 55}" fill="#183b36">{climates[scene]}</text>')
            for k, (r, (label, col)) in enumerate(zip(pairs[seed, scene], style, strict=True)):
                a = r["animals"][0]
                y1 = y + 16 + j * 55 + k * 23
                lines.extend(
                    [
                        f'<text x="187" y="{y1 + 5}" fill="{col}">{label}</text>',
                        f'<path d="M{left} {y1}H{right}" stroke="{col}" opacity=".15"/>',
                        f'<text x="1050" y="{y1 + 5}" fill="{col}">{a["takeoffs"]} / {a["airTicks"] / 100:.2f} s</text>',
                    ]
                )
                for f in a["flights"]:
                    x = px(f["start"] - 1)
                    width = px(f["last"]) - x
                    lines.append(
                        f'<rect x="{x:.2f}" y="{y1 - 6}" width="{width:.2f}" height="12" rx="1.2" fill="{col}"><title>{seed} · {climates[scene]} · {label} · {f["start"] / 100:.2f} s 离地，累计在空中 {f["air"] / 100:.2f} s</title></rect>'
                    )
    lines.extend(
        [
            "</g>",
            f'<path d="M25 {h - 75}H1110" stroke="#d9e5df"/>',
            f'<text x="28" y="{h - 33}" font-size="15" fill="#526962">色段从离地画到该段最后一帧。右栏不计中途短暂停顿。虚线分隔三个 25 秒窗口。</text>',
            "</g></svg>",
        ]
    )
    return "\n".join(lines) + "\n"
