"""Re-score counterbalanced barrier trials with failures and reverse pairs."""
from math import isfinite, pi, sin, hypot
from pathlib import Path
from itertools import product
import json, sys
from motion_report import p, write, passed, valid, header, lines, aggregate, optics, sec

arms = ("intact", "prior", "occluded")
labels = ("完整", "原版", "遮住墙面")


def previous():
    rows = [a for a in valid("validation") if a["arm"] in arms]
    assert len(rows) == 18
    return [
        {**r, "phase": r["motion"]["phase"], "frequency": r["motion"]["frequency"]}
        for r in rows
    ]


def batch(new):
    file = "new-phases.json" if new else "counter-phase.json"
    data = json.loads((p / file).read_text())
    assert (
        data["columns"]
        == "step x y z up contact low high LPLC1slow visualMDN actualSwallowed".split()
    )
    assert data["steps"] == 640 and data["settings"] == optics
    levels = (
        [(136147, 0.48, None), (89179, 0.58, None)]
        if new
        else [(95387, 0.52, 0), (61153, 0.43, 1.5), (24953, 0.62, -1.2)]
    )
    cases = []
    for (seed, hz, phi), side in product(levels, (1, -1)):
        phases = (0, pi / 2, pi, 3 * pi / 2) if new else (phi + pi,)
        for t, arm in product(phases, arms):
            cases.append(dict(seed=seed, side=side, phase=t, frequency=hz, arm=arm))
    assert data["cases"] == cases and len(cases) == (48 if new else 18)
    for q, r in zip(cases, data["rows"], strict=True):
        assert q == {k: r[k] for k in q}
        assert r["form"] == "moving" and not r["through"]
        assert 0 <= r["contacts"] <= 640 and 0 <= r["hitTime"] <= 6.400001
        assert (r["firstBump"] is not None) == (r["hitTime"] > 0) == bool(r["contacts"])
        assert abs(100 * r["hitTime"] - round(100 * r["hitTime"])) < 1e-6
        assert (r["sip"] is not None) == (r["intake"] > 0)
        for k in (
            "crossed",
            "firstBump",
            "firstTurn",
            "cleared",
            "lips",
            "sip",
            "arrival",
        ):
            assert r[k] == None or 1 <= r[k] <= 640
        assert (r["firstTurn"] is not None) == (r["sideShift"] > 2)
        if r["firstTurn"]:
            assert r["firstTurn"] < (r["firstBump"] or 641)
        if r["sip"]:
            assert r["lips"] and r["lips"] <= r["sip"]
        h = r["history"]
        assert [t[0] for t in h] == list(range(5, 641, 5))
        assert abs(h[-1][-1] - r["intake"]) <= 0.0000051
        assert all(y[-1] >= x[-1] for x, y in zip(h, h[1:]))
        for step in h:
            assert len(step) == len(data["columns"]) and all(map(isfinite, step))
            k, x, y, z, up, touch, lo, hi, slow, back, intake = step
            target = (
                q["side"] * 4.6 * sin(2 * pi * q["frequency"] * (k / 100) + q["phase"])
            )
            assert (
                abs(lo - (target - 3.4)) < 0.000006
                and abs(hi - (target + 3.4)) < 0.000006
            )
            if touch:
                assert r["firstBump"] and r["firstBump"] <= k
            if intake > 0:
                assert r["sip"] <= k
            if x < -5.8 and k < (r["firstBump"] or 641):
                assert y * q["side"] <= r["sideShift"] + 0.000006
    return data["rows"]


def pairwise(rows):
    result = []
    for i in range(0, len(rows), 3):
        runs = rows[i : i + 3]
        a, b, c = runs
        assert tuple(x["arm"] for x in runs) == arms
        assert all(
            all(x[k] == a[k] for k in ("seed", "phase", "frequency", "side"))
            for x in runs
        )
        cutoff = min(x["firstBump"] or 641 for x in (a, c))
        diffs = []
        for u, v in zip(a["history"], c["history"], strict=True):
            assert u[0] == v[0]
            if u[0] >= cutoff:
                break
            diffs.append((u[0], abs(u[2] - v[2]), hypot(u[1] - v[1], u[2] - v[2])))
        first = next((x[0] for x in diffs if x[2] > 0.25), None)
        lateral = next((x[0] for x in diffs if x[1] > 0.25), None)

        def good(x, y):
            return bool(passed(x) and y["contacts"] and first)

        result.append(
            dict(
                seed=a["seed"],
                side=a["side"],
                phase=a["phase"],
                frequency=a["frequency"],
                starts=[x["firstBump"] for x in runs],
                hits=[round(x["hitTime"], 2) for x in runs],
                clean=[passed(x) for x in runs],
                turn=[x["sideShift"] for x in runs],
                swallowed=[x["sip"] for x in runs],
                first=first,
                firstLateral=lateral,
                peak=max((d[2] for d in diffs), default=0),
                lat=max((d[1] for d in diffs), default=0),
                better=good(a, c),
                reverse=good(c, a),
                unique=good(a, c) and not passed(b),
                priorHit=good(a, c) and bool(b["contacts"]),
            )
        )
    return result


def scores(tag, rows):
    summary = {arm: aggregate([x for x in rows if x["arm"] == arm]) for arm in arms}
    per = pairwise(rows)
    n = len(per)
    indicators = {
        k: sum(x[k] for x in per) for k in ("better", "reverse", "unique", "priorHit")
    }
    return dict(label=tag, count=n, stats=summary, counts=indicators, items=per)


def document(d):
    p = d["counts"]
    out = ["", "## " + d["label"], "", *header]
    for k, t in zip(arms, labels):
        out.append(lines(t, d["stats"][k]))
    out += [
        "",
        f"在有先于接触的位置分离且一方完整成功、另一方实际碰墙的配对中，完整组有利 {p['better']}/{d['count']}，遮挡组有利 {p['reverse']}/{d['count']}。完整组有利的配对有 {p['unique']} 个原版未达到完整成功，其中 {p['priorHit']} 个原版也有碰撞。",
        "",
        "| 初态 | 食源侧 | 相位 rad | 首次位置差 s | 最大平面差 mm | 最大侧向差 mm | 首碰 s | 触墙累计 s | 首吞 s | 成功 | 有利的一侧 |",
        "|---|---:|---:|---:|---:|---:|---|---|---|---|---|",
    ]
    for item in d["items"]:
        status = "完整" if item["better"] else "遮挡" if item["reverse"] else "—"
        three = lambda xs, fn: " / ".join(fn(v) for v in xs)
        out.append(
            f"| {item['seed']} | {item['side']:+} | {item['phase']:.3f} | {sec(item['first'])} | {item['peak']:.3f} | {item['lat']:.3f} | {three(item['starts'],sec)} | {three(item['hits'],lambda v:f'{v:.2f}')} | {three(item['swallowed'],sec)} | {three(item['clean'],lambda v:'是' if v else '否')} | {status} |"
        )
    return out


def main():
    prev = scores("已知运动相位", previous())
    if "--original" in sys.argv:
        print(json.dumps(prev["counts"]))
        return
    old = scores("原相位加 π", batch(False))
    for x, y in zip(prev["items"], old["items"], strict=True):
        assert (
            x["seed"] == y["seed"]
            and x["side"] == y["side"]
            and x["frequency"] == y["frequency"]
        )
        assert abs(y["phase"] - x["phase"] - pi) < 1e-9
    supplement = "--counter" in sys.argv
    data = [prev, old]
    if not supplement:
        new = scores("独立初态与四种相位", batch(True))
        data.append(new)
    out = [
        "# 横移障碍的配对结果",
        "",
        "[事先的条件](../../motion/PHASES.md) · [原实验](moving.md) · [反向相位 18 场](counter-phase.json) · [新相位 48 场](new-phases.json) · [逐组差异](phase-pairs.json)",
        "",
        "同一配对保持果蝇初态、果汁、气流和墙面运动一致。每次从释放开始算 6.4 秒，按 10 ms 读出接触和口器事件，50 ms 采样位置。运动相位由时钟推进。每个时刻都核对墙面中心和给定正弦轨迹。独立检验有两个新种子，每个种子做两侧、四相位和三种处理。重复条件不当成新的个体。",
        "",
        "要求全程无碰撞、无越顶，从侧面穿过墙的远侧，清出 1.5 mm 后恢复直立并实际吞咽。位置差在完整与遮挡两组中较早的首次接触之前计算，按水平面位移超过 0.25 mm 的第一个采样点计。另列侧向差以区分减速和转向。不能仅凭先减速就算绕行。",
        "",
        "表中并排的三个数依次为完整、原版、遮住墙面。破折号表示没有出现事件。首碰和首吞为实际 10 ms 事件时刻。",
    ]
    if supplement:
        out[0] = "# 只把横移墙提前半个周期"
        out[
            2
        ] = "[事前方案](../../motion/PHASES.md) · [原相位](moving.md) · [相位加 π 的全部记录](counter-phase.json) · [逐对复核](counter-pairs.json)"
    for z in data:
        out.extend(document(z))
    out += [
        "",
        "## 同一起点只改变相位",
        "",
        "| 处理 | 两相位都成功 | 仅原相位 | 仅反相位 | 都未成功 |",
        "|---|---:|---:|---:|---:|",
    ]
    for i, label in enumerate(labels):
        pairs = [
            (x["clean"][i], y["clean"][i])
            for x, y in zip(prev["items"], old["items"], strict=True)
        ]
        c = [
            pairs.count(u)
            for u in [(True, True), (True, False), (False, True), (False, False)]
        ]
        assert sum(c) == 6
        out.append("| " + label + " | " + " | ".join(map(str, c)) + " |")
    if supplement:
        out += [
            "",
            "在原相位与加 π 的同六个起点中，视觉组和遮挡组都有三次在对方碰撞时成功，出现有利结果的相位完全相反。加 π 后有一对是原版和遮挡都发生碰撞、完整组成功。这一组用于定位原因，三个种子不能当成十二个独立初态。不能从中推断在其他相位普遍有利。",
            "",
            "可在浏览器从同一个初态 95387 对照[原相位](https://megagimen.github.io/Cyber-Fruitfly/obstacle.html?seed=95387&phase=0)、[相位加 π](https://megagimen.github.io/Cyber-Fruitfly/obstacle.html?seed=95387&phase=2)与[后者遮挡](https://megagimen.github.io/Cyber-Fruitfly/obstacle.html?seed=95387&phase=2&arm=occluded)。左右键步进。",
            "",
            "复核用 `python3 tools/phase_report.py --counter --check`。其他两个种子的四种相位独立判读。",
        ]
        assert prev["counts"]["better"] == old["counts"]["reverse"] == 0
        assert prev["counts"]["reverse"] == old["counts"]["better"] == 3
        assert old["counts"]["priorHit"] == 1
        write(
            "counter-pairs.json", json.dumps(data, indent=2, ensure_ascii=False) + "\n"
        )
        write("counter.md", "\n".join(out) + "\n")
        print([d["counts"] for d in data])
        return
    a, b = [new["stats"][k] for k in ("intact", "occluded")]
    q = new["counts"]
    more = (
        "较长"
        if a["seconds"] > b["seconds"]
        else "相同"
        if a["seconds"] == b["seconds"]
        else "较短"
    )
    case = "找到至少一个配对符合事前的主动避碰例证条件。" if q["better"] else "没有找到符合事前条件的主动避碰例证。"
    out += [
        "",
        f"独立验证中，完整组累计碰墙 {a['seconds']:.2f} 秒，遮挡组 {b['seconds']:.2f} 秒，完整组的接触时间{more}。{case}同一控制器的结果受相位和初态制约。只有原版也发生碰撞的配对才能支持新增支路有额外作用的解释，少数配对不能证明视觉普遍有利。",
        "",
        "复核用 `python3 tools/phase_report.py --check`。",
    ]
    write("phase-pairs.json", json.dumps(data, indent=2, ensure_ascii=False) + "\n")
    write("phases.md", "\n".join(out) + "\n")
    print([d["counts"] for d in data])


if __name__ == "__main__":
    main()
