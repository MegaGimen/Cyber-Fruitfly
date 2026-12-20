"""Grade predeclared pursuit, singing, genital opening and contact together.
Body trajectories and control outcomes never enter the online observer.
"""
from pathlib import Path
import json, sys, math, statistics

d = Path(__file__).resolve().parents[1] / "results/reproduction"


def fmt(x):
    return "—" if x is None else f"{x:.2f}"


def report():
    data = json.loads((d / "courtship.json").read_text())
    trials = data["trials"]
    assert len(data["rows"]) == len(trials) == 32
    rows = {}
    for t, z in zip(trials, data["rows"], strict=True):
        assert t["cfg"] == z["cfg"] and z["duration"] == 14
        assert len(z["history"]) == 280 and all(
            len(h) == len(data["columns"]) for h in z["history"]
        )
        for h in z["history"]:
            assert all(math.isfinite(x) for x in h)
            assert (
                abs(math.hypot(h[1] - h[5], h[2] - h[6], h[3] - h[7]) - h[9]) < 0.00005
            )
        a = (t["seed"], t["side"], t["arm"])
        assert a not in rows
        rows[a] = z
        latest = z["events"]
        for i, e in enumerate(latest):
            assert e["locked"] == (i % 2 == 0)
            if e["locked"]:
                assert (
                    e["gap"] < 0.56
                    and e["normal"] > 0.58
                    and e["open"] > 0.46
                    and e["grip"] > 0.56
                )
            assert e["sperm"] == 0
        full = bool(
            z["first"].get("near")
            and z["initial"] - z["closest"] >= 2
            and z["closing"] >= 1
            and z["together"] >= 0.01
            and z["longest"] >= 0.05
            and all(z["first"].get(k) for k in ["song", "grasp", "open", "heard"])
        )
        assert z["pass"] == full
    base = {(i, j): x for (i, j, k), x in rows.items() if k == "intact"}
    assert set(base) == {(i, j) for i in (13397, 11902, 67261, 98711) for j in [-1, 1]}
    count = sum(a["pass"] for a in base.values())
    openings = sum(a["peak"]["open"] > 0.46 for a in base.values())
    pursuit = sum(a["approach"] for a in base.values())
    assert count >= 4 and len({i for (i, j), a in base.items() if a["pass"]}) >= 2
    lines = [
        "# 同一对成虫的接近、声信号与接受",
        "",
        f"完整组 {pursuit}/8 满足接近判据，{openings}/8 出现开启，{count}/8 在同一次短窗内同时记录到接近、鸣唱、声传入、开启、前足抓握和有约束的接合。总共 32 场，均保留[逐时记录和配置](courtship.json)。[判据](../../reproduction/PROTOCOL.md)与[试验代码](../../reproduction/behavior.mjs)分开。未把这 14 秒的任何接合算作精液转移。",
        "",
        "## 左右交换",
        "",
        "雄性初始能量 89%，雌性 86%，体水均为 94%。只放置两只成虫，初速度为零。前进量取首次接近前雄性自身位移在逐步视线上的有符号投影和。即使雌蝇自己接近，雄性前进也须达到 1 mm，间距还要至少缩短 2 mm。首次开板可以早于足触。最久接合至少 50 ms，开板和抓握还要有时间重叠。",
        "",
        "| 种子 | 侧别 | 初距 mm | 前进 mm | 首次鸣唱 s | 首次开板 s | 接近 s | 抓握 s | 最久接合 s | 断开次数 | 通过 |",
        "|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|",
    ]
    for (seed, side), v in base.items():
        l = v["first"]
        lines.append(
            f"| {seed} | {side:+d} | {v['initial']:.2f} | {v['closing']:.2f} | {fmt(l.get('song'))} | {fmt(l.get('open'))} | {fmt(l.get('near'))} | {fmt(l.get('grasp'))} | {v['longest']:.2f} | {len(v['events'])//2} | {'是' if v['pass']else '否'} |"
        )
    lines += [
        "",
        "## 配对断路",
        "",
        "两个初态各有完整输入以及 12 组对照。preSP 指预先已有一份归一化性肽所在的精液，未加入储精。另两组在同一条件下去掉 SPR 或 DNp13。关掉追踪削弱选取的视觉转向投射，保留接触和化学感觉。各峰值与显示时间为两场的平均。",
        "",
        "| 干预 | 接近 | 发声秒数 | P1 峰 | 开板峰 | 伸出峰 | 抓握秒数 | 发生过接合 | 整项通过 |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    paired = [(13397, -1), (11902, 1)]
    names = dict(
        intact="完整",
        track="视觉追踪投射",
        P1="P1",
        pheromone="信息素通路",
        song="鸣唱",
        hearing="听觉",
        aSP22="aSP22",
        sexCombs="前足性梳",
        vpoDN="vpoDN",
        preSP="已有精液",
        preSPR="已有精液并关闭 SPR",
        preReject="已有精液并关闭 DNp13",
        restore="恢复完整输入",
    )
    for k, label in names.items():
        q = [rows[i, j, k] for i, j in paired]
        avg = lambda f: statistics.mean(f(x) for x in q)
        lines.append(
            f"| {label} | {sum(x['approach']for x in q)}/2 | {avg(lambda x:x['display']):.2f} | {avg(lambda x:x['peak']['P1']):.3f} | {avg(lambda x:x['peak']['open']):.3f} | {avg(lambda x:x['peak']['reject']):.3f} | {avg(lambda x:x['grasp']):.2f} | {sum(bool(x['events'])for x in q)}/2 | {sum(x['pass']for x in q)}/2 |"
        )
    for i, j in paired:
        a = rows[i, j, "intact"]
        assert a["pass"] and a["history"] == rows[i, j, "restore"]["history"]
        for k in ("P1", "song", "hearing", "aSP22", "vpoDN", "preSP"):
            assert not rows[i, j, k]["events"]
        assert not rows[i, j, "track"]["approach"]
        assert rows[i, j, "preSP"]["peak"]["reject"] > a["peak"]["reject"]
        assert rows[i, j, "preSP"]["peak"]["open"] < a["peak"]["open"]
        assert rows[i, j, "preSPR"]["events"] and rows[i, j, "preReject"]["events"]
        assert rows[i, j, "sexCombs"]["events"] and not rows[i, j, "sexCombs"]["pass"]
    lines += [
        "",
        "只有这两对相同起点能支持干预比较。关闭视觉追踪后均未满足接近要求。关闭信息素、P1、鸣唱、听觉或 aSP22 后仍可接近，但没有接合。性肽条件下两个个体后端伸出增强、开启减弱且未接合。切断 SPR 或 DNp13 后能再次接合。同一初态重建的完整输入逐点复原。",
        "",
        "切断前足性梳后，两例尽管没有可测的性梳抓握，仍短暂形成了末端接合。这保留了一个替代机制，也可能说明末端几何过宽松。完整评分包含抓握，不能用这个评分论证性梳绝对必要。P1 失活也会留下接触性前足反应。运动来自降阶的腿部和肌肉积分，声音从振翅的能量包络取得。没有模拟真实求偶歌的全部声学特征。",
        "",
        "核对使用 `python3 tools/pair_report.py --check`。",
    ]
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    s = report()
    p = d / "courtship.md"
    if "--check" in sys.argv:
        assert s == p.read_text()
    else:
        p.write_text(s)
