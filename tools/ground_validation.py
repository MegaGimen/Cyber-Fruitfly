"""Second prospective set. Read the old cycle scorer without pooling cohorts."""
from pathlib import Path
from statistics import median
import json, hashlib, sys, math
from validation_report import (
    read,
    write,
    verify_hashes,
    score,
    summary,
    classify,
    old,
    new,
    edgeLabels,
    traceLabels,
    change_notes,
    table,
    names,
    blocks,
)

root = Path(__file__).resolve().parents[1]
reg = read(root / "wake/registration.json")
path = root / "results/night" / reg["tag"]
sources = dict(names, noGround="撤掉近地力")
cuts = dict(blocks, noGround="noGroundFlow")
plan = [
    "room",
    "day",
    "dark",
    "noGround",
    "noCoupling",
    "noArista",
    "noLanding",
    "noGate",
    "noLight",
    "noFlow",
    "transition",
]


def validate(key, doc):
    assert doc["tag"] == reg["tag"] and doc["group"] == key
    assert doc["hashes"] == reg["hashes"]
    assert doc["edgeLabels"] == edgeLabels and doc["monitorLabels"] == traceLabels
    assert len(doc["cases"]) == len(doc["rows"]) == 12
    base = old if key == "room" else reg["seeds"]
    records = []
    for q, x, (seed, gust) in zip(
        doc["cases"], doc["rows"], [(v, g) for v in base for g in range(2)], strict=True
    ):
        cfg = dict(
            seed=seed,
            gust=gust,
            temperature=25,
            energy=0.49,
            water=0.94,
            params=reg["parameters"],
            light=0,
            seconds=150,
        )
        cfg.update(reg["methods"][key])
        assert q == cfg
        assert q.get("cut", {}) == ({cuts[key]: True} if key in cuts else {})
        assert q["light"] == int(key in ("room", "day")) and q.get("edge") == (
            4 if key == "transition" else None
        )
        result = score(q, x)
        f = x["force"]
        assert abs(f["returnedNJ"] - f["lostNJ"] - f["workNJ"]) < 0.0001
        assert 0 <= f["wake"] <= 1 and f["maxExtra"] >= 0
        assert math.isclose(f["wing"], -0.037) and math.isclose(f["body"], 0.097)
        if key == "noGround":
            assert f["workNJ"] == f["maxExtra"] == f["seconds"] == 0
        result.update(
            saturations=f["saturations"], peakForce=f["maxExtra"], energy=f["workNJ"]
        )
        records.append(result)
    return dict(rows=records, summary=summary(records))


def peak(g):
    a = [x["maxImpact"] for x in g["rows"] if x["landed"]]
    return median(a) if a else None


def describe(v):
    x = v["summary"]
    return f"{x['resolved']}/{x['landed']}" if x["landed"] else "无接地"


def share(v):
    x = v["summary"]
    return x["resolved"] / x["landed"] if x["landed"] else None


def low(v):
    x = peak(v)
    return f"{x:.2f}" if x != None else "—"


def main():
    assert reg["name"] == "cyber-fly-ground-effect-v1"
    extract = lambda n: int.from_bytes(
        hashlib.sha256((reg["name"] + "/" + str(n)).encode()).digest()[:4], "big"
    )
    assert reg["seeds"] == [extract(i) for i in range(1, 7)] and not set(
        reg["seeds"]
    ) & set(old + new + [40000, 40173, 40346])
    assert reg["parameters"] == dict(field={}, neural=dict(multiplier=0.5))
    assert reg["daySeeds"] == old and set(reg["methods"]) == set(plan)
    verify_hashes(reg["hashes"])
    groups = {}
    for arm in plan:
        f = path / (arm + ".json")
        data = read(f) if f.exists() else None
        if not data or len(data["rows"]) != 12:
            assert "--complete" not in sys.argv, arm
            continue
        groups[arm] = validate(arm, data)
    if "--partial" in sys.argv:
        for arm, g in groups.items():
            print(arm, g["summary"])
        return
    assert all(k in groups for k in plan[:3])
    done = len(groups) == len(plan)
    gates = classify(groups)
    normal = groups["dark"]
    if "noCoupling" in groups:
        other = groups["noCoupling"]
        gates["contribution"] = bool(
            share(normal) != None
            and share(other) != None
            and share(normal) > share(other)
            and peak(normal) < peak(other)
        )
    ok = done and all(gates.values())
    out = [
        "# 新初态下的近地气动力与着陆",
        "",
        "[条件和判据](../../../wake/VALIDATION.md) · [冻结清单](../../../wake/registration.json) · [开发组](../floor.md) · [第一轮的反例](../round1/) · [逐场复核](summary.json)",
        "",
        f"第二轮已有 {len(groups)}/{len(plan)} 组完成复核。"
        + ("短时判据全部通过，长时结果要单列。" if ok else "尚不能确认全部通过。"),
        "",
        "每组 12 场，6 个独立种子各两种风况。明期回归仍用旧种子和 75 秒。其余组为 150 秒。新记录不与开发组和第一轮合并。前一轮的 46/64 仍计为未达标。",
        "",
        "| 条件 | 起飞 | 复飞 | 接地 | 伸足 | 同时减速 | 末段独立读数 | 两项后复飞 | 完整循环场次 | 最大末速中位数 mm/s |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for k, g in groups.items():
        x = g["summary"]
        out.append(
            f"| [{sources[k]}]({k}.json) | {x['started']} | {x['repeat']} | {x['landed']} | {x['leg']} | {x['resolved']} | {x['verified']} | {x['repeatResolved']} | {x['passed']}/12 | {low(g)} |"
        )
    out += [
        "",
        "每次实际接地都在分母中。伸足先于接地且最终下降速度小于此前峰值九成，才算同时满足。末段独立读数只检查此前 600 ms 的 100 ms 采样。两项后复飞还需有 80 ms 地面承重并离地，完整循环另要求五秒净空与独立采样核对。最大末速中位数按每场最大下降接地速度计算，没有落地的场次不提供该数值。",
        "",
        "## 预先规定的条件",
        "",
    ]
    for k, label in {
        "dayCycles": "明室完整循环至少 9/12",
        "darkLess": "暗处起飞非零且比明处少",
        "darkJoint": "暗处至少五次接地，其中至少 80% 兼有减速和伸足",
        "darkRepeat": "兼有减速和伸足之后完成承重及复飞",
        "contribution": "保留气流维持调制时完整接地占比更高且单场最高接地速度中位数更低",
    }.items():
        out.append(
            "- "
            + label
            + "，"
            + ({True: "达到", False: "未达到", None: "待复核"}[gates.get(k)])
            + "。"
        )
    if "noGround" in groups:
        noc = groups["noGround"]
        out += [
            "",
            f"暗处完整组为 {describe(normal)}，仅去掉近地压力为 {describe(noc)}。该差异同时包括被动变化和因此改变的后续运动。",
        ]
    if "noCoupling" in groups:
        noc = groups["noCoupling"]
        out += [
            "",
            f"单独去掉气流维持调制为 {describe(noc)}。同一身体、相同起点有助于区分传入调制和被动力学。数据只涉及这套模型，不能证明活体拥有同一条功能链。",
        ]
    out += [
        "",
        "## 接触、未完成飞行与计算量",
        "",
        "| 条件 | 触边 s | 触顶 s | 结束在空中 | 末次未复飞 | 实际有接地的场次 | 最高末速 mm/s | CPU 秒 | 有效用时 s | 峰值 MiB |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for k, g in groups.items():
        x = g["summary"]
        out.append(
            f"| {sources[k]} | {x['contact']:.2f} | {x['top']:.2f} | {x['unfinished']} | {x['noReturn']} | {sum(r['landed']>0 for r in g['rows'])} | {x['maxImpact']:.2f} | {x['cpu']:.1f} | {x['elapsed']:.1f} | {x['peakKiB']/1024:.1f} |"
        )
    out += ["", "按躯体接触计触边和触顶，翼面受力单列在每场原记录里。结束时仍在空中的不能当作完成着陆。末次未复飞包含观察窗结束前不久才落下的情况。", ""]
    for k in plan[:3]:
        out += ["### " + sources[k], "", *table(groups[k]["rows"]), ""]
    if "transition" in groups:
        out += change_notes(groups["transition"])
    out += [
        "",
        "复核用 `python3 tools/ground_validation.py --check`。加 `--complete` 要求 132 场全在。",
    ]
    write(path / "README.md", "\n".join(out) + "\n")
    write(
        path / "summary.json",
        json.dumps(
            {"complete": done, "passed": ok, "gates": gates, "groups": groups},
            indent=2,
            ensure_ascii=False,
        )
        + "\n",
    )
    print("Second series", len(groups), gates, "all", ok)


if __name__ == "__main__":
    main()
