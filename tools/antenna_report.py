"""Compare original and sensory-only long runs, keeping every unfinished pair explicit."""
from pathlib import Path
import json, hashlib, sys, subprocess

base = Path(__file__).resolve().parents[1]
folder = base / "results/night"
dest = folder / "antenna"
h = hashlib.sha256()
for name in [
    "DAYS.md",
    "days.mjs",
    "contact.mjs",
    "../wake/registration.json",
    "../night/freeze.json",
]:
    h.update((base / "dimming" / name).read_bytes())
version = h.hexdigest()
total = 48 * 3600000


def check_grade(rec):
    code = """import {grade} from './habitat/grades.mjs';import {readFileSync} from 'node:fs';console.log(JSON.stringify(grade(JSON.parse(readFileSync(0)))));"""
    r = subprocess.check_output(
        ["node", "--max-old-space-size=48", "--input-type=module", "-e", code],
        input=json.dumps(rec["final"]).encode(),
        cwd=base,
    )
    assert json.loads(r) == rec["grade"]


def light(second):
    return int((second - 0.001) % 86400 < 43200)


def score(rec, added):
    check_grade(rec)
    f = rec["final"]
    a = f["flies"][0]
    m = a["motor"]
    ms = f["ms"]
    assert 0 < ms <= total and (ms == total or not a["alive"])
    assert f["maxError"] < 1e-5
    if added:
        assert version == rec["version"]
        assert 0 <= rec["changedMS"] <= rec["antennaMS"] <= ms
        assert all(
            0 <= x <= t for x, t in zip(rec["strikes"], rec["exposure"], strict=True)
        )
        trace = rec["trace"]
        events = rec["events"]
        exposure = rec["exposure"]
    else:
        b = rec["book"]
        trace = b["trace"]
        events = [q["episode"] for q in b["events"]]
        exposure = b["stats"]
    assert sum(exposure) == ms and exposure[1] == sum(
        max(0, min(ms - hour * 3600000, 43200000)) for hour in (0, 24)
    )
    assert trace[0]["second"] == 0 and abs(trace[-1]["second"] * 1000 - ms) < 1e-5
    assert all(
        0 < v["second"] - u["second"] <= 300.00001 for u, v in zip(trace, trace[1:])
    )
    assert len(events) == m["sustained"]
    assert sum(e["touch"] is not None for e in events) == m["landings"]
    assert (
        sum(
            bool(e["extension"] and e["slowing"])
            for e in events
            if e["touch"] is not None
        )
        == m["resolved"]
    )
    assert all(
        e["touch"] is not None and e["touch"] <= v["start"]
        for e, v in zip(events, events[1:])
    )
    samples = {r["second"]: r["flies"][0] for r in trace}

    def intake(k):
        return (
            samples[min(86400, trace[-1]["second"])][k] - samples[43200][k]
            if ms > 43200000
            else None
        )

    periods = []
    for l in (1, 0):
        started = sum(light(e["start"]) == l for e in events)
        landed = [
            (i, e)
            for i, e in enumerate(events)
            if e["touch"] is not None and light(e["touch"]) == l
        ]
        resolved = [(i, e) for i, e in landed if e["extension"] and e["slowing"]]
        repeated = [
            e
            for i, e in resolved
            if i + 1 < len(events) and events[i + 1]["precedingSupport"] >= 0.08 - 1e-7
        ]
        periods.append(
            dict(
                hours=exposure[l] / 36e5,
                starts=started,
                rate=started * 36e5 / exposure[l] if exposure[l] else None,
                landed=len(landed),
                joint=len(resolved),
                again=len(repeated),
                clear=sum(e["clear"] >= 5 for e in repeated),
            )
        )
    return dict(
        hours=ms / 36e5,
        alive=a["alive"],
        energy=a["e"],
        meals=a["meals"],
        drinks=a["drinks"],
        nightFood=intake("consumed"),
        nightWater=intake("drank"),
        collisions=a["collisions"],
        passed=rec["grade"][0]["success"],
        errors=rec["grade"][0]["errors"],
        periods=periods,
        cpu=rec["cpu"],
        seconds=rec["seconds"],
        peakMiB=rec["peakKiB"] / 1024,
        error=f["maxError"],
    )


lines = [
    "# 触角接触在整场模拟中的作用",
    "",
    "[登记条件](../../../dimming/DAYS.md) · [五分钟对照](../front-repeat.md) · [原始近地力版](../floor1/days/)",
    "",
    "同一初态从零时分别释放，改变的只有前部刚毛传入中的触角几何接触。三个初态均属开发分析。取食与饮水轮数采用至少 1 nL 的原有条件。首夜按第 12 至 24 小时实际吞咽差值计算，遇死亡仅统计到死亡。",
    "",
    "| 记录 | 时长 h | 原判据 | 取食轮 | 饮水轮 | 首夜食物 nL | 首夜水 nL | 末能量 | 碰撞 | 收支误差 | 实际 s | CPU s | 峰值 MiB |",
    "|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]
mov = [
    "",
    "| 记录 | 亮度 | 小时 | 起飞 | 每小时 | 落地 | 伸足并减速 | 两者后承重复飞 | 同时净空 5 s |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|",
]
rows = {}
fmt = lambda x: "—" if x is None else f"{x:.2f}"
for i in [1, 2, 3]:
    key = f"{i}-12-normal"
    old = folder / f"floor1/days/{key}.json"
    new = dest / f"{key}.json"
    if not (old.exists() and new.exists()):
        continue
    r = json.loads(old.read_bytes())
    t = json.loads(new.read_bytes())
    assert t["id"] == r["id"] == key and t["trace"][0] == r["book"]["trace"][0]
    pair = rows[key] = [score(r, False), score(t, True)]
    for label, link, q in zip(["原始", "触角"], ["../floor1/days/", ""], pair, strict=True):
        ok = "通过" if q["passed"] else "、".join(q["errors"])
        lines.append(
            f"| [{i} {label}]({link}{key}.json) | {q['hours']:.2f} | {ok} | {q['meals']} | {q['drinks']} | {fmt(q['nightFood'])} | {fmt(q['nightWater'])} | {q['energy']:.3f} | {q['collisions']} | {q['error']:.2g} | {q['seconds']:.0f} | {q['cpu']:.0f} | {q['peakMiB']:.1f} |"
        )
        for sign, p in zip(["明", "暗"], q["periods"], strict=True):
            mov.append(
                f"| {i} {label} | {sign} | {p['hours']:.2f} | {p['starts']} | {fmt(p['rate'])} | {p['landed']} | {p['joint']} | {p['again']} | {p['clear']} |"
            )
if "--complete" in sys.argv:
    assert len(rows) == 3
print("Verified paired trajectories", len(rows))
if not rows:
    sys.exit(0 if "--dry" in sys.argv else 1)
direction = sum(
    0 < (b["periods"][1]["rate"] or 0) < b["periods"][0]["rate"]
    for a, b in rows.values()
)
lost = sum(a["passed"] and not b["passed"] for a, b in rows.values())
gained = sum(not a["passed"] and b["passed"] for a, b in rows.values())
lines += mov + [
    "",
    f"已完成 {len(rows)}/3 对。原生活判据从未通过到通过 {gained} 对，反向 {lost} 对。新增触角后暗期起飞率非零且低于明期的有 {direction}/{len(rows)}。",
    "",
    "起飞按离地时刻，着陆按接地时刻。最后一列采用身体内部连续净空记录，未加 100 ms 抽样复核，不作为 B3 正式验收。实际时间按积分调用累计，未包括存档及暂停。",
]
for name, value in [
    ("README.md", "\n".join(lines) + "\n"),
    ("pairs.json", json.dumps(rows, indent=2) + "\n"),
]:
    if "--check" in sys.argv:
        assert (dest / name).read_text() == value
    elif "--dry" not in sys.argv:
        (dest / name).write_text(value)
