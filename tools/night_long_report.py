"""Event-wise audit of the three additional crossings using the frozen arm."""
from pathlib import Path
from collections import Counter
import hashlib, sys, json, math
from validation_report import verify_hashes

root = Path(__file__).resolve().parents[1]
read = lambda f: json.loads(f.read_bytes())
lock = read(root / "night/freeze.json")
if "--floor" in sys.argv:
    second = read(root / "wake/registration.json")
    lock = dict(second, crossing=lock["crossing"])
folder = root / "results/night" / lock["tag"] / "days"
code = hashlib.sha256((root / "night/extended.mjs").read_bytes()).hexdigest()


def lit(seconds):
    return int((seconds - 0.001) % 86400 < 43200)


def inspect(spec, d):
    assert d["version"] == lock["tag"] and d["id"] == spec["id"] and d["code"] == code
    assert d["peakKiB"] > 0 and d["cpu"] > 0 and d["seconds"] > 0
    if "--floor" in sys.argv:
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
        + ("补测的联合判据均已满足。" if ok else "尚未确认达到全部补测判据。")
        + "每个场地只有一个额外初态，不能把这些个体算入原来的十个初态。",
        "",
        "| 记录 | 仿真 h | 取食轮 | 饮水轮 | 存活 | 原生活判据 | 最大收支误差 | 实际秒 | CPU 秒 | 内存峰值 MiB |",
        "|---|---:|---:|---:|---|---|---:|---:|---:|---:|",
    ]
    for d in rows:
        verdict = "通过" if d["grade"]["success"] else "、".join(d["grade"]["errors"])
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
    if "--floor" in sys.argv:
        text = text.replace(
            "[参数和预留初态](../../../../night/freeze.json)",
            "[预留初态](../../../../night/freeze.json) · [本轮参数](../../../../wake/registration.json)",
        ).replace(
            "tools/night_long_report.py --complete",
            "tools/night_long_report.py --floor --complete",
        )
    write("README.md", text)
    print("Extended", len(rows), "complete", complete, "met", ok, status)


if __name__ == "__main__":
    main()
