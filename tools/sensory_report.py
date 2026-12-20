"""Audit the two mechanosensory alternatives and matched slow-air trial."""
from dusk_report import D, confirm, stats, row, put, read
import sys, json
from statistics import median
from math import isclose


def check():
    root = confirm("root-strain", 27)
    pressure = confirm("wing-load", 27)
    modes = confirm("opponent", 24)
    for seed in range(3):
        baseline = pressure["base"][seed]
        for arm in (root["noStrain"], root["blocked"], modes["constant"]):
            for key in ("history", "events", "contactModel", "spikes"):
                assert baseline[key] == arm[seed][key], key
            assert arm[seed]["excursion"] == dict(peak=1, integral=0)
    for k, group in root.items():
        for f in group:
            v = f["excursion"]
            assert 1 <= v["peak"] <= 1.22 and v["integral"] >= 0
            if k not in ("blocked", "noStrain"):
                assert v["integral"] > 0
    for group in modes.values():
        assert all(v["excursion"] == dict(peak=1, integral=0) for v in group)
    return root, modes


def adverse(modes):
    raw = read(D, "adverse")
    base = read(D, "incident")
    for key in ("revision", "id", "at", "end"):
        assert raw[key] == base[key]
    assert [q["mode"] for q in raw["cases"]] == list(modes)
    start = read(D, "../cohort/1-01-normal")["trace"][raw["at"] // 300]
    result = {}
    for row, case in zip(raw["rows"], raw["cases"], strict=True):
        a = row["mode"]
        assert a == case["mode"] and row["params"] == case["params"]
        assert row["final"]["second"] == raw["end"] and row["final"]["light"] == 0
        ev = [v["measured"] for v in row["events"]]
        pre = [v["pre"] for v in row["events"]]
        final = row["final"]["flies"][0]
        for k, amount in [
            ("sustained", row["starts"]),
            ("landings", len(ev)),
            ("legs", sum(x["extension"] for x in ev)),
            ("slowing", sum(x["slowing"] for x in ev)),
            ("resolved", sum(x["slowing"] * x["extension"] for x in ev)),
        ]:
            assert final["motor"][k] - start["flies"][0]["motor"][k] == amount
        if row["ongoing"]:
            pre.append(row["ongoing"])
        assert len(pre) == row["starts"]
        for q, e in zip(pre, ev):
            assert abs(q["start"] - e["start"]) < 1e-6 and e["touch"] > q["confirm"]
            assert q["drive"] >= e["actuatorPulses"]
            assert e["extension"] == bool(
                e["firstReach"]
                and e["touchReach"] > 0.025
                and e["firstReach"] < e["touch"]
            )
            assert e["slowing"] == (
                e["peakDown"] > 1 and e["impact"] < 0.9 * e["peakDown"]
            )
            assert e["impulse"] > 0
        assert 0 <= row["seconds"]["awake"] <= 300.0001 and row["cpu"] > 0
        result[a] = dict(
            started=len(pre),
            landed=len(ev),
            leg=sum(x["extension"] for x in ev),
            resolved=sum(x["extension"] * x["slowing"] for x in ev),
            short=sum(x["touch"] - x["start"] <= 0.100001 for x in ev),
            top=sum(x["ceilingSubsteps"] > 0 for x in ev),
            maxSpeed=max((x["impact"] for x in ev), default=None),
            peak=max((x["high"] for x in pre), default=0),
            near=sum(x["border"] < 3 for x in pre),
            longest=max((x["touch"] - x["start"] for x in ev), default=0),
            awake=row["seconds"]["awake"],
            ongoing=bool(row["ongoing"]),
            air=row["seconds"]["air"],
        )
    return result


def main():
    roots, modes = check()
    combined = {}
    out = [
        "# 翼根负荷和触角读数的两种反馈",
        "",
        "[事前诊断方案](../../night/PROTOCOL.md) · [旧版结果](preliminary.md) · [触角受力的方向和量级](currents.json) · [翼部感受器](../../essay.md#944-翅负荷和飞行动力能否耦合)",
        "",
        "三个开发初态各运行 75 秒。每次都用同一小室、25°C、无风。除了 light 有明暗对照中的明期照明，其余组都没有视野对比。读数不进入原始生存分母。速度为接地时最大下降速度，单位 mm/s。净空、触顶为秒。",
    ]
    for key, group, title, details in [
        (
            "root-strain",
            roots,
            "通过翼根负荷调节拍幅",
            "noStrain 关闭翼根负荷补偿，feedback 用 25 ms 滤波，fast 和 slow 分别用 10、50 ms，weak 增益减半。relay 同时启用已测符号的负荷至动力神经元支路。constant 去掉照度对负荷反射的调制，light 为其明处对照。blocked 仍接入感受器，只阻断拍幅响应。",
        ),
        (
            "opponent",
            modes,
            "通过触角调节振翅的维持",
            "matched 以独立台架的输入幅值比估算附加信号，partial、moderate 依次用该比值的 3/4、1/2 次方，convex 仅将附加驱动减半。adapted 减去慢适应的背景，both 和 independent 将通向 DNa10 的另一路增益改成全量和单位量。constant 关闭新的维持调制。保留各组完整接触、能量支出和感受器输出。",
        ),
    ]:
        out += [
            "",
            f"## [{title}]({key}.json)",
            "",
            details,
            "",
            "| 条件 | 有飞行 | 起飞 | 复飞 | 接地 | 伸足 | 减速 | 同时满足 | 峰值速度 | 最长净空 | 触顶 |",
            "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
        ]
        combined[key] = {k: stats(v) for k, v in group.items()}
        for k, v in combined[key].items():
            out.append(row(k, v))
    out += [
        "",
        "每个初态分别核对基线、接入感受器后阻断补偿、关闭触角对维持支路的调制，三种情况下每个采样、逐次起落、撞翅能量和放电脉冲都与原负荷试验的 base 组相同。直接提高铰链拍幅并未普遍改善着陆。触角输入出现了改善，也有未减速接地。不能用前面一次飞行的伸足与下一次飞行的减速拼成一次完整着陆。",
    ]
    if "--adverse" in sys.argv or (D / "adverse-summary.json").exists():
        a = adverse(modes)
        put("adverse-summary.json", json.dumps(a, indent=2) + "\n")
        out += [
            "",
            "## [从原始异常状态继续五分钟](adverse.json)",
            "",
            "同一原始 1-01 个体的第 15 小时 20 分至 25 分。原版和旧干预见[逐次核对](incident.md)。本表均从同一检查点起算，首次起飞后不复位。短段指从离地起算 100 ms 内落下。触顶只统计已落地事件中发生躯体触顶的段数。末尾仍在飞行的个体只进入起飞分母。表中无支撑只计已经过确认的振翅时间。",
            "",
            "| 条件 | 起飞 | 靠墙离地 | 接地 | 短段 | 触顶 | 伸足 | 伸足且减速 | 最大接地速度 mm/s | 无支撑 s | 最长完整段 s |",
            "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
        ]
        for k, v in a.items():
            speed = "—" if v["maxSpeed"] is None else f"{v['maxSpeed']:.2f}"
            out.append(
                f"| {k} | {v['started']} | {v['near']} | {v['landed']} | {v['short']} | {v['top']} | {v['leg']} | {v['resolved']} | {speed} | {v['air']:.2f} | {v['longest']:.2f} |"
            )
        out += [
            "",
            "各行是同一只动物在不同干预下可能出现的轨迹。空中运动已和原始个体分离，不能当作给原始事件逐一补上了伸足。观察器的下降速度峰值覆盖整个起落段。单有该读数不能证明具体神经回路或排除力学的被动作用。",
        ]
    out += ["", "本页复核用 `python3 tools/sensory_report.py --check`。"]
    put("sensory-summary.json", json.dumps(combined, indent=2) + "\n")
    put("sensory.md", "\n".join(out) + "\n")
    print(
        "Checked signed sensory input, total contacts and paired interventions over 51 conditions"
    )


if __name__ == "__main__":
    main()
