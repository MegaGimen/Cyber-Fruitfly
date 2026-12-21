"""Audit independent landings in each chamber, including the high-speed tail."""
from validation_report import score, summary, traceLabels, read, write, verify_hashes
from pathlib import Path
from statistics import median
import hashlib, sys, json

base = Path(__file__).resolve().parents[1]
warm = "--warm" in sys.argv
folder = base / "results/night" / ("warm" if warm else "transfer")
reg = read(base / "wake/registration.json")
verify_hashes(reg["hashes"])
h = hashlib.sha256()
inputs = ["WARM.md", "warm.mjs"] if warm else ["TRANSFER.md", "transfer.mjs"]
for p in inputs + ["strong.mjs", "../wake/registration.json"]:
    h.update((base / "dimming" / p).read_bytes())
prefix = "thermal" if warm else "strong"
seeds = [
    int.from_bytes(
        hashlib.sha256(f"cyber-fruitfly/{prefix}-1/{i}".encode()).digest()[:4], "big"
    )
    for i in range(1, 7)
]
assert len(set(seeds)) == 6 and not set(seeds).intersection(
    reg["seeds"] + reg["daySeeds"]
)
stats = {}
partial = "--partial" in sys.argv
lines = [
    "# 触角气流维持的独立着陆试验",
    "",
    "[事先条件](../../../dimming/TRANSFER.md) · [汇总](scores.json) · [原始近地力版](../floor1/)",
    "",
    "每项六个种子、两种风况，每场 150 秒。房间仅改变外壁与顶面的距离。末段使用接地前 600 ms 的 100 ms 采样。最高末速中位数按每场最大值汇总。最后一列是至少一次完整循环的场次数。",
    "",
    "| 场地 | 处理 | 离地 | 接地 | 伸足减速 | 末段复核 | 两项后复飞 | 触顶 s | 触壁 s | 未完成 | 降速超 100 mm/s | 最高末速中位数 | 最高末速 | 有循环 |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]
locations = [("large", (152, 132, 138)), ("small", (52, 32, 38))]
arms = [("base", "原始暗处"), ("both", "新传入暗处"), ("day", "新传入明处")]
if warm:
    lines[0] = "# 升温和气流反馈对着陆的影响"
    lines[
        2
    ] = "[登记条件](../../../dimming/WARM.md) · [各起点](scores.json) · [原有极值](../descent.md)"
    lines[4] = lines[4].replace("房间仅改变外壁与顶面的距离。", "较大房间，暗处，仅改变气温和所列感受器传入。")
    lines[6] = lines[6].replace("场地", "气温 °C")
    locations = [(v, (152, 132, 138)) for v in [28.3, 25]]
    arms = [("base", "原始"), ("noRoot", "仅撤翼根因子"), ("both", "撤两项")]
for k, limits in locations:
    g = stats[k] = {}
    location = k if warm else ("扩大" if k == "large" else "原箱")
    for arm, label in arms:
        file = f"{k}-{arm}.json"
        if partial and not (folder / file).exists():
            continue
        d = read(folder / file)
        assert (
            d["version"] == h.hexdigest()
            and d["mode"] == arm
            and d["size"] == k
            and d["monitorLabels"] == traceLabels
        )
        cases = [
            dict(
                seed=s,
                gust=w,
                temperature=k if warm else 25,
                energy=0.49,
                water=0.94,
                params=reg["parameters"],
                light=int(arm == "day"),
                seconds=150,
            )
            for s in seeds
            for w in [0, 1]
        ]
        assert d["cases"] == cases
        assert len(d["rows"]) == 12 or partial
        rows = []
        for j, x in enumerate(d["rows"]):
            z = score(cases[j], x, bounds=limits)
            z["fast"] = sum(
                e["touch"] is not None and e["impact"] > 100 for e in x["events"]
            )
            rows.append(z)
        a = summary(rows)
        a["fast"] = sum(z["fast"] for z in rows)
        a["medianMax"] = median(z["maxImpact"] for z in rows)
        print(
            file,
            len(rows),
            a["started"],
            a["landed"],
            a["resolved"],
            a["fast"],
            a["passed"],
        )
        g[arm] = dict(**a, byTrial=rows)
        lines.append(
            f"| {location} | [{label}]({file}) | {a['started']} | {a['landed']} | {a['resolved']} | {a['verified']} | {a['repeatResolved']} | {a['roof']:.2f} | {a['contact']:.2f} | {a['unfinished']} | {a['fast']} | {a['medianMax']:.2f} | {a['maxImpact']:.2f} | {a['passed']}/12 |"
        )
if partial:
    sys.exit()
if warm:
    cold = stats[25]["base"]
    old = stats[28.3]["base"]
    new = stats[28.3]["noRoot"]
    n = len({q["seed"] for q in old["byTrial"] if q["fast"] > 0})
    reproduce = (
        n >= 2
        and cold["landed"] > 0
        and old["fast"] * cold["landed"] > cold["fast"] * old["landed"]
    )
    tests = dict(
        reproduce=reproduce,
        land=new["landed"] >= 5,
        joint=5 * new["resolved"] >= 4 * new["landed"],
        lower=new["maxImpact"] < old["maxImpact"],
        fast=new["fast"] * old["landed"] < old["fast"] * new["landed"],
        unfinished=new["unfinished"] <= old["unfinished"],
    )
    stats["tests"] = tests
    lines += [
        "",
        f"原始传入在温暖条件下有 {n} 个种子出现超过 100 mm/s 的落地，"
        + ("达到" if reproduce else "未达到")
        + "重现条件。高降速只是观察指标，并非损伤分界。",
        "",
        ("满足" if all(tests.values()) else "未满足") + "温暖条件下改善的全部判据。",
    ]
    for k, t in [
        ("land", "至少五次落地"),
        ("joint", "伸足兼减速至少八成"),
        ("lower", "最大末速降低"),
        ("fast", "高降速比例下降"),
        ("unfinished", "未完成飞行未增加"),
    ]:
        lines.append(f"- {t} · " + ("通过" if tests[k] else "未通过"))
    write(folder / "scores.json", json.dumps(stats, indent=2) + "\n")
    write(folder / "README.md", "\n".join(lines) + "\n")
    sys.exit()
for k, g in stats.items():
    a, b, c = g["base"], g["both"], g["day"]
    tests = dict(
        fewer=0 < b["started"] < c["started"],
        joint=b["landed"] >= 5 and b["resolved"] * 5 >= b["landed"] * 4,
        repeat=b["repeatResolved"] > 0,
        day=c["passed"] == 12,
    )
    if k == "large":
        tests.update(
            tail=a["fast"] > 0
            and b["landed"] > 0
            and b["fast"] * a["landed"] < a["fast"] * b["landed"],
            maximum=b["maxImpact"] < a["maxImpact"],
            unfinished=b["unfinished"] <= a["unfinished"],
        )
    g["tests"] = tests
    labels = dict(
        fewer="暗处起飞更少且非零",
        joint="伸足减速比例达到八成",
        repeat="承重后再次起飞",
        day="明处全部有循环",
        tail="高降速占比下降",
        maximum="最大末速降低",
        unfinished="飞行未完成数不增加",
    )
    failed = [labels[m] for m, v in tests.items() if not v]
    lines += [
        "",
        ("扩大房间" if k == "large" else "原箱")
        + ("达到登记条件。" if not failed else "未达到以下条件。" + "、".join(failed) + "。"),
    ]
lines += ["", "高降速是对着地尾部的诊断，不代表已知损伤阈值。所有处理中，单次落地均须在同一段中伸足和减速才计入相应列。未结束飞行保留，不作为安全接地。"]
write(folder / "scores.json", json.dumps(stats, indent=2) + "\n")
write(folder / "README.md", "\n".join(lines) + "\n")
