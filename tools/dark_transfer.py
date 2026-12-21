"""Audit independent landings in each chamber, including the high-speed tail."""
from validation_report import score, summary, traceLabels, read, write, verify_hashes
from pathlib import Path
from statistics import median
import hashlib, sys, json

base = Path(__file__).resolve().parents[1]
folder = base / "results/night/transfer"
reg = read(base / "wake/registration.json")
verify_hashes(reg["hashes"])
h = hashlib.sha256()
for p in ["TRANSFER.md", "transfer.mjs", "strong.mjs", "../wake/registration.json"]:
    h.update((base / "dimming" / p).read_bytes())
seeds = [
    int.from_bytes(
        hashlib.sha256(f"cyber-fruitfly/strong-1/{i}".encode()).digest()[:4], "big"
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
for k, limits in [("large", (152, 132, 138)), ("small", (52, 32, 38))]:
    g = stats[k] = {}
    for arm, label in [("base", "原始暗处"), ("both", "新传入暗处"), ("day", "新传入明处")]:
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
                temperature=25,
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
            f"| {'扩大'if k=='large'else '原箱'} | [{label}]({file}) | {a['started']} | {a['landed']} | {a['resolved']} | {a['verified']} | {a['repeatResolved']} | {a['roof']:.2f} | {a['contact']:.2f} | {a['unfinished']} | {a['fast']} | {a['medianMax']:.2f} | {a['maxImpact']:.2f} | {a['passed']}/12 |"
        )
if partial:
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
