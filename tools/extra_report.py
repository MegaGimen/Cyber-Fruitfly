"""Whole-cycle and landing safety regression for the direct input control."""
from validation_report import score, summary, traceLabels, read, write, verify_hashes
from pathlib import Path
from statistics import median
import hashlib, sys, json

base = Path(__file__).resolve().parents[1]
half = "--half" in sys.argv
title = "half" if half else "extra"
folder = base / "results/night" / title
reg = read(base / "wake/registration.json")
verify_hashes(reg["hashes"])
h = hashlib.sha256()
for p in [
    title.upper() + ".md",
    title + "_trials.mjs",
    title + ".mjs",
    "../wake/registration.json",
]:
    h.update((base / "dimming" / p).read_bytes())
seeds = [
    int.from_bytes(
        hashlib.sha256(f"cyber-fruitfly/{title}-1/{i}".encode()).digest()[:4], "big"
    )
    for i in range(1, 7)
]
assert len(set(seeds)) == 6 and not set(seeds).intersection(
    reg["seeds"] + reg["daySeeds"]
)
partial = "--partial" in sys.argv
lines = [
    "# 只撤掉起飞处 AKHR 直接项",
    "",
    "[事前登记](../../../dimming/EXTRA.md) · [逐场评分](scores.json) · [暗处窗口](../hunger.md)",
    "",
    "原室回归 75 秒，新种子各两个风况，明暗持续 150 秒。干预不撤下 AKHR 对综合饥饿活动、寻食或行走的贡献。最高末速按每场最大值取中位数。",
    "",
    "| 条件 | 处理 | 离地 | 接地 | 伸足兼减速 | 末段复核 | 两项后复飞 | 触顶 s | 触壁 s | 最高末速 mm/s | 未结束飞行 | 有完整循环 |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]
results = {}
for group, label in [("room", "原室"), ("day", "明处"), ("dark", "暗处")]:
    for arm in ["single"] if group == "room" else ["base", "single"]:
        filename = group + "-" + ("midpoint" if half and arm == "single" else arm)
        key = group + "-" + arm
        f = folder / (filename + ".json")
        if not f.exists() and partial:
            continue
        d = read(f)
        assert (
            d["version"] == h.hexdigest()
            and (d["size"], d["mode"])
            == (group, "midpoint" if half and arm == "single" else arm)
            and d["monitorLabels"] == traceLabels
        )
        plan = [
            dict(
                seed=s,
                gust=w,
                temperature=25,
                energy=0.49,
                water=0.94,
                params=reg["parameters"],
                light=int(group != "dark"),
                seconds=75 if group == "room" else 150,
            )
            for s in (reg["daySeeds"] if group == "room" else seeds)
            for w in [0, 1]
        ]
        assert plan == d["cases"] and (len(d["rows"]) == 12 or partial)
        records = [score(plan[j], r) for j, r in enumerate(d["rows"])]
        a = summary(records)
        results[key] = dict(**a, records=records)
        lines.append(
            f"| {label} | [{'完整' if arm=='base' else '撤直接项'}]({filename}.json) | {a['started']} | {a['landed']} | {a['resolved']} | {a['verified']} | {a['repeatResolved']} | {a['roof']:.2f} | {a['contact']:.2f} | {median(v['maxImpact'] for v in records):.2f} | {a['unfinished']} | {a['passed']}/12 |"
        )
        print(key, len(records), a["started"], a["resolved"], a["landed"], a["passed"])
if partial:
    sys.exit()
z = results["dark-single"]
tests = dict(
    room=results["room-single"]["passed"] == 12,
    day=results["day-single"]["passed"] == 12,
    fewer=0 < z["started"] < results["day-single"]["started"],
    joint=z["landed"] >= 5 and 5 * z["resolved"] >= 4 * z["landed"],
    again=z["repeatResolved"] > 0,
)
if half:
    tests["notMore"] = results["dark-base"]["started"] >= z["started"] > 0
lines += [
    "",
    ("达到" if all(tests.values()) else "未达到") + "全部短窗条件。没有据此改变原始 42 场或近地力版本的参数。",
]
for k, label in [
    ("room", "原室明期全部有循环"),
    ("day", "新明期全部有循环"),
    ("fewer", "新暗期非零且起飞少于新明期"),
    ("joint", "至少五次着陆且八成以上同时伸足减速"),
    ("again", "发生承重复飞"),
]:
    lines.append(f"- {label} · " + ("通过" if tests[k] else "未通过"))
if half:
    results = {k.replace("single", "midpoint"): v for k, v in results.items()}
    lines[0] = "# 起飞时 AKHR 额外输入减半"
    lines[2] = lines[2].replace("EXTRA.md", "HALF.md")
    lines = [x.replace("撤直接项", "中点") for x in lines]
    lines.append("- 暗处离地不超过配对原值 · " + ("通过" if tests["notMore"] else "未通过"))
write(
    folder / "scores.json",
    json.dumps(dict(results=results, tests=tests), indent=2) + "\n",
)
write(folder / "README.md", "\n".join(lines) + "\n")
