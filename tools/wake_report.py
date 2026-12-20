"""Check aerodynamic response, frame equivalence, and complete trial counts."""
from pathlib import Path
import json, sys, math, hashlib
from validation_report import score, summary

root = Path(__file__).resolve().parents[1]
where = root / "results/night"
read = lambda name: json.loads((where / (name + ".json")).read_bytes())


def put(name, text):
    if "--check" in sys.argv:
        assert (where / name).read_text() == text, name
    else:
        (where / name).write_text(text)


def expected(seed, gust, light):
    if seed == 30493:
        q = read("round1/" + ("day" if light else "dark"))
        return next(
            v
            for a, v in zip(q["cases"], q["rows"], strict=True)
            if a["seed"] == seed and a["gust"] == gust
        )
    q = read("impacts" if light else "opponent")
    mode = "bright" if light else "convex"
    return next(
        v
        for a, v in zip(q["cases"], q["rows"], strict=True)
        if a["seed"] == seed and a["mode"] == mode
    )


radii = json.loads((root / "wake/geometry.json").read_text())


def audit():
    points = read("floor-response")
    assert len(points) == 210
    for k in points:
        assert k["height"] >= 0.48 and k["beat"] > 0 and 0 <= k["wake"] <= 1
        if k["height"] >= 2.4:
            assert abs(k["total"] - 1) < 1e-8 and abs(k["wing"] - 1) < 1e-8
        if (
            k["height"] == 0.48
            and k["beat"] == 108
            and k["condition"] in ("base", "secondary")
        ):
            p = radii["reference" if k["condition"] == "base" else "secondary"]
            assert (
                abs(k["total"] - p["total"]) < 1e-5
                and abs(k["wing"] - p["wing"]) < 1e-5
            )
    return points


order = [
    (seed, g, l)
    for seed in (40000, 40173, 40346, 30493)
    for g in ((0, 1) if seed == 30493 else (0,))
    for l in (0, 1)
]
modes = {
    "first": ["none", "floor"],
    "control": ["wings", "body", "separate"],
    "sensitivity": ["slower", "broad", "alternate"],
    "flow": ["local", "weak", "adapted", "reversed", "open"],
}


def group(gname, base):
    d = read("perturbation" if gname == "flow" else "floor-" + gname)
    rows = {}
    design = [
        (seed, g, light, k)
        for seed, g, light in order
        for k in modes[gname]
        if gname != "flow" or light == 0
    ]
    assert design == [(q["seed"], q["gust"], q["light"], q["mode"]) for q in d["cases"]]
    for q, x in zip(d["cases"], d["rows"], strict=True):
        key = q["seed"], q["gust"], q["light"]
        tag = q["mode"]
        assert q["seconds"] == (150 if key[0] == 30493 else 75)
        rec = score(q, x)
        assert 0 <= x["peak"] <= 38.000001 and x["maxImpact"] >= 0
        if tag == "none":
            ref = expected(*key)
            assert x["events"] == ref["events"]
            if "trace" in ref:
                assert x["trace"] == ref["trace"]
        if gname != "flow":
            f = x["force"]
            assert f["seconds"] >= 0 and f["maxExtra"] >= 0
            assert abs(f["workNJ"] - f["returnedNJ"] + f["lostNJ"]) < 0.00001
            assert len(x["passes"]) == x["landed"]
            for e, h in zip(
                (e for e in x["events"] if e["touch"] != None), x["passes"], strict=True
            ):
                assert (
                    e["touch"] == h["touch"]
                    and h["wing"] >= 0
                    and h["maxBody"] >= h["body"] >= 0
                )
                if tag in ("wings", "none"):
                    assert h["impulse"] == 0 and h["body"] == 0
            if tag == "floor":
                base[key] = x
            rec.update(
                peakPressure=f["maxExtra"],
                workNJ=f["workNJ"],
                bounds=f["saturations"],
                forceWhileDescending=sum(y["againstWeight"] > 0 for y in x["passes"]),
            )
        else:
            if tag == "open":
                for k in ("events", "trace", "contactModel"):
                    assert x[k] == base[key][k]
                assert x["peakPerturbation"] == 0
            rec.update(peakUpward=x["peakPerturbation"])
        rows[key + (tag,)] = rec
    return rows


def present(z):
    return f"{z['started']} | {z['landed']} | {z['resolved']} | {z['verified']} | {z['repeatResolved']} | {z['passed']} | {z['maxImpact']:.2f} | {z['contact']:.2f} | {z['top']:.2f}"


def main():
    audit()
    base = {}
    allrows = {}
    agg = {}
    jobs = ["first"]
    if (
        "--control" in sys.argv
        or "--all" in sys.argv
        or (where / "floor-control-summary.json").exists()
    ):
        jobs.append("control")
    if (
        "--sensitivity" in sys.argv
        or "--all" in sys.argv
        or (where / "floor-sensitivity-summary.json").exists()
    ):
        jobs.append("sensitivity")
    if (
        "--flow" in sys.argv
        or "--all" in sys.argv
        or (where / "floor-flow-summary.json").exists()
    ):
        jobs.append("flow")
    for key in jobs:
        out = group(key, base)
        allrows.update(out)
        v = {mode: {} for mode in modes[key]}
        for mode in v:
            for light in [0] if key == "flow" else [0, 1]:
                sub = [q for k, q in out.items() if k[-1] == mode and k[2] == light]
                assert len(sub) == 5
                v[mode][light] = summary(sub)
        agg.update(v)
        put("floor-" + key + "-summary.json", json.dumps(v, indent=2) + "\n")
    a = agg["none"][0]
    b = agg["floor"][0]
    lines = [
        "# 近地流动的影响",
        "",
        "[估计方法](../../wake/PROTOCOL.md) · [静态和瞬态台架](floor-response.json) · [同控制器配对](floor-first.json) · [几何与文献值](../../wake/geometry.json)",
        "",
        f"机翼流体椭球到关节的最远距离为 {radii['effectiveMM']:.4f} mm。用两份数值流体研究中的端点限定相对力。中间距离、时间和气流传入都是外推。五种条件包含三个 75 秒开发场景和已知一次减速失败的 30493 两种 150 秒风况，共四个独立初态。对照组的每次起落与之前相同，明暗两种光照都测。高度不进入神经，模型没有写入目标位置或落地时刻。",
        "",
        f"暗处不计算近地力时，{a['landed']} 次接地有 {a['resolved']} 次同段伸足并减速。加入主要估计后为 {b['resolved']}/{b['landed']}。原来三个种子和之后两场也要分别看。身体受压直接产生的减速是被动过程。单看速度下降不代表有主动刹车，更不能据此声称已复现活体的所有动力学。",
        "",
        "## 各种物理条件",
        "",
        "| 估计 | 光照 | 起飞 | 接地 | 两项齐 | 末段通过 | 两项后复飞 | 完整循环场次 | 最大末速 mm/s | 触边 s | 触顶 s |",
        "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for mode, lamp in agg.items():
        for light, stats in lamp.items():
            lines.append(f"| {mode} | {'明'if light else '暗'} | {present(stats)} |")
    lines += [
        "",
        "none、floor 分别为不计近地效应和第一份文献的主要估计。两项齐指足端在接触前伸展，并且接地向下速度小于同次飞行之前最大下降速度的九成。末段通过另查最后 600 ms 的 100 ms 采样。完整循环还要求五秒净空并在实际承重后复飞。触顶、触边按身体接触统计。",
        "",
    ]
    if "control" in jobs:
        lines += [
            "[组成对照](floor-control.json)中，wings 仅改变翅力，body 仅加入身体压力，separate 保留完整近地作用但切断上一轮新增的触角维持调制。",
            "",
        ]
    if "sensitivity" in jobs:
        lines += [
            "[敏感性组](floor-sensitivity.json)中，slower 用较慢的压力建立时程，broad 用有限圆盘的衰减近似，alternate 用另一份研究中的端点。",
            "",
        ]
    if "flow" in jobs:
        lines += [
            "[触角局部气流](perturbation.json)中，local 采用等效圆盘估计，weak 用一半，adapted 撤去低频基线，reversed 反转方向，open 取消该扰动。open 全部采样和事件均与 floor 一致。这是受其他昆虫启发的气流假设。",
            "",
        ]
    lines += [
        "## 主要估计的每一场",
        "",
        "| 种子 | 风 | 光照 | 处理 | 接地 | 伸足并减速 | 完成再次起飞 | 净空最长 s | 峰值末速 mm/s | 最大附加力 μN |",
        "|---|---:|---|---|---:|---:|---:|---:|---:|---:|",
    ]
    for seed, g, l in order:
        for k in ("none", "floor"):
            x = allrows[seed, g, l, k]
            lines.append(
                f"| {seed} | {g} | {'明' if l else '暗'} | {k} | {x['landed']} | {x['resolved']} | {x['repeatResolved']} | {x['clear']:.2f} | {x['maxImpact']:.2f} | {x['peakPressure']:.3f} |"
            )
    lines += [
        "",
        "风 0 为静风，风 1 为微风带阵风。每行使用同一参数独立释放。不能按一次着陆的快慢挑选每只个体的版本。",
        "",
        "复核用 `python3 tools/wake_report.py --all --check`。",
    ]
    put("floor.md", "\n".join(lines) + "\n")
    print("Verified", len(allrows), "independent executions, groups", jobs)


if __name__ == "__main__":
    main()
