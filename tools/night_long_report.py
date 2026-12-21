"""Event-wise audit of the three additional crossings using the frozen arm."""
from pathlib import Path
from collections import Counter
from statistics import median
import hashlib, sys, json, math
from validation_report import verify_hashes

root = Path(__file__).resolve().parents[1]
read = lambda f: json.loads(f.read_bytes())
lock = read(root / "night/freeze.json")
if (
    "--floor" in sys.argv
    or "--room" in sys.argv
    or "--half" in sys.argv
    or "--akh" in sys.argv
):
    second = read(root / "wake/registration.json")
    lock = dict(second, crossing=lock["crossing"])
room = "--room" in sys.argv
if room:
    from room_trial import version

    lock["tag"] = "room100"
    for spec in lock["crossing"]:
        assert "limits" not in spec["cfg"]
        spec["cfg"]["limits"] = dict(x=152, y=132, z=138)
folder = root / "results/night" / lock["tag"] / "days"
code = (
    version()
    if room
    else hashlib.sha256((root / "night/extended.mjs").read_bytes()).hexdigest()
)


if "--half" in sys.argv or "--akh" in sys.argv:
    from akh_days import version as akh_version

    assert not room
    half = "--half" in sys.argv
    code = akh_version(half)
    lock["tag"] = "akh-half" if half else "akh-one"
    folder = root / "results/night" / lock["tag"] / "days"


def lit(seconds):
    return int((seconds - 0.001) % 86400 < 43200)


def trajectories(spec, events):
    """An event can meet the onset definition and remain a very short hop."""
    shadow = [q["at"] for q in spec["cfg"]["events"] if q["type"] == "shadow"]
    rows = []
    for number in range(4):
        lo = 43200 * number
        section = [
            (j, x) for j, x in enumerate(events) if lo < x["start"] <= lo + 43200
        ]
        finished = [(j, x) for j, x in section if x["episode"]["touch"] is not None]
        periods = [x["episode"]["touch"] - x["start"] for j, x in finished]
        heights = [x["episode"]["peak"] for j, x in finished]
        left = []
        for i, x in finished:
            if i + 1 < len(events):
                gap = events[i + 1]["start"] - x["episode"]["touch"]
                assert gap >= 0
                if events[i + 1]["episode"]["precedingSupport"] >= 0.08:
                    left.append(gap)
        rows.append(
            dict(
                period=number + 1,
                light=lit(lo + 1),
                started=len(section),
                completed=len(finished),
                shadow=sum(
                    any(0 <= x["start"] - t <= 1 for t in shadow) for j, x in section
                ),
                onsetInLastHour=sum(x["start"] > lo + 39600 for j, x in section),
                underSecond=sum(v < 1 - 1e-7 for v in periods),
                medianSeconds=median(periods) if periods else None,
                longestSeconds=max(periods, default=None),
                totalSeconds=sum(periods),
                peakAfterConfirmation=max(heights, default=None),
                free5=sum(
                    x["span"] >= 5000 and x["episode"]["clear"] >= 5
                    for j, x in finished
                ),
                supportedReflights=len(left),
                medianUntilReturn=median(left) if left else None,
                firstStart=section[0][1]["start"] if section else None,
                lastStart=section[-1][1]["start"] if section else None,
            )
        )
    assert sum(x["started"] for x in rows) == len(events)
    return rows


def movement_table(records):
    def fmt(x):
        return "—" if x is None else f"{x:.2f}"

    text = [
        "",
        "## 短离地与净空长飞行",
        "",
        "依离地时刻每 12 小时单列。持续时间从首次离地算到再次触地，只对已落地事件统计。最高 z 是达到起飞确认条件后测得的高度增量。净空 5 秒同时要求连续观察和 100 ms 独立采样。复飞等待只统计有下一次且实际承重 ≥80 ms 的记录，末尾未再起飞不能当零等待。光照交界发生的事件在这里按起飞时段归类，接地判据仍按真实接地时刻。",
        "",
        "| 起点 | 时段 | 起飞 | 落地 | 不足 1 秒 | 空中中位 s | 空中最长 s | 最高 z mm | 净空 5 秒 | 承重后复飞 | 等待中位 s | 阴影后 1 秒内 | 时段最后 1 小时 |",
        "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for v in records:
        for t in v["periods"]:
            if v["hours"] <= 12 * (t["period"] - 1):
                continue
            label = f"第 {(t['period']+1)//2} 天{'明'if t['light']else '暗'}"
            text.append(
                f"| {v['id']} | {label} | {t['started']} | {t['completed']} | {t['underSecond']} | {fmt(t['medianSeconds'])} | {fmt(t['longestSeconds'])} | {fmt(t['peakAfterConfirmation'])} | {t['free5']} | {t['supportedReflights']} | {fmt(t['medianUntilReturn'])} | {t['shadow']} | {t['onsetInLastHour']} |"
            )
    text += [
        "",
        "“阴影后 1 秒内”仅按外部刺激时间核对，不据此判断起因。各段离地时长、等到下一次复飞的时间和最后一小时聚集情况属于为检查短跳增补的描述读数，未改变事前验收规则。",
    ]
    return text


def inspect(spec, d):
    assert d["version"] == lock["tag"] and d["id"] == spec["id"] and d["code"] == code
    assert d["peakKiB"] > 0 and d["cpu"] > 0 and d["seconds"] > 0
    if (
        "--floor" in sys.argv
        or "--room" in sys.argv
        or "--half" in sys.argv
        or "--akh" in sys.argv
    ):
        h = d["surface"]
        assert abs(h["workNJ"] - h["returnedNJ"] + h["lostNJ"]) < 1e-4
        assert h["maxExtra"] >= 0 and 0 <= h["wake"] <= 1
    report = d["book"]
    final = d["final"]
    assert final["ms"] == d["ms"] == sum(report["stats"])
    t = final["flies"][0]
    m = t["motor"]
    trace = report["trace"]
    assert trace[0]["second"] == 0 and abs(trace[-1]["second"] * 1000 - d["ms"]) < 1e-6
    assert all(
        0 < b["second"] - a["second"] <= 300.000001 for a, b in zip(trace, trace[1:])
    )
    events = report["events"]
    assert report["starts"] == len(events) == m["sustained"]
    day = Counter()
    night = Counter()
    bins = Counter()
    for i, x in enumerate(events):
        e = x["episode"]
        assert e["start"] == x["start"] and e["impulse"] > 0
        assert x["startLight"] == lit(x["start"]) and x["confirmedIn"] == lit(
            x["confirm"]
        )
        assert e["start"] <= x["confirm"] <= trace[-1]["second"] + 1e-6
        a = day if x["startLight"] else night
        a["starts"] += 1
        bins[x["startLight"], int((x["start"] - 0.001) / 3600)] += 1
        a["repeated"] += int(i > 0 and e["precedingSupport"] >= 0.08 - 1e-7)
        if e["touch"] == None:
            assert i == len(events) - 1
            a["ongoing"] += 1
            continue
        assert e["touch"] > x["confirm"] and lit(e["touch"]) == x["touchLight"]
        c = day if x["touchLight"] else night
        c["landed"] += 1
        leg = bool(
            e["firstReach"] != None
            and e["firstReach"] < e["touch"]
            and e["touchReach"] > 0.025
        )
        slow = e["peakDown"] > 1 and e["impact"] < 0.9 * e["peakDown"]
        assert e["extension"] == leg and e["slowing"] == slow
        c["legs"] += int(leg)
        c["slowing"] += int(slow)
        c["resolved"] += int(leg and slow)
        c["short"] += int(e["touch"] - e["start"] <= 0.100001)
        c["ceiling"] += int(x["top"] > 0)
        c["maxImpact"] = max(c["maxImpact"], e["impact"])
        c["roofMs"] += x["nearRoof"]
        assert all(
            e["touch"] * 1000 - 600.0001 <= z[0] < e["touch"] * 1000 for z in x["tail"]
        )
        fast = max((-z[1] for z in x["tail"]), default=0)
        recent = leg and slow and fast > 0 and e["impact"] < 0.9 * fast
        c["recent"] += int(recent)
        c["activeThrust"] += int(recent and x["aboveWeight"] > 0)
        if i + 1 < len(events):
            second = events[i + 1]
            assert second["start"] > e["touch"]
            landed = second["episode"]["precedingSupport"] >= 0.08
            c["after"] += int(landed)
            if landed and leg and slow:
                c["repeatResolved"] += 1
                same = lit(second["start"]) == x["touchLight"] == x[
                    "startLight"
                ] and int((e["start"] - 0.001) // 43200) == int(
                    (second["start"] - 0.001) // 43200
                )
                c["same"] += int(same)
                c["clear"] += int(
                    same and recent and x["span"] >= 5000 and e["clear"] >= 5
                )
    for i, c in enumerate((night, day)):
        c["hours"] = report["stats"][i] / 3600000
        c["peakHour"] = max(
            (n for (light, h), n in bins.items() if i == light), default=0
        )
        c["top"] = report["extent"][i] / 1000
    assert sum(x["repeated"] for x in (night, day)) == m["repeat"]
    for k, origin in [
        ("landed", "landings"),
        ("slowing", "slowing"),
        ("legs", "legs"),
        ("resolved", "resolved"),
    ]:
        assert m[origin] == day[k] + night[k]
    assert report["landed"] == m["landings"]
    assert max(day["maxImpact"], night["maxImpact"]) == m["impact"]
    assert m["sustained"] == trace[-1]["flies"][0]["motor"]["sustained"]
    if d["grade"][0]["success"]:
        assert (
            d["status"] == "finished"
            and t["alive"]
            and final["maxError"] < 1e-5
            and d["ms"] == 172800000
        )
        assert t["drinks"] >= 2 and t["meals"] >= 2 and t["asleep"] > 0
    return dict(
        id=spec["id"],
        night=night,
        day=day,
        periods=trajectories(spec, events),
        grade=d["grade"][0],
        hours=d["ms"] / 3600000,
        food=t["meals"],
        water=t["drinks"],
        error=final["maxError"],
        restores=d["restores"],
        cpu=d["cpu"],
        seconds=d["seconds"],
        peak=d["peakKiB"],
        alive=t["alive"],
    )


def passes(v):
    day, night = v["day"], v["night"]
    return dict(
        survived=v["grade"]["success"],
        lower=0 < night["starts"] * day["hours"] < day["starts"] * night["hours"],
        joint=night["landed"] >= 5 and 5 * night["resolved"] >= 4 * night["landed"],
        repeat=night["same"] > 0,
    )


def write(name, value):
    path = folder / name
    if "--check" in sys.argv:
        assert path.read_text() == value
    else:
        path.write_text(value)


def main():
    verify_hashes(lock["hashes"])
    rows = []
    for spec in lock["crossing"]:
        f = folder / (spec["id"] + ".json")
        if not f.exists():
            assert "--complete" not in sys.argv
            continue
        rows.append(inspect(spec, read(f)))
    assert rows and len(lock["crossing"]) == 3
    light = Counter()
    dark = Counter()
    for d in rows:
        light.update(d["day"])
        dark.update(d["night"])
        d["criteria"] = passes(d)
    status = passes(
        dict(
            day=light,
            night=dark,
            grade=dict(success=all(x["grade"]["success"] for x in rows)),
        )
    )
    if room:
        status["darkCycles"] = sum(r["night"]["clear"] > 0 for r in rows) >= 2
    complete = len(rows) == 3
    ok = (
        complete
        and all(status.values())
        and not any(
            d["night"]["landed"] >= 5 and not d["criteria"]["joint"] for d in rows
        )
    )
    out = [
        "# 跨昼夜补测",
        "",
        "[参数和预留初态](../../../../night/freeze.json) · [试验登记](../../../../night/VALIDATION.md) · [同版短时结果](../README.md) · [原始生存批次](../../../cohort/README.md)",
        "",
        f"共 {len(rows)}/3 场结束。三个布局使用第 12 号初态。每场最多 48 个仿真小时。"
        + (
            "补测的联合判据均已满足。"
            if ok
            else "跨昼夜补测未通过全部判据。"
            if complete
            else "已有个体未通过生活判据，整批无法满足全部存活要求。其余场次仍独立判读。"
            if not status["survived"]
            else "尚未确认达到全部补测判据。"
        )
        + "每个场地只有一个额外初态，不能把这些个体算入原来的十个初态。",
        "",
        "| 记录 | 仿真 h | 取食轮 | 饮水轮 | 存活 | 原生活判据 | 最大收支误差 | 实际秒 | CPU 秒 | 内存峰值 MiB |",
        "|---|---:|---:|---:|---|---|---:|---:|---:|---:|",
    ]
    for d in rows:
        verdict = (
            "通过"
            if d["grade"]["success"]
            else "、".join(
                {"energy": "能量耗尽", "short": "未满 48 小时", "water": "失水"}.get(k, k)
                for k in d["grade"]["errors"]
            )
        )
        out.append(
            f"| [{d['id']}]({d['id']}.json) | {d['hours']:.2f} | {d['food']} | {d['water']} | {'是'if d['alive']else '否'} | {verdict} | {d['error']:.2g} | {d['seconds']:.0f} | {d['cpu']:.0f} | {d['peak']/1024:.1f} |"
        )
    out += [
        "",
        "## 每次起落分别核对",
        "",
        "| 场次 | 光照 | 时长 h | 起飞 | 每小时 | 最多一小时 | 接地 | 100 ms 内 | 伸足 | 兼有减速 | 末段也通过 | 同期复飞 | 净空循环 | 触顶秒 | 最高末速 mm/s |",
        "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for d in rows:
        for k, label in [("day", "明"), ("night", "暗")]:
            x = d[k]
            rate = f"{x['starts']/x['hours']:.3f}" if x["hours"] else "—"
            out.append(
                f"| {d['id']} | {label} | {x['hours']:.2f} | {x['starts']} | {rate} | {x['peakHour']} | {x['landed']} | {x['short']} | {x['legs']} | {x['resolved']} | {x['recent']} | {x['same']} | {x['clear']} | {x['top']:.2f} | {x['maxImpact']:.1f} |"
            )
    out += movement_table(rows)
    out += [
        "",
        "起飞和落地按各自实际时刻的照度计数。以首次离地和接地时间之差判断短跳。两项兼有表示触地前已经伸足且速度低于同段最大下降速度的九成。末段复核另查着陆前 600 ms，每 100 ms 独立取样。同期复飞要求减速、伸足和接地后至少 80 ms 承重，下一次离地仍在同一个 12 小时光照时段。净空循环再要求 5 秒以上独立净空采样并通过末段复核。",
        "",
        "仿真未加速任何代谢或激素过程。进程时间是有效用时，中断后回退的计算不计。重复启动、原始体征、实际摄入和每次起落的数据保存在各自记录中。复核使用 `python3 tools/night_long_report.py --complete --check`。",
    ]
    write(
        "summary.json",
        json.dumps(
            dict(complete=complete, criteria=status, passed=ok, rows=rows), indent=2
        )
        + "\n",
    )
    text = "\n".join(out) + "\n"
    if (
        "--floor" in sys.argv
        or "--room" in sys.argv
        or "--half" in sys.argv
        or "--akh" in sys.argv
    ):
        text = text.replace(
            "[参数和预留初态](../../../../night/freeze.json)",
            "[预留初态](../../../../night/freeze.json) · [本轮参数](../../../../wake/registration.json)",
        ).replace(
            "tools/night_long_report.py --complete",
            "tools/night_long_report.py --floor --complete",
        )
    if room:
        text = (
            text.replace("# 跨昼夜补测", "# 较大房间中的跨昼夜补测")
            .replace(
                "[同版短时结果](../README.md)",
                "[扩大空间的登记方案](../../../../dimming/ROOM.md) · [原箱同起点](../../floor1/days/)",
            )
            .replace("night_long_report.py --floor", "night_long_report.py --room")
        )
        text += "\n本次 x、y 半宽和 z 高度为 152、132、138 mm。只改变房间外边界。原有跨昼夜条件之外，至少两个个体的暗期还须观察到持续净空、末段减速及承重后复飞的完整循环。\n"
    if lock["tag"].startswith("akh-"):
        method = "HALF" if half else "AKH_DAYS"
        command = "--half" if half else "--akh"
        text = (
            text.replace("# 跨昼夜补测", "# 启动募集的跨昼夜对照")
            .replace(
                "[同版短时结果](../README.md)",
                f"[单项输入登记](../../../../dimming/{method}.md) · [原箱同起点](../../floor1/days/)",
            )
            .replace("night_long_report.py --floor", "night_long_report.py " + command)
        )
    write("README.md", text)
    print("Extended", len(rows), "complete", complete, "met", ok, status)


if __name__ == "__main__":
    main()
