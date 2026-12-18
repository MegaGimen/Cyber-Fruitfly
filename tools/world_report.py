"""Generate the results table from all runs, including missed targets and falls."""

import argparse
import csv
import io
import itertools
import json
from math import ceil, dist
from pathlib import Path
from statistics import mean, median

root = Path(__file__).resolve().parents[1]
folder = root / "results/world"
names = [
    "视觉暗点",
    "单侧果香",
    "双侧果香",
    "同伴相遇",
    "空白对照",
    "同伴与食源",
    "矮墙后水果",
    "高墙后水果",
    "双墙后水果",
    "矮墙无感知",
    "矮墙仅触觉",
    "移动暗点",
    "无热量甜味",
    "逆风循香",
    "双味学习",
    "逼近阴影",
    "温度梯度",
    "风中飞行",
    "自由活动",
    "头部落尘",
]


def number(x, places=2):
    return "—" if x is None else str(round(x, places))


def summary(data):
    text = io.StringIO()
    table = csv.writer(text, lineterminator="\n")
    table.writerow(
        [
            "trial",
            "jumpModel",
            "portion",
            "initialEnergy",
            "scene",
            "sceneName",
            "subject",
            "seed",
            "seconds",
            "mode",
            "cut",
            "temperatureC",
            "RH",
            "kPa",
            "windXmm_s",
            "windYmm_s",
            "gradientC",
            "gustMm_s",
            "rhoKg_m3",
            "meanExposureC",
            "fractionAbove28",
            "thermalPeak",
            "takeoffs",
            "liftTimeSeconds",
            "upwardForceAtConfirmationMicroN",
            "unconfirmedBouts",
            "leftTwitches",
            "rightTwitches",
            "airSeconds",
            "peakHeightMm",
            "medianThoraxHz",
            "medianSweepRadPerSec",
            "peakMeanSweepRadPerSec",
            "peakSweepGain",
            "minUpCos",
            "invertedSeconds",
            "longestInversionSeconds",
            "rimContactTicks",
            "wingContactSamples",
            "wingPenetrationMm",
            "lipContactTick",
            "firstSpreadTick",
            "firstIngestionTick",
            "lastIngestionTick",
            "depletionTick",
            "oralVolume",
            "gulps",
            "intake",
            "endEnergy",
            "endThoraxC",
            "endX",
            "endY",
            "endThoraxZ",
            "facingTargetFraction",
            "debris",
            "headSweepsTicks",
            "socialContactTicks",
            "dynamicSynapses",
            "spikes",
            "sensorySpikes",
            "motorSpikes",
            "distinctSpikingCells",
            "wingCSSpikes",
            "gfc2Spikes",
            "ttmnSpikes",
            "gripScheme",
            "firstDorsalPressureTick",
            "firstAdditionalGripTick",
            "gripTicks",
            "peakGripFraction",
            "invertedBothHindFeetLoadedTicks",
            "firstInversionTick",
            "lastInversionTick",
            "stableAfterInversionTick",
            "allSubjectsPoseSHA256",
        ]
    )
    for trial in data:
        env = trial["environment"]
        for j, a in enumerate(trial["animals"]):
            n = a["cns"] or {}
            table.writerow(
                [
                    trial["trial"],
                    "tdt" if trial.get("tdt") else "graded",
                    trial.get("portion", 3.4 if trial["remaining"] else None),
                    trial.get("initialEnergy", 0.58) if j == 0 else 0.72,
                    trial["scene"],
                    names[trial["scene"]],
                    j + 1,
                    trial["seed"],
                    trial["steps"] / 100,
                    "body" if trial.get("bodyOnly") else "full",
                    trial.get("cut", "intact"),
                    env["temperature"],
                    env["humidity"],
                    env["pressure"],
                    env["windX"],
                    env["windY"],
                    env["gradient"],
                    env["gust"],
                    trial["airDensity"],
                    a.get("meanExposureC"),
                    a.get("above28Fraction"),
                    a.get("thermalPeak"),
                    a["takeoffs"],
                    " ".join(f"{f['start'] / 100:.2f}" for f in a["flights"]),
                    " ".join(str(f["upwardMicroN"]) for f in a["flights"]),
                    a["unsupportedOnly"],
                    *(a["jumpPulses"] or (None, None)),
                    a["airTicks"] / 100,
                    a["heightMm"],
                    a["medianHz"],
                    a["medianSweepRadPerSec"],
                    a["peakMeanSweepRadPerSec"],
                    a["peakSweepGain"],
                    a["minUprightCos"],
                    a["invertedTicks"] / 100,
                    a["longestInversion"] / 100,
                    a["rimTicks"],
                    a["wingContactSamples"],
                    a["maxWingIndentMm"],
                    a["firstLipContact"],
                    a.get("firstSpread"),
                    a["firstIngestion"],
                    a.get("lastIngestion"),
                    a.get("foodDepleted"),
                    a.get("oralBolus"),
                    a.get("gulps"),
                    a["intake"],
                    a["energy"],
                    a["thoraxC"],
                    *a["endMm"],
                    a["targetFrontalFraction"],
                    a["dust"],
                    a["brushTicks"],
                    a["contactTicks"],
                    a["plasticSynapses"],
                    n.get("spikes"),
                    n.get("sensory"),
                    n.get("motor"),
                    n.get("active"),
                    n.get("wingSpikes"),
                    n.get("gfcSpikes"),
                    n.get("jumpSpikes"),
                    trial["grip"],
                    a["traction"]["firstPressure"],
                    a["traction"]["firstForce"],
                    a["traction"]["recruitedTicks"],
                    a["traction"]["peakFraction"],
                    a["traction"]["hindLoadTicks"],
                    a["traction"]["firstInversion"],
                    a["traction"]["lastInversion"],
                    a["traction"]["upright"],
                    trial["poseDigest"],
                ]
            )
    rows = list(csv.reader(io.StringIO(text.getvalue())))
    assert all(len(row) == len(rows[0]) for row in rows)
    return text.getvalue()


def report(data):
    trials = {r["trial"]: r for r in data}
    lines = []
    put = lines.append
    tdt = bool(data[0].get("tdt"))
    model = "tdt" if tdt else "graded"
    alt = "graded" if tdt else "tdt"
    title = "TDT 脉冲收缩" if tdt else "渐变收缩"
    put("# 关节观察室 · " + title)
    put("")
    put(
        f"[两种模型对照](README.md) · [另一个跳肌模型]({alt}.md) · [逐次记录]({'twitch' if tdt else 'trials'}.json) · [场景回放](https://megagimen.github.io/Cyber-Fruitfly/flight.html?jump={model})"
    )
    put("")
    put(
        f"保留 {len(data)} 组试验，时长合计 {sum(r['steps'] for r in data) / 100:.1f} 个仿真秒。"
        "每次都从指定的场景和初态开始，使用浏览器同一份 MuJoCo WASM。"
        "右侧的干预在开始前固定。行为名称不参与执行器计算。"
    )
    put("")
    put(
        f"[所有个体 CSV](summary.csv) · [姿态表](scene-4{'-tdt' if tdt else ''}.csv) · "
        "[脉冲对照](pulses.json) · [翻身试验](overturn.json) · [论文数据](literature.json) · "
        "[参数解释](../../observe/WORLD.md)"
    )
    put("")
    put("## 空场复飞")
    put("")
    put(
        "空场中没有外加暗影、食物、同伴和移动暗点。起飞判据要求有翼振、失去支撑、"
        "至少 5 次离地采样、至少 0.75 mm 的胸部上升和平均向上流体力达到体重的 30%。"
        "短于或等于 80 ms 的触底合并到同一段。"
        "第一个 12 秒试验用于展示。先导组参与了修正，另测组使用六个预先列出的新种子。"
    )
    put("")
    put("| 用途 | 种子 | 起飞时刻（秒） | 空中秒数 | 倒置秒数 |")
    put("|---|---:|---|---:|---:|")
    groups = [("示例", [trials["scene-4"]])]
    free = [r for r in data if r["trial"].startswith("free-")]
    assert len(free) == 12
    groups.extend([("先导", free[:6]), ("另测", free[6:])])
    for label, group in groups:
        for r in group:
            a = r["animals"][0]
            times = "、".join(f"{f['start'] / 100:.2f}" for f in a["flights"]) or "—"
            put(
                f"| {label} | {r['seed']} | {times} | {a['airTicks'] / 100:.2f} | {a['invertedTicks'] / 100:.2f} |"
            )
    put("")
    novel = [r["animals"][0] for r in free[6:]]
    gaps = [b["start"] - a["last"] - 1 for f in novel for a, b in itertools.pairwise(f["flights"])]
    put(
        f"另测组有 {sum(a['takeoffs'] >= 2 for a in novel)}/6 次出现复飞，"
        f"已记录的段间地面时间中位数 {median(gaps) / 100:.2f} s。样本量很小，"
        "段间统计不包含开始至首次离地、末次落地至观察结束的时间。"
    )
    put("")
    long = trials["long-blank"]["animals"][0]
    put("![连续空场试验](long-tdt.svg)" if tdt else "![连续空场试验](long-flight.svg)")
    put("")
    put(
        f"单独用种子 20261217 连续运行 75 s。第一段在 {long['flights'][0]['start'] / 100:.2f} s，"
        f"最后一段始于 {long['flights'][-1]['start'] / 100:.2f} s。"
        "这一轮还检查了 6 秒关节子帧缓存和 60 秒历史缓存越界后的回看。"
    )
    put("")
    put(
        f"[浏览器复核](chromium{'-tdt' if tdt else ''}.csv)保存 Chromium 实跑空场种子 495 的每帧位置、"
        "放电计数和 109 个 float32 坐标的摘要。不同引擎可能因舍入和接触反馈逐渐分开。"
    )
    put("")
    put(
        "[障碍开发试跑](calibration.csv)保留单独调节光流以及同时调节着陆和垂直通路的 38 条试验。"
        "表中的累计翼接触样本数不等于碰撞事件数。[接触方向错误样例](contact-regression.json)"
        "另存修正前的矮墙和双墙试验。它们均不计入独立场景。"
    )
    put("")
    put("## 二十个场景")
    put("")
    put(
        "以下均使用种子 495，双体场景此表只列第一只。峰高以参考站姿胸高 1.32 mm 为零点。"
        "倒置指身体背侧轴在世界竖直方向的投影小于 0。摄入是吞入体积代理，不能直接换算为能量。"
    )
    put("")
    put("| 场景 | 秒数 | 起飞次数 | 空中秒数 | 峰高 mm | 倒置秒数 | 翼接触采样 | 摄入 |")
    put("|---|---:|---:|---:|---:|---:|---:|---:|")
    for i, name in enumerate(names):
        r = trials[f"scene-{i}"]
        a = r["animals"][0]
        put(
            f"| [{name}](https://megagimen.github.io/Cyber-Fruitfly/?vision=static&scene={i}&seed=495&jump={model}) "
            f"| {r['steps'] / 100:g} | {a['takeoffs']} | {a['airTicks'] / 100:.2f} | {a['heightMm']:.2f} "
            f"| {a['invertedTicks'] / 100:.2f} | {a['wingContactSamples']} | {a['intake']:.3f} |"
        )
    put("")
    put("## 直接对照")
    put("")
    put(
        "下列名称对应[协议](../../observe/world/protocols.mjs)。起飞支路干预和运动细胞干预是不同的操作。"
        "重复暗影试验才会按预设间隔再次施加外部刺激。不同试验的观察窗口有别。"
    )
    put("")
    put("| 条件 | 秒数 | 起飞次数 | 峰高 mm | 倒置秒数 | 首次吞咽 s |")
    put("|---|---:|---:|---:|---:|---:|")
    thermal_groups = ("cool-", "room-", "thin-shadow-", "mild-shadow-")
    climate = ("t-", "kinetics-", "wind-", "p-", "hot-", "humid-", "dry-", "sidewind-", "fixed-", "thin-cold")
    for r in data:
        k = r["trial"]
        if k.startswith(("scene-", "free-", "clear-") + thermal_groups + climate):
            continue
        a = r["animals"][0]
        t = a["firstIngestion"]
        put(
            f"| {k} | {r['steps'] / 100:g} | {a['takeoffs']} | {a['heightMm']:.2f} "
            f"| {a['invertedTicks'] / 100:.2f} | {number(None if t is None else t / 100)} |"
        )
    put("")
    put("## 气候与较强气流")
    put("")
    put(
        "中位频率只对胸部振幅代理大于 0.7 的帧计算。这个量可以在果蝇未成功离地时出现。"
        "没有可计算的帧会留空。拍幅系数只表示翼铰链调制的最大倍率，翼角仍由关节求解。"
        "fixed 组移除负荷补偿。kinetics 组将胸部频率和步频的温度系数固定。"
    )
    put("")
    put("| 条件 | °C | kPa | kg/m³ | 起飞 | 中位 Hz | 拍幅系数 | 峰高 mm | 倒置秒数 | 碰边帧数 |")
    put("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|")
    for r in data:
        k = r["trial"]
        if not k.startswith(climate):
            continue
        a = r["animals"][0]
        env = r["environment"]
        put(
            f"| {k} | {env['temperature']} | {env['pressure']} | {r['airDensity']:.3f} "
            f"| {a['takeoffs']} | {number(a['medianHz'], 1)} | {a['peakSweepGain']:.3f} "
            f"| {a['heightMm']:.2f} | {a['invertedTicks'] / 100:.2f} | {a['rimTicks']} |"
        )
    put("")
    put("### 降温后是不想飞，还是飞不动？")
    put("")
    put(
        "换四个初态，比较同一种子下的起飞次数。前三列为空场 8 秒，"
        "撤掉冷感调制只关闭探索起飞支路上的附加抑制。"
        "后三列在 0.55 秒给予一次暗影，总时长 2.6 秒。低气压组温度为 25°C。"
        "这些是计算实验，持续时间、刺激和评分与活体研究不同。"
    )
    put("")
    put("| 种子 | 25°C | 18°C | 18°C 撤冷感调制 | 18°C 暗影 | 23.8°C 暗影 | 85 kPa 暗影 |")
    put("|---:|---:|---:|---:|---:|---:|---:|")
    blocks = ["room-free-", "cool-free-", "cool-drive-", "cool-shadow-", "mild-shadow-", "thin-shadow-"]
    seeds = [r["seed"] for r in data if r["trial"].startswith("cool-shadow-")]
    rows = [[trials[k + str(seed)]["animals"][0]["takeoffs"] for k in blocks] for seed in seeds]
    for seed, row in zip(seeds, rows, strict=True):
        put(f"| {seed} | " + " | ".join(map(str, row)) + " |")
    put(
        "| 有离地的试验 | "
        + " | ".join(f"{sum(v > 0 for v in col)}/{len(col)}" for col in zip(*rows, strict=True))
        + " |"
    )
    put("")
    put("### 反转温度梯度")
    put("")
    put(
        "每次 4 s，中心气温 26°C。正温差时北热南冷，负温差时南热北冷。平均温度来自身体所在位置的空气。试验没有指定目的地。"
    )
    put("")
    put("| 条件 | 种子 | 温差 °C | 平均暴露 °C | 超过 28°C 时间比 | 终点 y mm | 末温 °C |")
    put("|---|---:|---:|---:|---:|---:|---:|")
    for r in data:
        if r["scene"] != 16 or not r["environment"]["gradient"]:
            continue
        a = r["animals"][0]
        put(
            f"| {r['trial']} | {r['seed']} | {r['environment']['gradient']} | {a['meanExposureC']:.2f} | {a['above28Fraction']:.1%} | {a['endMm'][1]:.2f} | {a['ambientC']:.2f} |"
        )
    put("")
    put("## 落地后的进食")
    put("")
    put("表中起飞次数只统计首次吞咽之后的新一段飞行。未进食则留空。体积是相对单位。")
    put("")
    put("| 条件 | 初始食量 | 触液 s | 首次吞咽 s | 吞咽次数 | 摄入 | 口中残留 | 食源余量 | 之后起飞 |")
    put("|---|---:|---:|---:|---:|---:|---:|---:|---:|")
    for r in data:
        if r["scene"] not in (1, 6, 7, 8, 12, 13) or r["steps"] < 500:
            continue
        a = r["animals"][0]
        first = a["firstIngestion"]

        def tick(k):
            return number(k / 100 if k is not None else None)

        after = number(sum(f["start"] > first for f in a["flights"])) if first else "—"
        put(
            f"| {r['trial']} | {r.get('portion', 3.4)} | {tick(a['firstLipContact'])} | {tick(first)} | {a['gulps']} | {a['intake']:.5f} | {a['oralBolus']:.5f} | {r['remaining'][0]:.5f} | {after} |"
        )
    put("")
    put("## 另外的带墙试验")
    put("")
    put(
        "每次只观察前 2 秒。穿过全部墙上方按躯干轨迹判定，仍可能擦到墙。"
        "物理接触次数按接触开始统计，翼接触采样含整个场地。"
    )
    put("")
    put("| 条件 | 各墙上方通过次数 | 各墙接触次数 | 翼接触采样 | 倒置秒数 |")
    put("|---|---|---|---:|---:|")
    for r in data:
        if not r["trial"].startswith("clear-"):
            continue

        def counts(field, walls=r["walls"]):
            return "、".join(str(x[field]) for x in walls)

        a = r["animals"][0]
        put(
            f"| {r['trial']} | {counts('over')} | {counts('collisions')} | {a['wingContactSamples']} "
            f"| {a['invertedTicks'] / 100:.2f} |"
        )
    put("")
    put("## 复查")
    put("")
    put(
        "在仓库根目录运行 `npm run test:world` 核对已记录值，运行 `npm run research:world` 重新计算。"
        "实验使用模拟个体，种子重复不代表不同活体动物。菌群、缺氧、激素浓度的绝对单位和逐突触电生理参数均未完整建模。"
    )
    return "\n".join(lines) + "\n"


def flight_plot(data):
    trial = next(r for r in data if r["trial"] == "long-blank")
    a = trial["animals"][0]
    bouts = a["flights"]
    home = trial["steps"]
    gap, start, end = max(
        (b["start"] - a["last"] - 1, a["last"] + 1, b["start"]) for a, b in itertools.pairwise(bouts)
    )
    axis = 264
    maximum = max(f["peak"] for f in bouts)
    unit = 5 if maximum <= 20 else 10
    ceiling = unit * ceil(maximum / unit)
    scale = 156 / ceiling

    def x(t):
        return 70 + 942 * t / home

    lines = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1060 343" width="1060" height="343" role="img" aria-labelledby="title caption">',
        '<title id="title">空场中每段飞行的离地时刻和峰值上升量</title>',
        f'<desc id="caption">{home / 100:g} 秒，共 {len(bouts)} 段飞行，段间最长 {gap / 100:.2f} 秒。</desc>',
        '<rect width="1060" height="343" rx="20" fill="#f6faf8"/>',
        '<g font-family="system-ui, Noto Sans CJK SC, sans-serif" fill="#173f3c">',
        f'<text x="38" y="44" font-size="24" font-weight="650">同一只果蝇的 {home / 100:g} 秒空场记录</text>',
        f'<text x="1020" y="43" font-size="17" text-anchor="end">起飞 {len(bouts)} 次　·　空中 {a["airTicks"] / 100:.2f} 秒</text>',
        '<text x="39" y="82" font-size="15" fill="#46635e">峰值上升量（mm）</text>',
    ]
    for h in range(0, ceiling + 1, unit):
        y = axis - h * scale
        lines.append(f'<path d="M70,{y} H1012" stroke="#cfddd7"/>')
        lines.append(f'<text x="54" y="{y + 5}" text-anchor="end" font-size="15" fill="#476861">{h}</text>')
    for t in range(0, home + 1, 1500):
        lines.append(f'<text x="{x(t):.2f}" y="291" font-size="16" text-anchor="middle">{t / 100:g} s</text>')
    for f in bouts:
        t = x(f["start"])
        y = axis - scale * f["peak"]
        width = 4.0
        lines.append(
            f"<g><title>{f['start'] / 100:.2f} s 离地，峰值 {f['peak']:.2f} mm，空中 {f['air'] / 100:.2f} s</title>"
        )
        lines.append(
            f'<rect x="{t - width / 2:.2f}" y="{y:.2f}" width="{width:.2f}" height="{axis - y:.2f}" rx="1.5" fill="#62b4a2"/>'
        )
        lines.append(f'<circle cx="{t:.2f}" cy="{y:.2f}" r="4.5" fill="#116854"/></g>')
    x1, x2 = x(start), x(end)
    lines.append(f'<path d="M{x1:.2f},217 v-9 H{x2:.2f} v9" fill="none" stroke-width="2" stroke="#b66019"/>')
    lines.append(
        f'<text x="{max(146, min(952, (x1 + x2) / 2)):.2f}" y="197" font-size="14" fill="#994c0f" text-anchor="middle">最长间隔 {gap / 100:.2f} 秒</text>'
    )
    lines.append(
        f'<text x="38" y="324" font-size="14" fill="#496661">每个点对应一次离地，纵轴为相对起跳位置的最大上升量。无外加暗影，种子 {trial["seed"]}。</text>'
    )
    lines.append("</g></svg>")
    return "\n".join(lines) + "\n"


def speed_section(trials):
    lines = [
        "## 起跳后还飞得多快",
        "",
        "种子 495 的 12 s 空场记录，把相邻两个 10 ms 时刻的胸部三维距离除以 0.01 s。"
        "只取起飞至落地的同一段内的相邻点，包含确认前的起始段。两版示例的飞行段内部都没有触底间隔。"
        "样本是同一只动物的连续位移，均值按时间加权。",
        "",
        "| 跳肌 | 飞行段 | 位移样本 | 平均 mm/s | 中位 mm/s | 最高 mm/s |",
        "|---|---|---:|---:|---:|---:|",
    ]
    for n, tag, source in [(1, "脉冲", "scene-4-tdt.csv"), (0, "渐变", "scene-4.csv")]:
        with (folder / source).open() as f:
            pos = {
                int(r["tick"]): tuple(float(r[k]) for k in ("xMm", "yMm", "thoraxMm"))
                for r in csv.DictReader(f)
            }
        assert len(pos) == trials[n]["scene-4"]["steps"]
        all_speeds = []

        def row(label, v, tag=tag, source=source):
            lines.append(
                f"| [{tag}]({source}) | {label} | {len(v)} | {mean(v):.1f} | {median(v):.1f} | {max(v):.1f} |"
            )

        for j, bout in enumerate(trials[n]["scene-4"]["animals"][0]["flights"]):
            assert bout["last"] - bout["start"] + 1 == bout["air"]
            v = [dist(pos[k], pos[k - 1]) * 100 for k in range(bout["start"] + 1, bout["last"] + 1)]
            all_speeds.extend(v)
            row(str(j + 1), v)
        row("合并", all_speeds)
    lines.extend(
        [
            "",
            "本表的速率包含升降。网页“移动速度”是先对水平速度分量做 55 ms 时间常数的低通滤波、再求大小的读数。"
            "另一个起飞试验测量的是前 2 ms 的全身质心速度，三种统计的时间与对象不同。",
            "",
            "[360 mm 立方体内的活蝇群体追踪](https://doi.org/10.1371/journal.pone.0129657)报告飞行均速超过 400 mm/s。"
            "此处单只模拟果蝇的速度较低。场地仅 104 × 64 × 40 mm，采样率、轨迹选择、视觉背景和群体条件也不同。"
            "论文第 3.2 节指出个体停在墙上后再次出现可能会换编号。不能用这些分段轨迹直接标定同一只果蝇的复飞间隔。",
            "",
        ]
    )
    return lines


def righting(rows):
    text = [
        "## 倒置之后",
        "",
        "关掉背部触地引起的主动展翅，观察能否在 1.45 s 内连续 80 ms 有支撑且背部朝上。"
        "下表要求同时没有主动翻身翼信号和超过阈值的振翅。保留翼的质量和被动接触。"
        "三组使用相同姿态，只改变[前后足抓附与屈伸](../../motor/grasp.mjs)。"
        "各行的角度和种子不同，不能跨行比较全图的作用。",
        "",
        "| 设置 | 基础抓附 | 直接加强 | 负荷反馈 | 反馈组仍未达到标准的起始角度 |",
        "|---|---:|---:|---:|---|",
    ]
    for group, tag in (("calibration", "局部调试"), ("probe", "局部另测"), ("full", "全图另测")):
        pairs = [
            [x for x in rows if x["group"] == group and x["grip"] == grip]
            for grip in (False, True, "feedback")
        ]
        assert (
            [x["angle"] for x in pairs[0]] == [x["angle"] for x in pairs[1]] == [x["angle"] for x in pairs[2]]
        )

        def passed(x):
            return x["first"] and not x["activeWingResponse"] and not x["wingBeats"]

        cols = [f"{sum(1 for x in subset if passed(x))}/{len(subset)}" for subset in pairs]
        failed = "、".join(str(x["angle"]) + "°" for x in pairs[2] if not passed(x)) or "—"
        text.append(f"| {tag} | {cols[0]} | {cols[1]} | {cols[2]} | {failed} |")
    text += [
        "",
        "[全部抓附试验](grasp.json)含保留展翅和阻断腿部运动池的对照。"
        "[网页试验](https://megagimen.github.io/Cyber-Fruitfly/?vision=static&scene=blank&seed=381&mode=body&roll=180&grip=firm&cut=noRightingWing)可直接观察仰卧初态。",
        "",
    ]
    return text


def access_report(rows):
    labels = {
        "tiny": "0.01 单位，留在场内",
        "continuous": "0.10 单位，留在场内",
        "withdraw": "0.10 单位，8 s 撤走",
        "return": "0.10 单位，8 s 撤走，10 s 放回",
    }
    by = {r["name"]: r for r in rows}
    text = [
        "## 摄入相同后，单独移走剩下的食物",
        "",
        "![保留、撤走、放回](food-access.svg)",
        "",
        "[观察三次试验](https://megagimen.github.io/Cyber-Fruitfly/meal.html?access=return&event=after)，可用下拉菜单在同一个时刻切换记录。",
        "",
        "种子 495，单侧果香。[网页可手动操作](https://megagimen.github.io/Cyber-Fruitfly/?vision=static&scene=fruit&portion=0.10&seed=495&scent=1)。"
        "进入气温菜单，点“撤走食源”。进入口内的液体继续经过咽泵，空气里已有的气味继续扩散。"
        "还可放回同一份余量。自动定时撤走只用于[这份实验脚本](../../observe/world/food-access.mjs)。",
        "",
        "三次 0.10 单位试验在 8.00 s 时的全部姿态历史摘要和读数一致。撤走组和放回组的一致性延伸到 10.00 s。"
        "干预在列出的时刻采样之后执行，下一次知觉采样间隔是 10 ms。"
        "另两个 75 s 的试验把 24 s 对照延长，前 24 s 对照相应存档逐帧复核。"
        "[原始测量](food-access.json)还保留了味觉、口内体积和内分泌状态。",
        "",
        "| 食物 | 第 8 秒摄入 | 8 至 24 s 再次离地 | 随后至 75 s 离地次数 | 最终摄入 | 场内剩余 | 场外剩余 |",
        "|---|---:|---|---:|---:|---:|---:|",
    ]
    for name in ("tiny", "continuous", "withdraw", "return"):
        r = by[name]
        a = r["animals"][0]
        t = [b["start"] / 100 for b in a["flights"] if 800 < b["start"]]
        before = "、".join(f"{x:.2f}" for x in t if x <= 24) or "无"
        late = str(sum(x > 24 for x in t)) if r["steps"] == 7500 else "未测"
        text.append(
            f"| {labels[name]} | {r['trace'][0]['intake']:.5f} | {before} | {late} | {a['intake']:.5f} | {r['remaining'][0]:.5f} | {r['held']:.5f} |"
        )
    text.extend(
        [
            "",
            "下表跟踪同体积配对中，足端是否还能尝到甜味，以及触角是否仍能闻到气味。"
            "足端取六足最大值，嗅觉取双触角输入均值。OA 为唤醒代理，不能当作实测浓度。",
            "",
            "| 时刻 s | 足端甜味（保留／撤走） | 气味（保留／撤走） | OA（保留／撤走） | 胰岛素代理（保留／撤走） |",
            "|---:|---:|---:|---:|---:|",
        ]
    )
    for a, b in zip(by["continuous"]["trace"], by["withdraw"]["trace"], strict=False):
        assert a["tick"] == b["tick"]

        def pair(k, a=a, b=b):
            vals = [mean(s[k]) if k == "odor" else s[k] for s in (a, b)]
            return " / ".join(f"{x:.3f}" for x in vals)

        text.append(
            f"| {a['tick'] / 100:.2f} | {pair('tarsal')} | {pair('odor')} | {pair('arousal')} | {pair('insulin')} |"
        )
    text.extend(
        [
            "",
            "此处改变了后续甜味、接触和气味释放，不能分辨其各自贡献。撤走和放回都不直接改变唤醒电流、肌肉或飞行次数。",
            "",
        ]
    )
    return text


def repeat_report(rows, access):
    """Report new seeds without filtering on a successful meal or a successful flight."""
    long = [r for r in rows if r["scene"] in (4, 18)]
    meals = [r for r in rows if r["scene"] in (1, 12)]
    assert len(long) == 12 and len(meals) == 24
    seeds = list(dict.fromkeys(r["seed"] for r in rows))
    assert len(seeds) == 6
    text = [
        "# 落地后能否复飞",
        "",
        "[回到汇总](README.md) · [全部 36 次试验](replication.json) · [协议与判定](../../observe/world/replication.mjs)",
        "",
        "这组数据单独检验两个现象。长试验观察三个 25 秒时段里是否都有起飞。"
        "取食试验检查初始果液量和营养条件改变后，是否还会出现吞咽、吸尽以及再次起飞。"
        "首次设置这六个初态时，原有的起飞参数已固定。后来用其中一次翻倒研究了额外抓附。另有[新种子的独立验证](support.md)。各组共用雄性连接图、脉冲跳肌和全身关节模型。"
        "同一初态下的配对试验共享随机种子。所有运行均无外加暗影和移动目标。",
        "",
        "## 首页微风和静风空场",
        "",
        "![12 次长试验的飞行时间](repeated.svg)",
        "",
        "默认自由活动场有 −6 mm/s 的沿 x 方向风及 12 mm/s 的阵风参数，空场二者均为 0。"
        "各跑 75 s。以实际离地的时刻分组，25 s 和 50 s 两个端点计入前一时段。"
        "事先规定两种场景都至少有 4/6 个初态在三段内各起飞一次。"
        "这项标准只检查持续性，没有用活体数据指定起飞次数。",
        "",
        "| 场景与种子 | 前 25 s | 中 25 s | 后 25 s | 总次数 | 空中 s | 最长段间 s | 最后离地 s | 倒置 s | 逃逸计数 |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    put = text.append
    for scene, label in ((18, "微风"), (4, "静风")):
        counts = []
        passed = 0
        for r in long:
            if r["scene"] != scene:
                continue
            a = r["animals"][0]
            f = a["flights"]
            windows = [sum(k < b["start"] <= k + 2500 for b in f) for k in (0, 2500, 5000)]
            counts.append(len(f))
            passed += int(all(windows))
            assert sum(windows) == len(f)
            gaps = [(v["start"] - u["last"] - 1) / 100 for u, v in itertools.pairwise(f)]
            gap = f"{max(gaps):.2f}" if gaps else "—"
            last = f"{f[-1]['start'] / 100:.2f}" if f else "—"
            url = f"https://megagimen.github.io/Cyber-Fruitfly/?vision=static&scene={scene}&seed={r['seed']}"
            put(
                f"| [{label} {r['seed']}]({url}) | "
                + " | ".join(map(str, windows))
                + f" | {len(f)} | {a['airTicks'] / 100:.2f} | {gap} | {last} | {a['invertedTicks'] / 100:.2f} | {r['counts']['escapes']} |"
            )
        put(
            f"| **{label}三段均起飞 {passed}/{len(counts)}** | | | | **{min(counts)} 至 {max(counts)}** | | | | | |"
        )
    put("")
    put(
        "最长间隔只统计相邻两段飞行之间的地面停留。观察开头和结尾可能还有更长的停留。"
        "表中也保留由场地边界和自身运动引起的惊跳报警，避免把它们误解为外加刺激。"
    )
    put("")
    put("## 改变食量与营养")
    put("")
    put(
        "在相同位置放一滴 0.01 或 0.10 单位的果液，每次观察 24 s。"
        "无热量甜味组沿用场景 12，同时去掉营养和蛋白值，保留甜味、气味和接触范围。"
        "每个种子四组轨迹在首次唇瓣触液之前及当帧的 109 个姿态坐标按 float32 核对 SHA-256。"
        "如果没有接触，则对照全段。进入口腔的液体可能在食源吸尽后才真正吞入。"
    )
    put("")
    put(
        "| 条件与种子 | 初始量 | 触液 s | 吸尽 s | 首吞 s | 摄入 | 食源剩余 | 首吞后起飞 | 首吞至再飞 s | 末能量 |"
    )
    put("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|")
    stats = {}

    def tick(x):
        return "—" if x is None else f"{x / 100:.2f}"

    for r in meals:
        a = r["animals"][0]
        label = "有营养" if r["scene"] == 1 else "无热量"
        dose = r["portion"]
        first = a["firstIngestion"]
        fly = [f["start"] for f in a["flights"] if first is not None and f["start"] > first]
        n = len(fly) if first is not None else "—"
        delay = tick(fly[0] - first) if fly else "—"
        url = f"https://megagimen.github.io/Cyber-Fruitfly/?vision=static&scene={r['scene']}&seed={r['seed']}&portion={dose}&scent=1"
        put(
            f"| [{label} {r['seed']}]({url}) | {dose:.2f} | {tick(a['firstLipContact'])} | {tick(a['foodDepleted'])} | {tick(first)} | {a['intake']:.5f} | {r['remaining'][0]:.5f} | {n} | {delay} | {a['energy']:.5f} |"
        )
        stats.setdefault((label, dose), []).append(
            (first is not None, a["foodDepleted"] is not None, bool(fly))
        )
    put("")
    put("| 条件 | 初始量 | 吞咽 | 吸尽 | 首吞后再次起飞 |")
    put("|---|---:|---:|---:|---:|")
    for (label, dose), values in stats.items():
        put(
            f"| {label} | {dose:.2f} | "
            + " | ".join(f"{sum(col)}/{len(col)}" for col in zip(*values, strict=True))
            + " |"
        )
    put("")
    put(
        "分母包括未进食的试验。逐次表中的横线表示没有观察到该事件，0 表示已经吞咽，但观察结束前没有再次飞行。"
        "第一次吞咽后可能继续取食。首次吞咽时间不同，留下的观察时长也不同。没有复飞的试验不能当作永远不会再飞。"
    )
    put("")
    put(
        "原始文件的 samples 保留触液、吞咽、吸尽、首吞后 1 s 与 5 s 及终点的信号。"
        "未发生或超出观测窗口的事件不作补值。激素是相对量，不能用来反推真实血淋巴浓度。"
        "果液耗尽还改变了脚和口器接触到的甜味及新的气味释放，因此不能把差异单独归因于激素。"
    )
    put("")
    put("### 首次吞咽 5 秒后的信号")
    put("")
    put(
        "同一格左边为有营养组，右边为无热量组。两组都能观察到首吞后 5 s 才纳入此表的中位数。"
        "上表仍保留所有运行。酪胺按网页上的饱食相对值换算。"
    )
    put("")
    put("| 初始量 | 可配对 | 当时累计摄入 | 胰岛素代理 | AKH | 酪胺相对值 | 储备 |")
    put("|---:|---:|---|---|---|---|---|")
    pairs = {(r["seed"], r["portion"], r["scene"]): r["samples"].get("after5s") for r in meals}
    for dose in [0.01, 0.10]:
        pool = [[pairs[seed, dose, scene] for scene in (1, 12)] for seed in seeds]
        matched = [pair for pair in pool if all(pair)]

        def stat(k, matched=matched):
            def transform(x):
                return 0.7 + 0.3 * x if k == "tyramine" else x

            return (
                " / ".join(
                    f"{median(transform(s[k]) for s in series):.5f}" for series in zip(*matched, strict=True)
                )
                or "—"
            )

        put(
            f"| {dose:.2f} | {len(matched)}/{len(pool)} | {stat('intake')} | {stat('insulin')} | {stat('akh')} | {stat('tyramine')} | {stat('reserve')} |"
        )
    put("")
    put(
        "能量储备、胰岛素、AKH 和酪胺在体内通过不同速度更新。观察到同一时刻的差异只能描述模型里的联合变化，"
        "无法据此区分激素的直接作用和进食后感觉反馈的作用。"
    )
    put("")
    put("### 复测中出现过倒置的条件")
    put("")
    put("以下汇总全部 36 组复测中背轴竖直分量曾经小于 0 的情况。空场和微风场均观察 75 s，取食组观察 24 s。")
    put("")
    put("| 种子 | 场景 | 初始量 | 倒置 s | 最长连续倒置 s | 结束时背轴分量 |")
    put("|---|---|---:|---:|---:|---:|")
    for r in rows:
        a = r["animals"][0]
        if a["invertedTicks"]:
            put(
                f"| {r['seed']} | {names[r['scene']]} | {r.get('portion', '—')} | {a['invertedTicks'] / 100:.2f} | {a['longestInversion'] / 100:.2f} | {a['endUprightCos']:.3f} |"
            )
    put("")
    text.extend(access_report(access))
    put("### 同一条件延长至 75 秒")
    put("")
    put(
        "对初始食量为 0.01 和 0.10 的连续供给条件，都从第 1 帧重新计算。"
        "前 24 s 的姿态摘要分别与短试验一致。[看 0.10 组的最后一次离地](https://megagimen.github.io/Cyber-Fruitfly/late.html?event=after)。"
    )
    put("")
    put("| 初始量 | 吸尽 s | 吞完 s | 完成吞咽后首次离地 s | 整段起飞次数 | 空中 s | 倒置 s | 末次离地 s |")
    put("|---:|---:|---:|---:|---:|---:|---:|---:|")
    for r in access:
        if r["steps"] != 7500:
            continue
        a = r["animals"][0]
        last = a["lastIngestion"]
        after = next((b["start"] for b in a["flights"] if last and b["start"] > last), None)
        put(
            f"| {r['portion']:.2f} | {tick(a['foodDepleted'])} | {tick(last)} | {tick(after)} | {a['takeoffs']} | {a['airTicks'] / 100:.2f} | {a['invertedTicks'] / 100:.2f} | {tick(a['flights'][-1]['start'])} |"
        )
    put("")
    put("## 复查")
    put("")
    put(
        "在仓库根目录用 `node observe/world/replication.mjs --check` 检查已保存记录。"
        "用 `node observe/world/replication.mjs --list` 查看种子。"
        "用下列命令可复跑其中一个初态，缓存目录由调用者选择。加 `--resume` 时会重用已完成的试验。"
    )
    put("")
    put("```bash")
    put(f"TRIAL_DIR=/tmp/replica node observe/world/replication.mjs --seed={seeds[0]}")
    put("```")
    return "\n".join(text) + "\n"


def comparative(graded, twitch, camera, grip):
    seq = (graded, twitch)
    trials = [{r["trial"]: r for r in items} for items in seq]
    assert set(trials[0]) <= set(trials[1])
    rows = []
    put = rows.append
    put("# 自主飞行和环境反馈")
    put("")
    put(
        f"共 {sum(map(len, seq))} 组场景和通路试验，累计 {sum(r['steps'] for items in seq for r in items) / 100:.1f} 个仿真秒。"
        "另有 36 次复测、12 次未参与调参的长试验、4 次供食与撤食试验、0.25 ms 接触采样的起跳试验、倒置恢复、咽泵和脉冲响应对照。"
        "所有统计都来自模拟。表格里的不同种子共用同一标本，不能用作真实果蝇的总体概率。"
    )
    put("")
    put(
        "[启动观察室](https://megagimen.github.io/Cyber-Fruitfly/) · [第二次起飞的 3D 慢放](https://megagimen.github.io/Cyber-Fruitfly/flight.html?bout=2) · [全部个体 CSV](summary.csv) · [回路与论文](../../essay.md) · [题录索引](references.md)"
    )
    put("")
    put(
        "首页使用 L2 视觉适应，见[同种子前视对照](contrast.md)和[172 项复测](contrast-primary.md)。下方两种跳肌的 337 项主试验保留持续响应，配套链接与回放沿用当时的参数。"
    )
    put("")
    put("## 两个跳肌模型")
    put("")
    put(
        "两组都可以从空场自主起飞。默认脉冲模型增加实际翼部运动和中足触地到跳肌的感觉反馈，"
        "并将翼感送入全图，允许两枚跳肌运动神经元的模型放电调节已有驱动。渐变对照用运动池驱动的增量。"
        "这项比较同时改变几处机制，单独的断路试验用于定位影响。"
    )
    put("")
    put(
        "| 模型与全部试验 | 原始记录 | 空场 12 s 离地时间 | 空中时长 | 另测 6 组复飞 | 75 s 起飞 | 75 s 末次离地 |"
    )
    put("|---|---|---|---:|---:|---:|---:|")
    for index, title, filename, source in [
        (1, "脉冲收缩", "tdt", "twitch"),
        (0, "渐变收缩", "graded", "trials"),
    ]:
        table = trials[index]
        a = table["scene-4"]["animals"][0]
        other = [s["animals"][0] for k, s in table.items() if k.startswith("free-")][6:]
        long = table["long-blank"]["animals"][0]
        times = "、".join(f"{f['start'] / 100:.2f}" for f in a["flights"])
        put(
            f"| [{title}]({filename}.md) | [{len(table)} 组]({source}.json) | {times} s | {a['airTicks'] / 100:.2f} s | {sum(x['takeoffs'] >= 2 for x in other)}/6 | {long['takeoffs']} | {long['flights'][-1]['start'] / 100:.2f} s |"
        )
    put("")
    put("![75 秒空场记录](long-tdt.svg)")
    put("")
    put(
        "[首批六个初态](replication.md)检查微风与静风中的复飞、果液量和营养的作用。另有[六个独立初态](support.md)。[逐段核对落地与复飞](landings.md)保留了结束时仍未离地的等待。"
    )
    put("")
    put(
        "[开放地面对照](duration.md)只撤掉四壁和顶盖，逐一比较同初态的飞行时长、竖直气动力和蘑菇体候选细胞放电。"
    )
    put("")
    put(
        "[靠墙停留与视野抑制对照](edge.md)另取两条长记录，比较持续观察、单独改变视觉增益、给予一次暗影以及关闭两枚 AVLP476。"
    )
    put("")
    put("[视觉适应对照](contrast.md)从第一帧开始比较前方视野的持续响应与适应响应，包括另外六个初态。")
    put("")
    put(
        "[慢调制试验](maintenance.md)另外检查由 OA 脉冲驱动的蘑菇体去抑制假说。表中另列断路、参数敏感性和未用于挑选增益的新初态。"
    )
    put("")
    put(
        "[前视模型的场景复测](contrast-primary.md)在 172 个脉冲跳肌条件下分别计算两种视觉响应，保留断路和极端气候。"
    )
    put("")
    put("[高速倾角记录](tilt.md)对全部 20 个场景的两种前视计算逐一复查，每 0.5 ms 取样一次。")
    put("")
    put(
        "[旧口器零摄入的预测没有迁移到新路线](oral-contact.md)。这里保留了反例，并用四条实际触液记录做了 64 次口器重放对照。"
    )
    put("")
    put("[36 厘米飞行箱](chamber.md)比较相同几何下的素色墙、横纹墙与 DNa10 对照，另算远离边界的连续飞行。")
    put("")
    put(
        "[拍幅限制试验](transmission.md)测量转向肌输入到执行器过程中出现的饱和，保持上限不变，只改变应用顺序。"
    )
    put("")
    put("[观察到 75 秒，并加入微风复测](extended-chamber.md)。包括一个已有初态和六个新的种子。")
    put("")
    put("## 食源是否还有剩余")
    put("")
    put("![两种食量下的胸部高度](after-meal.svg)")
    put("")
    put(
        "[看 3D 进食和复飞](https://megagimen.github.io/Cyber-Fruitfly/meal.html?event=taste)　·　[小果滴原始数据](one-sip-tdt.csv)　·　[十倍初始体积原始数据](small-drop-tdt.csv)　·　[撤食原始数据](withdraw-tdt.csv)　·　[放回原始数据](return-tdt.csv)"
    )
    put("")
    put(
        "[观看撤食前后](https://megagimen.github.io/Cyber-Fruitfly/meal.html?access=remove&event=after)，再从下拉菜单切换保留、撤走与放回。三组前 8 秒的体姿逐帧相同，累计吞入相同。"
    )
    put("")
    put("![同量撤食、保留和放回的 24 秒时间对照](food-access.svg)")
    put("")
    put(
        "[保留果液组延长到 75 秒](https://megagimen.github.io/Cyber-Fruitfly/late.html?event=after)　·　[全部 7,500 个采样](continuous-tdt.csv)。第 24 秒仍没复飞，观测延长后又有实际离地。"
    )
    put("")
    put("## 初始起飞速度")
    put("")
    put(
        "与 [Card 和 Dickinson 的活体实验](https://doi.org/10.1242/jeb.012682)对照，取首次离开地面后 2 ms 的质心平均速率。"
        "与持续飞行不同，这个指标也能测量一次短跳。这里列出另外六个初态，未测到的离地保留为空白。"
        "[完整读数](takeoff.json)保留同种子配对、开发用例、断路结果和用于计算速率的 9 个质心位置。"
        "初态、刺激与测量方法和论文有差异，样本内数值接近不能证明生理回路正确。"
    )
    put("")
    put("| 刺激 | 模型 | 检出离地 | 每次速率 mm/s | 均值 | 中位数 | 活体均值 | 出现倒置 |")
    put("|---|---|---:|---|---:|---:|---:|---:|")
    for scene, event, reference in [(4, "空场", 280), (15, "一次暗影", 480)]:
        for tdt, tag in [(True, "脉冲"), (False, "渐变")]:
            sample = [r for r in camera if r["scene"] == scene and r["set"] == "test" and r["tdt"] == tdt]
            raw = [r["comSpeedMmSec"] for r in sample]
            x = [v for v in raw if v is not None]
            put(
                f"| {event} | {tag} | {len(x)}/{len(sample)} | {'、'.join('—' if v is None else str(round(v)) for v in raw)} | {sum(x) / len(x):.1f} | {median(x):.1f} | {reference} | {sum(r['invertedMs'] > 0 for r in sample)}/{len(sample)} |"
            )
    put("")
    rows.extend(speed_section(trials))
    put("## 起跳和飞行的断路对照")
    put("")
    put(
        "每组 1.8 秒，种子 495。离地且初速非零也可能未形成持续飞行。左右脉冲为局部跳肌的收缩脉冲，末列为全图两枚 TTMn 在整段内的总放电数。"
    )
    put("")
    put("| 场景 | 条件 | 质心速率 mm/s | 持续飞行次数 | 峰高 mm | 倒置 ms | 局部左右脉冲 | 全图 TTMn |")
    put("|---|---|---:|---:|---:|---:|---|---:|")
    for r in camera:
        if r["seed"] != 495 or not r["tdt"]:
            continue
        put(
            f"| {names[r['scene']]} | {r['cut']} | {number(r['comSpeedMmSec'], 1)} | {r['takeoffs']} | {r['peakMm']:.2f} | {r['invertedMs']:.2f} | {' / '.join(map(str, r['bilateralPulses']))} | {r['network']['ttmn']} |"
        )
    put("")
    rows.extend(righting(grip))
    put(
        "[三种抓附状态的同步 3D 回放](https://megagimen.github.io/Cyber-Fruitfly/righting.html?event=impact)　·　[负荷回路配对与另六个新初态](support.md)　·　[原始基础组](baseline/)"
    )
    put("")
    put("## 重要的反例")
    put("")
    put(
        "在渐变收缩模型中，18°C 和 85 kPa 的指定断路试验没有持续离地。换用脉冲跳肌，关掉拍幅补偿后也能离地，"
        "早先的二元预测不再成立。飞行时间和气动力仍然较小。具体数据见两份模型记录。"
    )
    put("")
    put(
        "高温、低压、强风或感受器断路时，模拟会出现碰边、翼面接触和短暂或持续倒置。"
        "表中列出所有有倒置采样的条件，双体试验区分个体。[后续复测](impacts.md)观察这些条件下的自然恢复。"
    )
    put("")
    put("| 模型 | 条件 | 个体 | 倒置秒数 | 最长连续秒数 | 结束时背侧方向余弦 |")
    put("|---|---|---:|---:|---:|---:|")
    for n, collection in enumerate(seq):
        for r in collection:
            for j, a in enumerate(r["animals"]):
                if a["invertedTicks"]:
                    put(
                        f"| {['渐变', '脉冲'][n]} | {r['trial']} | {j + 1} | {a['invertedTicks'] / 100:.2f} | {a['longestInversion'] / 100:.2f} | {a['endUprightCos']:.3f} |"
                    )
    put("")
    put("## 数据范围")
    put("")
    put("- 两份模型报告各自覆盖 20 个场景、营养与温湿条件、气流和障碍物。温差试验还提供沿途平均温度。")
    put(
        "- [口器与咽泵](feeding.json)、[单独刺激的全图反应](pulses.json)和[翻身](overturn.json)各有独立的实验定义。"
        "从论文补表计算的统计在[文献数据](literature.json)中。"
    )
    put(
        "- [跳肌试跑](jump-pilot.csv)、[双足承重与基节参数](stance-pilot.csv)、[低温低压试跑](air-load-pilot.csv)、"
        "[早期的身体与神经版本](previous-bodies.csv)、[避障试跑](calibration.csv)及[碰撞法向的错误样例](contact-regression.json)均为开发记录。"
        "它们使用过中间版本，不计入验证样本。字段的解释见[方法](../../observe/WORLD.md)。"
    )
    put(
        "- 全部轨迹以运行时钟记录，跨设备可能有差异。保存的[渐变](scene-4.csv)和[脉冲](scene-4-tdt.csv)姿态表各有 1,200 帧。"
        "独立的 0.5 ms 关节姿态由网页按需加载。"
    )
    return "\n".join(rows) + "\n"


def food_comparison(access=False):
    """Read centre-of-thorax heights and transfer times from the paired runs."""

    def series(name):
        with (folder / (name + "-tdt.csv")).open() as source:
            rows = list(csv.DictReader(source))
        first = next(int(r["tick"]) for r in rows if float(r["foodIntake"]) > 0)
        later = int(rows[-1]["confirmedBouts"]) - int(rows[first - 1]["confirmedBouts"])
        return (
            [float(x["thoraxMm"]) for x in rows],
            first,
            next((int(r["tick"]) for r in rows if float(r["remaining"]) == 0), None),
            later,
            float(rows[-1]["foodIntake"]),
            [int(r["tick"]) for r in rows if float(r.get("setAside", 0)) > 0],
            [
                int(r["tick"])
                for j, r in enumerate(rows)
                if j
                and float(r["foodIntake"]) > float(rows[j - 1]["foodIntake"])
                and float(rows[j - 1]["flow"]) == 0
            ],
        )

    sip, other = series("one-sip"), series("small-drop")
    assert len(sip[0]) == len(other[0]) == 2400
    assert sip[2] is not None and other[2] is None
    assert sip[0][: sip[2]] == other[0][: sip[2]]
    if access:
        taken, returned = series("withdraw"), series("return")
        move = taken[5][0]
        back = returned[5][-1] + 1
        assert returned[5][0] == move and taken[5][-1] == len(taken[0])
        assert len(taken[0]) == len(returned[0]) == 2400
        assert taken[0][:move] == other[0][:move] and taken[4] == other[4]
        assert returned[0][:back] == taken[0][:back] and returned[4] > taken[4]
        title = "保留、撤走或放回剩下的果液，会怎样？"
        details = "三次运行前八秒相同。保留组之后没有再次起飞。撤走组再次起飞，放回组又吞入了余量。"
        tracks = [
            (other, "一直保留食源", "#506c9c"),
            (taken, f"第 {move / 100:g} 秒撤走余量", "#8d5085"),
            (returned, f"第 {move / 100:g} 秒撤走，第 {back / 100:g} 秒放回", "#0e776c"),
        ]
    else:
        title = "吃完一滴果液之后，还会不会飞？"
        details = "上方的小果滴吸尽。下方的果液有剩余，同一观察窗口内没有再次起飞。"
        tracks = [
            (sip, "初始体积 0.01　·　吸尽", "#0e776c"),
            (other, "初始体积 0.10　·　保留余量", "#506c9c"),
        ]
    height = 156 + 173 * len(tracks)
    context = "初始体积 0.10" if access else "单侧果香"

    def x(k):
        return 82 + 950 * k / 2400

    def y(h, axis):
        return axis - 3.3 * h

    path = [
        f'<svg width="1080" height="{height}" viewBox="0 0 1080 {height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="caption desc">',
        f'<title id="caption">{title}</title>',
        f'<desc id="desc">{details}</desc>',
        f'<rect width="1080" height="{height}" rx="19" fill="#f6faf8"/>',
        '<g font-family="system-ui, Noto Sans CJK SC, sans-serif" fill="#163d37">',
        f'<text x="37" y="47" font-size="23" font-weight="650">{title}</text>',
        f'<text x="1030" y="47" text-anchor="end" font-size="16" fill="#48665f">{context}　·　同一初态　·　25°C 静风</text>',
    ]
    for idx, (vals, label, color) in enumerate(tracks):
        trace, swallow, _gone, later, intake, away, sips = vals
        desc = f"摄入 {intake:.5f}，首吞后起飞 {later} 次"
        base = 225 + 173 * idx
        path.append(
            f'<text x="82" y="{base - 127}" font-size="18" font-weight="600" fill="{color}">{label}</text>'
        )
        path.append(
            f'<text x="1032" y="{base - 127}" text-anchor="end" font-size="16" fill="#48665f">{swallow / 100:.2f} s 首次吞咽，{desc}</text>'
        )
        for level in [0, 15, 30]:
            yt = y(level, base)
            path.append(f'<path d="M82 {yt:.1f}H1032" stroke="#cfded7"/>')
            path.append(
                f'<text x="67" y="{yt + 4:.1f}" text-anchor="end" font-size="14" fill="#526e63">{level}</text>'
            )
        path.append(f'<text x="27" y="{base - 106}" font-size="13" fill="#526e63">mm</text>')
        coords = " ".join(f"{x(k + 1):.2f},{y(a, base):.2f}" for k, a in enumerate(trace))
        path.append(f'<polygon points="82,{base} {coords} 1032,{base}" fill="{color}" opacity=".13"/>')
        path.append(
            f'<polyline fill="none" stroke="{color}" stroke-width="2.2" points="{coords}" stroke-linejoin="round"/>'
        )
        xi = x(swallow)
        path.append(
            f'<path d="M{xi:.2f} {base - 111}v111" stroke="#b6741e" stroke-dasharray="4 4" stroke-width="2"/>'
        )
        path.append(f'<circle cx="{xi:.2f}" cy="{y(trace[swallow - 1], base):.1f}" r="4.4" fill="#c97a14"/>')
        if away:
            # Show the external manipulation separately from measured swallows.
            for j, k in enumerate([away[0]] + ([away[-1] + 1] if away[-1] < len(trace) else [])):
                xm = x(k)
                colour = ("#8d5085", "#177769")[j]
                path.append(
                    f'<path d="M{xm:.2f} {base - 107}v107" stroke="{colour}" stroke-dasharray="4 3" stroke-width="2"/>'
                )
                path.append(
                    f'<text x="{xm + 6:.2f}" y="{base - 82}" font-size="14" fill="{colour}">{("撤走", "放回")[j]}</text>'
                )
        for k in sips:
            if k > swallow:
                path.append(
                    f'<circle cx="{x(k):.2f}" cy="{y(trace[k - 1], base):.1f}" r="4.4" fill="#c97a14"/>'
                )
    for i in range(0, 25, 3):
        path.append(
            f'<text x="{x(100 * i):.1f}" y="{height - 75}" font-size="15" fill="#526e63" text-anchor="middle">{i} s</text>'
        )
    path.extend(
        [
            f'<circle cx="46" cy="{height - 35}" r="4.6" fill="#c97a14"/>',
            f'<text x="60" y="{height - 30}" font-size="15" fill="#526e63">吞咽开始　　曲线为胸部距地高度，每 10 ms 一次。体积是相对量。无外加暗影，种子 495。</text>',
            "</g></svg>",
        ]
    )
    return "\n".join(path) + "\n"


def repeated_activity(rows):
    """Timeline of completed bouts in each pair. All subjects and all time bins are shown."""
    subjects = sorted({x["seed"] for x in rows if x["scene"] in (4, 18)})
    runs = {(x["seed"], x["scene"]): x["animals"][0] for x in rows if x["scene"] in (4, 18)}
    assert len(subjects) == 6 and len(runs) == 12
    cohort = "独立验证" if len(rows) == 12 else "首批复测"
    fmt = {18: ("微风", "#117763"), 4: ("静风", "#506b9a")}
    w = 1140
    h = 170 + len(subjects) * 64

    def x(t):
        return 181 + 790 * t / 7500

    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img" aria-labelledby="ttl desc">',
        f'<title id="ttl">{cohort} · 六个初态在两种风况下的飞行时间</title>',
        '<desc id="desc">每个初态在微风和静风下各运行 75 秒。横向色段标出每次飞行的位置和时长。</desc>',
        f'<rect width="{w}" height="{h}" rx="18" fill="#f5faf8"/>',
        '<g fill="#193d38" font-family="system-ui, Noto Sans CJK SC, sans-serif">',
        f'<text x="33" y="42" font-size="23" font-weight="650">落地后还会再飞吗？　·　{cohort}</text>',
        '<text x="1104" y="42" font-size="16" text-anchor="end">全图与关节模型　·　25°C　·　无食物、同伴或外加暗影</text>',
        '<g fill="#536864" font-size="15" text-anchor="middle">',
        '<text x="76" y="83">初态种子</text><text x="1057" y="83">起飞次数 / 空中时间</text>',
    ]
    for tick in range(0, 7501, 1250):
        px = x(tick)
        boundary = tick in (2500, 5000)
        weight = "700" if boundary else "400"
        stroke = (
            'stroke="#98afa8" stroke-width="1.5" stroke-dasharray="5 4"' if boundary else 'stroke="#d3e1db"'
        )
        parts.append(f'<text x="{px:.2f}" y="83" font-weight="{weight}">{tick / 100:g} s</text>')
        parts.append(f'<path d="M{px:.2f} 95V{h - 75}" {stroke}/>')
    parts.append("</g>")
    for j, seed in enumerate(subjects):
        top = 95 + j * 64
        parts.append(f'<path d="M30 {top}H1110" stroke="#d1ded8" stroke-width="1"/>')
        parts.append(f'<text x="76" y="{top + 37}" font-size="15" text-anchor="middle">{seed}</text>')
        for i, scene in enumerate([18, 4]):
            tag, color = fmt[scene]
            r = runs[seed, scene]
            y = top + 20 + i * 24
            parts.extend(
                [
                    f'<text x="149" y="{y + 5}" font-size="14" fill="{color}" text-anchor="middle">{tag}</text>',
                    f'<path d="M181 {y}H971" stroke="{color}" opacity=".12"/>',
                    f'<text x="1057" y="{y + 5}" font-size="15" fill="{color}" text-anchor="middle">{r["takeoffs"]} / {r["airTicks"] / 100:.2f} s</text>',
                ]
            )
            for f in r["flights"]:
                start = x(f["start"] - 1)
                end = x(f["last"])
                parts.append(
                    f'<rect x="{start:.3f}" y="{y - 6}" height="12" width="{end - start:.3f}" rx="1.5" fill="{color}"><title>{seed} · {tag} · {f["start"] / 100:.2f} s，空中 {f["air"] / 100:.2f} s</title></rect>'
                )
    parts.append(f'<path d="M30 {h - 75}H1110" stroke="#d1ded8" stroke-width="1"/>')
    parts.append(
        f'<text x="32" y="{h - 32}" font-size="15" fill="#47605c">虚线分隔三个 25 秒窗口。每一色段表示一次飞行，合并 80 ms 内的短暂停顿。右栏只累计符合飞行条件的时间。</text>'
    )
    parts.append("</g></svg>")
    return "\n".join(parts) + "\n"


def impacts_report(rows):
    text = [
        "# 碰到边界或失去姿态后，还能恢复吗？",
        "",
        "[返回汇总](README.md) · [完整记录](impacts.json) · [试验脚本](../../observe/world/impact-study.mjs)",
        "",
        "复测两种跳肌模型在主试验中出现过倒置的全部条件，包含神经断路和移除空气。"
        "用原来的场景与刺激重算，短试验延长到 12 s，逐帧核对原来那段的姿态摘要。"
        "重算从站立开始，没有在发生碰撞后摆正，也没有追加起飞信号。"
        "场地的边界包括侧壁与顶盖。背轴竖直分量为负可能来自接触壁面、短暂的空中翻转或倒地。",
        "",
        "每个条件从同一初态分别使用三种前后足抓附方案。基础抓附使用最初的恢复驱动。直接加强会改变抓力和伸屈相位，"
        "由背侧压力触发。网页默认的负荷反馈根据前后足候选 15B 运动池的额外活动在这两种方案之间连续调节。另测两个新种子在 21°C 和 300 mm/s 顺风下的单次暗影响应。"
        "两组新条件彼此独立，改温度时不加风，改风速时气温为 25°C。"
        "主动触碰地面或翼面碰地均可能在触觉支路产生反应，足端控制器不能读取姿态标签。",
        "",
        "## 配对结果",
        "",
        "每格依次列出 **基础 / 直接加强 / 负荷反馈**。倒置指背轴的竖直分量小于 0。"
        "恢复要求最后一次倒置后，有支撑且该分量连续至少 80 ms 大于 0.78，列出从最后一次倒置到那段稳定站立起点的时间差。"
        "未倒置为横线，未在窗口内检测到有支撑的稳定姿态记为“未见”。所有计数按 10 ms 采样。",
        "",
        "| 用途 | 条件 | 原观察 s | 倒置 s | 最长连续倒置 s | 稳定站立用时 s | 末姿态背轴分量 | 起飞次数 |",
        "|---|---|---:|---|---|---|---|---|",
    ]
    put = text.append
    names = {"probe": "另测", "retest": "复测", "control": "空场"}

    def settle(a):
        if not a["lastInversion"]:
            return "—"
        t = a["stableSupport"]
        return f"{(t - a['lastInversion']) / 100:.2f}" if t else "未见"

    for k in range(0, len(rows), 3):
        first, second, third = rows[k : k + 3]
        assert (
            first["source"] == second["source"] == third["source"]
            and not first["grip"]
            and second["grip"] is True
            and third["grip"] == "feedback"
        )
        for j, (a, b, c) in enumerate(
            zip(first["animals"], second["animals"], third["animals"], strict=True)
        ):
            suffix = f" · 个体 {j + 1}" if len(first["animals"]) > 1 else ""

            def pair(fn, p=(a, b, c)):
                return " / ".join(fn(m) for m in p)

            vals = [
                pair(lambda u: f"{u['inverted'] / 100:.2f}"),
                pair(lambda u: f"{u['maxConsecutive'] / 100:.2f}"),
                pair(settle),
                pair(lambda u: f"{u['endUp']:.2f}"),
                pair(lambda u: str(len(u["takeoffs"]))),
            ]
            put(
                f"| {names[first['kind']]} | {first['source']}{suffix} | {first['prefixSteps'] / 100:g} | "
                + " | ".join(vals)
                + " |"
            )
    put("")
    put("## 倒置时身体在哪里")
    put("")
    put(
        "每个倒置采样先判定当时是否有地面或障碍上表面支撑，再检查场地边缘的接触，"
        "其余列为无上述接触的采样。有支撑帧也可能包含翅和地面相接触的时刻。"
        "接触与翻转同时出现仅表示时间重叠。关掉感觉、翼肌或空气的条件也会进入这张表。"
    )
    put("")
    put("| 条件 | 抓附 | 有支撑帧 | 无支撑碰边帧 | 其他倒置帧 | 首次背部压力 s | 触发恢复支路帧数 |")
    put("|---|---|---:|---:|---:|---:|---:|")
    for row in rows:
        for j, a in enumerate(row["animals"]):
            if not a["inverted"]:
                continue
            suffix = f" · 个体 {j + 1}" if len(row["animals"]) > 1 else ""
            first = "—" if not a["firstPressure"] else f"{a['firstPressure'] / 100:.2f}"
            put(
                f"| {row['source']}{suffix} | {'负荷反馈' if row['grip'] == 'feedback' else '直接加强' if row['grip'] else '基础'} | {a['invertedOnSupport']} | {a['invertedAtBoundary']} | {a['invertedFree']} | {first} | {a['mediateTicks']} |"
            )
    put("")
    put(
        "这些是以发现问题为目的的复测。筛选过的样本不能用于估计正常果蝇的跌倒比例。"
        "仰卧初态的独立实验见[翻身](overturn.json)和[足端抓附](grasp.json)，"
        "飞行冲击实验另见[平衡记录](../../native_fly/BALANCE.md)。"
    )
    return "\n".join(text) + "\n"


def main():
    if __package__:
        from .chamber_report import chamber_report
        from .duration_report import duration_report
        from .edge_report import edge_report
        from .extended_report import followup_report
        from .front_report import independent_plot, near_plot, primary_report
        from .front_report import report as front_report
        from .landing_report import landing_report
        from .maintenance_report import maintenance_report
        from .oral_report import oral_report
        from .support_report import support_report
        from .tilt_report import tilt_report
        from .transmission_report import transmission_report
    else:
        from chamber_report import chamber_report
        from duration_report import duration_report
        from edge_report import edge_report
        from extended_report import followup_report
        from front_report import independent_plot, near_plot, primary_report
        from front_report import report as front_report
        from landing_report import landing_report
        from maintenance_report import maintenance_report
        from oral_report import oral_report
        from support_report import support_report
        from tilt_report import tilt_report
        from transmission_report import transmission_report
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    graded = json.loads((folder / "trials.json").read_text())
    twitch = json.loads((folder / "twitch.json").read_text())
    camera = json.loads((folder / "takeoff.json").read_text())
    grip = json.loads((folder / "grasp.json").read_text())
    extra = json.loads((folder / "replication.json").read_text())
    access = json.loads((folder / "food-access.json").read_text())
    impacts = json.loads((folder / "impacts.json").read_text())
    heldout = json.loads((folder / "validation.json").read_text())
    contents = {
        "support.md": support_report(),
        "tilt.md": tilt_report(names),
        "duration.md": duration_report(),
        "chamber.md": chamber_report(),
        "transmission.md": transmission_report(),
        **followup_report(),
        "edge.md": edge_report(),
        **landing_report(extra, heldout),
        **front_report(),
        **primary_report(names),
        "vision.svg": near_plot(),
        "contrast-activity.svg": independent_plot(),
        "maintenance.md": maintenance_report(),
        "oral-contact.md": oral_report(),
        "validation.svg": repeated_activity(heldout),
        "impacts.md": impacts_report(impacts),
        "replication.md": repeat_report(extra, access),
        "repeated.svg": repeated_activity(extra),
        "summary.csv": summary(graded + twitch),
        "graded.md": report(graded),
        "tdt.md": report(twitch),
        "README.md": comparative(graded, twitch, camera, grip),
        "long-flight.svg": flight_plot(graded),
        "long-tdt.svg": flight_plot(twitch),
        "after-meal.svg": food_comparison(),
        "food-access.svg": food_comparison(access=True),
    }
    for name, text in contents.items():
        target = folder / name
        if args.check:
            assert target.read_text() == text, name
        else:
            target.write_text(text)
    print("World report", len(graded), "+", len(twitch), "experiments")


if __name__ == "__main__":
    main()
