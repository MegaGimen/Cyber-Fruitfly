"""Cross-check repeat flight against substrate support using only archived samples."""

import csv
import io
from statistics import median


def intervals(row):
    """End each gap just before the next lift. Include the right-censored tail."""
    step = row["steps"]
    samples = row["perSecond"]
    support, inverted = (samples["columns"].index(key) for key in ("supported", "inverted"))
    fly = row["animals"][0]
    assert step == len(samples["samples"]) * 100 == 7500
    assert len(fly["flights"]) == fly["takeoffs"]
    flights = fly["flights"]
    for j, bout in enumerate(flights):
        next_tick = flights[j + 1]["start"] if j + 1 < len(flights) else None
        stop = next_tick - 1 if next_tick is not None else step
        gap = stop - bout["last"]
        assert gap >= 0
        # Bin i contains ticks 100i + 1 through 100i + 100. Only use
        # complete bins strictly inside this gap, avoiding edge leakage.
        bins = range((bout["last"] + 99) // 100, stop // 100)
        upright = [
            i for i in bins if samples["samples"][i][support] == 1 and samples["samples"][i][inverted] == 0
        ]
        if upright:
            assert bout["last"] < 100 * upright[0] + 1 <= 100 * (upright[-1] + 1) <= stop
        yield {
            "scene": row["scene"],
            "seed": row["seed"],
            "bout": j + 1,
            "liftTick": bout["start"],
            "lastAirTick": bout["last"],
            "airTicks": bout["air"],
            "gapTicks": gap,
            "nextLiftTick": next_tick,
            "censored": int(next_tick is None),
            "wholeSeconds": len(bins),
            "supportedNonInvertedSeconds": len(upright),
            "firstSupportedBinStartTick": 100 * upright[0] + 1 if upright else None,
        }


def landing_report(first, independent):
    groups = []
    records = []
    for code, label, batch in [("first", "首批", first), ("validation", "另测", independent)]:
        for scene, name in [(18, "微风"), (4, "静风")]:
            series = [row for row in batch if row["scene"] == scene]
            assert len(series) == 6
            group = [(row["seed"], list(intervals(row))) for row in series]
            groups.append((label, name, group))
            records.extend({"cohort": code, **entry} for _, bouts in group for entry in bouts)
    out = io.StringIO()
    table = csv.DictWriter(out, fieldnames=list(records[0]), lineterminator="\n")
    table.writeheader()
    table.writerows(records)
    lines = [
        "# 两次飞行之间真的落地了吗？",
        "",
        "[首批的飞行时刻](repeated.svg) · [独立验证](validation.svg) · [逐段数据](landings.csv) · [计算过程](../../tools/landing_report.py)",
        "",
        "把[首批](replication.json)与[另测](validation.json)的 75 秒空场记录逐段检查。"
        "两批各含六个初态，每个初态都在微风和静风下各跑一次。第一次飞行以前的等待不计入复飞。"
        "每次飞行以后都保留一个观察区间，包括最后一次起飞后的等待。该区间从本段最后一个无支撑振翅样本的下一帧开始，"
        "到下一次确认起飞的起点之前或 75 秒的终点为止。",
        "",
        "飞行计数会合并 80 ms 内的短暂停顿。为排除把一次飞行的短暂中断算作复飞，"
        "这里再单独读取物理引擎的支撑和姿态记录。只要两段飞行之间有一个完整的整秒窗口，"
        "其中 100 个观测都检测到向上的表面支撑且无一次背轴向下，就记为核实。"
        "判定使用 10 ms 采样，允许行走或停在原地。身体或翅接触地面也能提供支撑，不能断言始终六足着地。"
        "未核实的区间仍列入计数。这项复查在模拟完成后进行，未参与调参或飞行判定。",
        "",
        "## 相邻飞行之间的支撑",
        "",
        "| 批次 | 风况 | 总飞行段 | 再次离地 | 其中核实有支撑 | 单段空中时间中位数 s | 最长空中时间 s |",
        "|---|---|---:|---:|---:|---:|---:|",
    ]

    def seconds(value):
        return "—" if value is None else f"{value / 100:.2f}"

    for label, name, series in groups:
        events = [x for _, bouts in series for x in bouts]
        pairs = [r for r in events if not r["censored"]]
        checked = sum(bool(r["supportedNonInvertedSeconds"]) for r in pairs)
        durations = [r["airTicks"] for r in events]
        typical = median(durations) if durations else None
        lines.append(
            f"| {label} | {name} | {len(events)} | {len(pairs)} | {checked} | {seconds(typical)} | {seconds(max(durations, default=None))} |"
        )
    lines.extend(
        [
            "",
            "## 等了多久",
            "",
            "等待长度按两段间的帧数计。若记录结束时未观察到下一段，只知道已经等待的时间。"
            "右端未完成的区间单列，不能把它们都算成恢复或永久停止。横线表示没有相应的飞行或间隔。"
            "同一只模拟果蝇会贡献多段记录。下面是模型的描述统计，不用各段作独立生物样本。",
            "",
            "| 批次 | 风况 | 种子 | 复飞间隔 ≤5 s | 5 至 10 s | 超过 10 s | 最长已完成间隔 s | 末段后已观察 s | 末段后核实支撑的整秒数 |",
            "|---|---|---|---:|---:|---:|---:|---:|---:|",
        ]
    )
    for label, name, series in groups:
        for seed, events in series:
            gaps = [r["gapTicks"] for r in events if not r["censored"]]
            counts = [
                sum(t <= 500 for t in gaps),
                sum(500 < t <= 1000 for t in gaps),
                sum(t > 1000 for t in gaps),
            ]
            assert sum(counts) == max(0, len(events) - 1)
            final = events[-1] if events else {}
            tail = seconds(final.get("gapTicks"))
            last = final.get("supportedNonInvertedSeconds", "—")
            lines.append(
                f"| {label} | {name} | {seed} | {counts[0]} | {counts[1]} | {counts[2]} | {seconds(max(gaps, default=None))} | {tail} | {last} |"
            )
    lines.extend(
        [
            "",
            "逐段表以一帧 10 ms 为单位。`nextLiftTick` 为空且 `censored=1` 表示没有观察到下一次离地。"
            "`gapTicks` 是两次飞行间的观测长度，实际足部触地与离地时间还需更高频的接触记录。"
            "`wholeSeconds` 和 `supportedNonInvertedSeconds` 按从时间零点对齐的完整秒计。"
            "跨秒的短暂停留即使有真实接触，也可能缺少这样一个窗口。",
        ]
    )
    return {"landings.md": "\n".join(lines) + "\n", "landings.csv": out.getvalue()}
