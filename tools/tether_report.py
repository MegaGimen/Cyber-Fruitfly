"""Summarise model responses in the same time windows as the measured effect sizes."""
import json, math, hashlib, sys
from pathlib import Path
from statistics import fmean
from altitude_report import base, p, read, save, close
import itertools

names = ["original"]


def one(r):
    h = r["series"]
    assert len(h) == 701 and all(
        z[0] == 4000 + 10 * i and len(z) == 16 and all(map(math.isfinite, z))
        for i, z in enumerate(h)
    )
    assert r["cpu"] > 0 and r["seconds"] > 0 and r["peakKiB"] > 0
    runs = 0
    for j in range(101, len(h)):
        if h[j][3] <= 0.25:
            runs += 1
        else:
            runs = 0
    assert r["quietMS"] == max(
        [0]
        + [
            10 * len(list(rows))
            for key, rows in itertools.groupby(h[101:], lambda z: z[3] <= 0.25)
            if key
        ]
    )
    assert min(x[3] for x in h) >= 0

    def avg(a, b, cols=(1, 2)):
        return fmean(sum(x[k] for k in cols) for x in h if a < x[0] <= b)

    still = avg(5000, 7000)
    before = avg(6500, 7000)
    during = avg(7000, 10000)
    recent = avg(9000, 10000)
    if r["off"]:
        assert max(x[6] for x in h[100:]) < 1e-6
    pause = next((z[0] for z in h[101:] if z[3] <= 0.25), None)
    return dict(
        velocity=r["velocity"],
        seed=r["seed"],
        arm=r["arm"],
        off=r["off"],
        ready=r["ready"],
        pause=pause,
        complete=r["ready"] and pause == None,
        stimFlight=r["ready"] and (pause is None or pause > 10000),
        baseline=still,
        pre=before,
        response=during - before,
        late=recent - before,
        beforeDN=avg(6500, 7000, (6,)),
        dDN=avg(9000, 10000, (6,)) - avg(6500, 7000, (6,)),
        duringHz=avg(7000, 10000, (4,)),
        duringForce=avg(7000, 10000, (5,)),
    )


def compare(by, ids):
    if not ids:
        return None
    exposure = lambda off, field: fmean(by[i, -112.5, off][field] for i in ids)
    baseline = exposure(True, "baseline") / exposure(False, "baseline") - 1
    change = 1 - exposure(True, "response") / exposure(False, "response")
    return dict(
        seeds=ids,
        baseline=baseline * 100,
        attenuation=change * 100,
        active=exposure(False, "response"),
        inactive=exposure(True, "response"),
        correct=exposure(False, "response") < 0,
        baselineCI=0.055 <= baseline <= 0.295,
        reductionCI=0.306 <= change <= 0.751,
    )


def summarize(rows, seeds, speeds):
    by = {(z["seed"], z["velocity"], z["off"]): z for z in rows}
    assert len(by) == len(rows) == len(seeds) * len(speeds) * 2
    conditions = {}
    pairs = {}
    for k in ["complete", "stimFlight"]:
        used = [s for s in seeds if by[s, -112.5, False][k] and by[s, -112.5, True][k]]
        pairs[k] = compare(by, used)
    for v in speeds:
        a = [by[i, v, False] for i in seeds]
        b = [by[i, v, True] for i in seeds]
        total = [q for q in a if q["complete"]]

        def point(q, key):
            return fmean(t[key] for t in q) if q else None

        conditions[str(v)] = dict(
            n=len(total),
            control=sum(int(x["complete"]) for x in b),
            meanDN=point(total, "dDN"),
            meanStroke=point(total, "late"),
            silent=point([x for x in b if x["complete"]], "late"),
            failures=[x["seed"] for x in a if not x["complete"]],
        )
    return dict(groups=conditions, pairs=pairs, rows=rows)


def number(x):
    return "—" if x is None else f"{x:+.4f}"


def table(s):
    text = [
        "| 视动 °/s | 保留组全窗振翅 | 断路组全窗振翅 | DNa10 改变 | 翼幅末段改变 | 断路后翼幅末段改变 |",
        "|---:|---:|---:|---:|---:|---:|",
    ]
    for speed, q in s["groups"].items():
        text.append(
            f"| {speed} | {q['n']} | {q['control']} | {number(q['meanDN'])} | {number(q['meanStroke'])} | {number(q['silent'])} |"
        )
    text += [
        "",
        "## 两个相对干预效应",
        "",
        "对照向下 112.5°/s。按原文时间窗，基线取刺激前两秒，响应取其后三秒减去前半秒。连续振翅要求安装稳定后直到刺激结束后一秒都没有低于模拟器振幅阈值的数值步。停止即列为失败，避免用停振产生的零补低均值。另报只要求振翅到刺激结束的敏感性分析。采用成对可比较的起点，区间是实蝇研究的 95% 区间。",
        "",
        "| 观察窗 | 可比配对 | 去除后基线改变 | 在 5.5–29.5% 内 | 减幅响应减弱 | 在 30.6–75.1% 内 |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for k, name in [("complete", "全窗"), ("stimFlight", "到刺激结束")]:
        q = s["pairs"][k]
        if q is None:
            text.append(f"| {name} | 0 | — | — | — | — |")
        else:
            text.append(
                f"| {name} | {len(q['seeds'])} | {q['baseline']:+.2f}% | {'是'if q['baselineCI']else '否'} | {q['attenuation']:.2f}% | {'是'if q['reductionCI']else '否'} |"
            )
    return text


def report():
    data = read(p / "altitude-tether.json")
    speeds = [112.5, 75, 37.5, 25, 12.5, 0, -12.5, -25, -37.5, -75, -112.5]
    seeds = [40000, 40173, 40346]
    h = hashlib.sha256(
        json.dumps(
            read(base / "wake/registration.json"),
            separators=(",", ":"),
            ensure_ascii=False,
        ).encode()
    )
    for k in ["TETHER.md", "tether.mjs"]:
        h.update((base / "sustained" / k).read_bytes())
    assert h.hexdigest() == data["version"]
    assert len(data["setupDigests"]) == len(set(data["setupDigests"].values())) == 3
    assert (
        data["columns"]
        == "ms left right stroke frequency force DNa10 b3 i1 i2 tonic drive flow0 flow1 extension pulses".split()
    )
    cases = [
        dict(seed=s, velocity=v, off=b, arm="original")
        for s in seeds
        for v in speeds
        for b in [False, True]
    ]
    assert cases == data["cases"] and len(cases) == 66
    starts = {}
    steady = {}
    for q, x in zip(cases, data["rows"], strict=True):
        assert all(q[k] == x[k] for k in q)
        a = q["seed"]
        key = (a, q["off"])
        assert starts.setdefault(a, x["series"][0]) == x["series"][0]
        # Identical exposure through the end of the baseline period.
        assert steady.setdefault(key, x["series"][:301]) == x["series"][:301]
    res = summarize(list(map(one, data["rows"])), seeds, speeds)
    doc = [
        "# 施加相同视动后翼拍怎样改变",
        "",
        "[事前规则](../../sustained/TETHER.md) · [66 场逐步记录](altitude-tether.json) · [逐场停止时间和计算值](tether-scores.json) · [实蝇数据](measured.md)",
        "",
        "每个开发起点从零计算到第 4 秒。从同一个保存状态分开，在 11 种视动速度下成对运行保留和撤掉 DNa10。实蝇研究使用 LED 图样，模拟使用现有运动感受阵列。在同种子和相同神经干预下，视野开始移动前全程逐步一致。翼幅列为左右翼相对摆幅之和，没有与实蝇相机的投影角度直接换算。神经活动是局部发放率代理，与实验钙信号量纲不同。末段改变取刺激最后一秒减去前半秒。每种处理的分母均为三个起点。",
        "",
        *table(res),
        "",
        "## 未维持振翅的处理",
        "",
    ]
    failures = [q for q in res["rows"] if not q["complete"]]
    doc.append(f"全部 {len(res['rows'])} 场中，{len(failures)} 场未满足全窗连续振翅。")
    for seed in seeds:
        for off in (False, True):
            group = [q for q in failures if q["seed"] == seed and q["off"] == off]
            if group:
                label = "断路" if off else "保留"
                doc += [
                    "",
                    f"- {seed} 的{label}组。各速度首次低于阈值的时刻为 "
                    + "、".join(
                        f"{v['velocity']}°/s 在 {v['pause']/1000:.2f} 秒"
                        if v["pause"]
                        else f"{v['velocity']}°/s 起始未飞"
                        for v in group
                    )
                    + "。",
                ]
    doc += [
        "",
        "第 4 秒上台，7 至 10 秒图像运动，到第 11 秒结束。全窗内满足条件的配对有限。落在文献区间内不能证明整套飞行控制已复原。实验台约束不用于自由觅食、起飞率或生存的判据。",
    ]
    save(p / "tether-scores.json", json.dumps(res, indent=2) + "\n")
    save(p / "tether.md", "\n".join(doc) + "\n")
    print("All 66 accounted for", len(failures), "incomplete", res["pairs"])


if __name__ == "__main__":
    report()
