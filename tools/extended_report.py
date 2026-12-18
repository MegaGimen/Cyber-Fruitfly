"""Longer flight and a previously unused cohort under a gentle gust."""

import json
from pathlib import Path
from statistics import mean

root = Path(__file__).resolve().parents[1] / "results/world"
variants = [
    ("ordinary", False, "常规，联合限幅", "intact"),
    ("ordinary", True, "常规，先限动力", "intact"),
    ("modulated", False, "慢调制，联合限幅", "slowPAM"),
    ("modulated", True, "慢调制，先限动力", "slowPAM"),
    ("noDNa10", True, "慢调制，先限动力，关闭 DNa10", "slowPAMnoDNa10"),
]


def long_plot(sample, columns):
    z = [r[columns.index("thoraxHeightMm")] for r in sample["samples"]]
    assert len(z) == 1500

    def x(seconds):
        return 75 + seconds * 13.6

    def y(mm):
        return 324 - mm * 0.6

    grey = "#4f6963"
    lines = [
        '<svg xmlns="http://www.w3.org/2000/svg" width="1140" height="456" viewBox="0 0 1140 456" role="img" aria-labelledby="ttl desc">',
        '<title id="ttl">观察延长至 75 秒</title>',
        '<desc id="desc">同一只模拟果蝇连续 75 秒的胸部高度及飞行段。竖线为 12 秒回放的截止时间。</desc>',
        '<rect width="1140" height="456" rx="18" fill="#f6faf8"/>',
        '<g font-family="system-ui,Noto Sans CJK SC,sans-serif" fill="#193c37">',
        '<text x="32" y="40" font-size="23" font-weight="650">12 秒的回放结束以后</text>',
        f'<text x="33" y="71" font-size="15" fill="{grey}">横纹飞行箱　·　静风　·　种子 495　·　PAM 候选调制与先限动力</text>',
        f'<text x="1090" y="43" text-anchor="end" font-size="16" fill="{grey}">胸部高度（mm）</text>',
    ]
    for mm in [0, 90, 180, 270, 360]:
        y0 = y(mm)
        lines.append(
            f'<text x="59" y="{y0 + 5:.1f}" font-size="14" fill="{grey}" text-anchor="end">{mm}</text>'
        )
        lines.append(f'<path d="M75 {y0:.1f}H1095" stroke="#cadbd6" fill="none"/>')
    for sec in [0, 15, 30, 45, 60, 75]:
        x0 = x(sec)
        lines.append(
            f'<text x="{x0:.1f}" y="386" fill="{grey}" text-anchor="middle" font-size="15">{sec} s</text>'
        )
        lines.append(f'<path d="M{x0:.1f} 108V360" stroke="#d5e1dd" fill="none"/>')
    pts = " ".join(f"{x((i + 0.5) / 20):.2f},{y(h):.2f}" for i, h in enumerate(z))
    lines.append(
        f'<polyline points="{pts}" stroke="#027465" stroke-width="2.1" fill="none" stroke-linejoin="round"/>'
    )
    lines.append(f'<text x="59" y="357" font-size="14" fill="{grey}" text-anchor="end">飞行</text>')
    lines.append('<path d="M75 352H1095" stroke="#ccd8d1"/>')
    for b in sample["animals"][0]["flights"]:
        left = x((b["start"] - 1) / 100)
        width = x(b["last"] / 100) - left
        lines.append(
            f'<rect x="{left:.2f}" y="345" width="{width:.2f}" height="14" rx="1.5" fill="#667eaa"><title>{b["start"] / 100:.2f} s，空中 {b["air"] / 100:.2f} s</title></rect>'
        )
    lines.extend(
        [
            f'<path d="M{x(12)} 104V364" stroke="#a15d1e" stroke-dasharray="4 3" stroke-width="1.8"/>',
            f'<text x="{x(12)}" y="98" font-size="14" text-anchor="middle" fill="#944d17">12 s</text>',
            f'<text x="32" y="426" font-size="15" fill="{grey}">高度按 50 ms 取均值，蓝色标示按 10 ms 记录的飞行段。接近顶盖时仍可振翅，具体净空另计。</text>',
            "</g></svg>",
        ]
    )
    return "\n".join(lines) + "\n"


def followup_report():
    data = json.loads((root / "extended-chamber.json").read_text())
    long, *cases = data["rows"]
    assert len(cases) == 30 and len(set(x["seed"] for x in cases)) == 6
    m = long["metrics"]
    a = long["animals"][0]
    out = [
        "# 持续飞行能否复现？",
        "",
        "[打开 75 秒回放](https://megagimen.github.io/Cyber-Fruitfly/long.html?event=again) · [打开 12 秒的四组回放](https://megagimen.github.io/Cyber-Fruitfly/hall.html?event=flight) · [原始记录](extended-chamber.json) · [拍幅限制与对照](transmission.md) · [试验脚本](../../observe/world/chamber-study.mjs)",
        "",
        "前一次飞行箱试验只有 12 秒，额外调制和先限动力组在记录结束时仍在空中。"
        "这里从地面重新运行一个原有初态到 75 秒，再把六个新初态放进有微风和阵风的飞行箱。"
        "两个测量只改变观察时间或外部条件，没有针对新初态修改神经与力学参数。",
        "",
        "## 延长原来的静风示例",
        "",
        "![高度与飞行时间](extended-chamber.svg)",
        "",
        "前 1,200 帧 109 个关节坐标的累计摘要与原来的回放相同。全程的计数如下。",
        "",
        "| 起飞次数 | 空中 s | 有净空 s | 最长连续有净空 s | 平面路程 mm | 峰值胸高 mm | 边界接触 s | 倒置 s |",
        "|---:|---:|---:|---:|---:|---:|---:|---:|",
        f"| {a['takeoffs']} | {a['airTicks'] / 100:.2f} | {m['insideCount'] / 100:.2f} | {m['longest'] / 100:.2f} | {m['travelMm']:.2f} | {m['peakMm']:.2f} | {a['rimTicks'] / 100:.2f} | {a['invertedTicks'] / 100:.2f} |",
        "",
        "平面路程只累加连续有净空时的水平位移。净空判据同[36 cm 箱体试验](chamber.md)，包括胸部与所有表面相距至少 4 mm，且没有检测到边界触碰。"
        "一段飞行允许短于或等于 80 ms 的间断，连续有净空的时长不跨过任何非净空样本。",
        "",
        "| 离地 s | 最末无支撑振翅 s | 累计空中 s | 上升量峰值 mm |",
        "|---:|---:|---:|---:|",
    ]
    for f in a["flights"]:
        out.append(
            f"| {f['start'] / 100:.2f} | {f['last'] / 100:.2f} | {f['air'] / 100:.2f} | {f['peak']:.2f} |"
        )
    out.extend(
        [
            "",
            "## 有风的六个新初态",
            "",
            "自由活动场的沿 x 方向风速为 −6 mm/s，阵风参数为 12 mm/s，气温 25°C，横纹箱边长 360 mm。每场 30 s。"
            "比较五种神经与机械条件。事先把连续有净空达到 5 s 作为长飞行指标。另查有没有连续背轴朝下超过 1 s 的情况。两项指标都不参与控制。",
            "",
            "| 配置 | 有 5 s 连续净空 | 最长连续净空均值 s | 累计净空均值 s | 触顶 | 倒置超 1 s |",
            "|---|---:|---:|---:|---:|---:|",
        ]
    )
    for state, flag, label, _cut in variants:
        sample = [r for r in cases if r["state"] == state and r["prelimit"] == flag]
        assert len(sample) == len(set(r["seed"] for r in sample)) == 6
        means = [mean(r["metrics"][k] for r in sample) / 100 for k in ("longest", "insideCount")]
        out.append(
            f"| {label} | {sum(r['metrics']['longest'] >= 500 for r in sample)}/6 | {means[0]:.3f} | {means[1]:.3f} | {sum(r['metrics']['ceilingSamples'] > 0 for r in sample)}/6 | {sum(r['animals'][0]['longestInversion'] > 100 for r in sample)}/6 |"
        )
    out.extend(
        [
            "",
            "持续飞行、容易起飞、保持空中净空和安全着陆是不同的能力。若到 30 或 75 秒时仍在飞，只统计此前观察到的时间。"
            "所有试验使用同一张解剖连接图。新种子是内部波动和地标初态的独立变化，不是新的生物个体。",
            "",
            "## 所有试验",
            "",
            "| 种子 | 配置 | 实际飞行段 | 结束时胸高 mm | 空中 s | 有净空 s | 最长连续净空 s | 触顶 | 最长倒置 s |",
            "|---|---|---:|---:|---:|---:|---:|---|---:|",
        ]
    )
    for r in cases:
        a = r["animals"][0]
        m = r["metrics"]
        _, _, label, cut = next(x for x in variants if x[:2] == (r["state"], r["prelimit"]))
        limit = "power" if r["prelimit"] else "combined"
        url = f"https://megagimen.github.io/Cyber-Fruitfly/?scene=free&seed={r['seed']}&vision=l2&habitat=bands&limit={limit}&cut={cut}"
        out.append(
            f"| [{r['seed']}]({url}) | {label} | {a['takeoffs']} | {a['endMm'][2]:.2f} | {m['airborne'] / 100:.2f} | {m['insideCount'] / 100:.2f} | {m['longest'] / 100:.2f} | {'有' if m['ceilingSamples'] else '无'} | {a['longestInversion'] / 100:.2f} |"
        )
    out.extend(
        ["", "运行 `node observe/world/chamber-study.mjs --followup --check` 检查，去掉 `--check` 重新计算。"]
    )
    return {
        "extended-chamber.md": "\n".join(out) + "\n",
        "extended-chamber.svg": long_plot(long, data["columns"]),
    }
