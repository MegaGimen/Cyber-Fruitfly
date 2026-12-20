"""Independent checks of photometry, projection splits, and in-air responses."""
from pathlib import Path
from collections import Counter
from statistics import median
import math, json, sys
from validation_report import abrupt

repo = Path(__file__).resolve().parents[1]
out = repo / "results/night"


def read(p):
    return json.loads(p.read_bytes())


def save(p, s):
    if "--check" in sys.argv:
        assert s == p.read_text(), p
    else:
        p.write_text(s)


modes = dict(
    intact="四路完整",
    on="仅 Mi1 和 Tm3",
    off="仅 Tm1 和 Tm2",
    blank="无新增传入",
    rectified="正值整流",
    direct="仅直接投射",
    relay="仅中继投射",
    fast="时间减半",
    slow="时间加倍",
)
variants = [
    {},
    dict(skipOff=True),
    dict(skipOn=True),
    dict(skipOn=True, skipOff=True),
    dict(positive=True),
    dict(noRelay=True),
    dict(noDirect=True),
    dict(scale=0.5),
    dict(scale=2),
]
labels = dict(original="原控制器", **modes, disconnected="切断新增运动投射")
seeds = [40000, 40173, 40346]


def anatomy():
    d = read(out / "facets.json")
    g = read(repo / "ocelli/facets.json")
    assert d["groups"] == {k: len(v) for k, v in g["groups"].items()}
    assert (
        g["groups"]["steerMN"]
        == read(repo / "motor/projections.json")["groups"]["steerMN"]
    )
    assert set(g["cells"]) == {str(i) for v in g["groups"].values() for i in v}
    seen = {}
    for k, v in g["groups"].items():
        assert len(v) == len(set(v))
        seen[k] = Counter(g["cells"][str(i)][1] for i in v)
    assert sorted(seen["medulla"]) == ["Mi1", "Tm1", "Tm2", "Tm3"]
    assert sorted(seen["detectors"]) == ["T" + a + b for a in "45" for b in "abcd"]
    totals = {k: [0] * len(v) for k, v in g["groups"].items()}
    lines = [
        "# 复眼接收亮度变化后，翅肌输入朝哪个方向改变",
        "",
        "[试验条件](../../ocelli/COMPOUND.md) · [MaleCNS 提取表](../../ocelli/facets.json) · [亮度脉冲](facets.json) · [身体记录](facet-flights.json) · [单眼试验](ocelli.md)",
        "",
        "由四类视觉中间神经元的实测响应出发。全视野同一照度，各侧接收相同刺激。这里把亮度变化产生的电位近似作为原有运动通道以外的附加量，运动方向只由连接和传出符号产生。保留所有指定群体间的化学投射。",
        "",
        "| 类型 | 数量 | 开灯 | 关灯 | 滤波峰值 ms |",
        "|---|---:|---:|---:|---:|",
    ]
    assert d["responses"] == {
        "Mi1": [1, -0.11, 71],
        "Tm3": [1, -0.366, 53],
        "Tm1": [-0.261, 1, 56],
        "Tm2": [-0.177, 1, 43],
    }
    for k, (on, off, tau) in d["responses"].items():
        lines.append(f'| {k} | {seen["medulla"][k]:,} | {on} | {off} | {tau} |')
    lines += ["", "| 候选投射 | 细胞对 | 接触数 |", "|---|---:|---:|"]
    for k, e in g["edges"].items():
        a, b = k.split(">")
        assert len(e) % 3 == 0 and d["synapses"][k] == sum(e[2::3])
        for j in range(0, len(e), 3):
            post, pre, n = e[j : j + 3]
            assert 0 <= post < d["groups"][b] and 0 <= pre < d["groups"][a] and n > 0
            totals[b][post] += n
        lines.append(f"| {a} → {b} | {len(e)//3:,} | {sum(e[2::3]):,} |")
    for k in ("detectors", "visual", "dn", "vnc"):
        t = sorted(i for i in totals[k] if i)
        assert d["medians"][k] == t[len(t) // 2]
    counts = d["groups"]
    lines += [
        "",
        f"提取了 {counts['detectors']:,} 枚 T4 和 T5、{counts['visual']:,} 枚视觉投射、{counts['dn']} 枚候选下行、{counts['vnc']:,} 枚腹神经索内部细胞，末端是同一批 14 枚转向运动神经元。通过解剖筛选仍可能有功能上的假阳性。",
        "",
        "## 50 ms 处的附加电流",
        "",
        "以下为运动池达到饱和之前的双侧平均，尚未乘以末端增益。数值单位是本模型的加权接触量，不能解释为放电率。",
        "",
        "| 外界 | 输入 | b1 | b2 | b3 | i1 | i2 | ps1 | tp2 |",
        "|---|---|---:|---:|---:|---:|---:|---:|---:|",
    ]
    assert d["columns"] == "ms Mi1 Tm3 Tm1 Tm2 b1 b2 b3 i1 i2 ps1 tp2".split()
    assert len(d["rows"]) == 18
    rec = {}
    for x, (direction, mode) in zip(
        d["rows"], [(a, b) for a in ("off", "on") for b in modes], strict=True
    ):
        assert (x["direction"], x["mode"]) == (direction, mode)
        p = x["params"]
        assert p == variants[list(modes).index(mode)]
        h = rec[direction, mode] = x["trace"]
        assert len(h) == 51
        for j, z in enumerate(h):
            assert len(z) == 12 and z[0] == 10 * j and all(map(math.isfinite, z))
            for i, (on, off, peak) in enumerate(d["responses"].values()):
                u = z[0] / (peak * p.get("scale", 1))
                v = (on if direction == "on" else off) * u * math.exp(1 - u)
                if p.get("skipOn" if i < 2 else "skipOff"):
                    v = 0
                if p.get("positive"):
                    v = max(0, v)
                assert abs(v - z[i + 1]) < 1.1e-8
            if j == 0 or mode == "blank":
                assert not any(z[1:])
        lines.append(
            f'| {"关灯"if direction=="off"else "开灯"} | {modes[mode]} | '
            + " | ".join(f"{z:.2f}" for z in h[5][5:])
            + " |"
        )
    for s in ("on", "off"):
        for x, y, z in zip(
            rec[s, "intact"], rec[s, "direct"], rec[s, "relay"], strict=True
        ):
            assert all(
                abs(a - b - c) < 2e-8
                for a, b, c in zip(x[5:], y[5:], z[5:], strict=True)
            )
    return lines


def summary():
    d = read(out / "facet-flights.json")
    prev = read(out / "step-turns.json")
    prior = {
        q["seed"]: x
        for q, x in zip(prev["cases"], prev["rows"], strict=True)
        if q.get("prior")
    }
    assert d["columns"] == "ms peak b1 b2 b3 i1 i2 ps1 tp2 reach pitch".split()
    data = {k: [] for k in labels}
    for q, x, (seed, k) in zip(
        d["cases"], d["rows"], [(s, k) for s in seeds for k in labels], strict=True
    ):
        assert (q["seed"], q["mode"]) == (seed, k)
        if k in modes:
            assert q["options"] == variants[list(modes).index(k)]
        if k == "original":
            assert q["prior"]
        if k == "disconnected":
            assert q["cut"] == dict(compoundMotor=True)
        assert all(len(z) == 11 and all(map(math.isfinite, z)) for z in x["trace"])
        assert x["error"] < 1e-5 and min(x["cpu"], x["peakKiB"], x["elapsed"]) > 0
        assert all(z[1] == 0 for z in x["trace"] if z[0] <= 4000)
        prefix = lambda t: [z for z in t["light"] if z[0] <= 4]
        assert prefix(x) == prefix(prior[seed])
        if k in ("original", "blank", "disconnected"):
            for key in ("light", "events", "edge"):
                assert x[key] == prior[seed][key]
            assert [z[:1] + z[2:] for z in x["trace"]] == [
                z[:1] + z[2:] for z in prior[seed]["trace"]
            ]
        else:
            assert max(z[1] for z in x["trace"]) > 0.1
        v = abrupt({"edge": 4}, x)
        initial = next(z for z in x["light"] if z[0] == 4)
        yaw = initial[7]
        air = []
        for z in x["light"]:
            if z[0] <= 4:
                continue
            if z[0] > 4.15 or not z[1] or z[2]:
                break
            air.append(z)
        ahead = [z[3] * math.cos(yaw) + z[4] * math.sin(yaw) for z in air]
        v["low"] = min(ahead, default=None)
        v["maxYawDegrees"] = max(
            (abs(math.degrees(math.remainder(z[7] - yaw, math.tau))) for z in air),
            default=None,
        )
        v["seed"] = seed
        data[k].append(v)

    def md(v):
        return f"{median(v):.2f}" if v else "—"

    lines = [
        "",
        "## 第 4 秒关灯，检查原身体朝向上的速度",
        "",
        "三个开发种子均从同一距离开始，各组从头重算。只统计外界变化后 150 ms 内仍在空中时的读数。快慢是感受滤波的时间尺度。表中角度和频率是从关灯前最后一帧起的最大增量，列各组中位数。沿原航向速度过零可能包含转向的影响。",
        "",
        "| 条件 | 空中 | 原在前进 | 速度过零 | 最低前进速度 mm/s | 抬头变化 ° | 最大转角 ° | 翼频变化 % | 伸足 ms |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for k, vals in data.items():
        flying = [z for z in vals if z["active"]]
        pos = [z for z in flying if z["forward"] > 0]
        passed = sum(z["haltMS"] != None for z in pos)
        lines.append(
            f"| {labels[k]} | {len(flying)}/3 | {len(pos)} | {passed} | "
            + " | ".join(
                md([z[key] for z in flying if z[key] != None])
                for key in (
                    "low",
                    "pitchIncrease",
                    "maxYawDegrees",
                    "frequencyIncrease",
                    "delay",
                )
            )
            + " |"
        )
    lines += [
        "",
        f"全部 33 场的关灯前采样与先前独立保存的同初态一致。没有新增输入或切断运动投射后，整段身体轨迹、起落和翼肌读数也一致。计算合计 {sum(v['cpu']for v in d['rows']):.2f} CPU 秒，进程峰值 {max(v['peakKiB']for v in d['rows'])/1024:.1f} MiB。每一场均保留在[逐场读数](facet-scores.json)。",
    ]
    save(out / "facet-scores.json", json.dumps(data, indent=2) + "\n")
    return lines


if __name__ == "__main__":
    lines = anatomy() + summary()
    lines += [
        "",
        "按预先登记的条件，实测极性的四路输入没有通过。三只在关灯前均为向前飞行，关灯后均有伸足，150 ms 内没有一只沿原方向的速度过零。仅留 Mi1、Tm3 时最低前进速度的中位数变小，仍未过零。不能为了得到更强的减速就停用另外两类通路。",
        "",
        "这一计算未用兴奋或抑制的真实膜电导标定各通路。四类前级细胞的电位幅值经过各自归一，之后的符号和强度来自递质估计和接触数。T4、T5 在完整视野中还受时空相关及方向选择网络影响，单次同相照明不能确定它们的群体放电。",
    ]
    lines += ["", "复核使用 `python3 tools/facet_report.py --check`。"]
    save(out / "facets.md", "\n".join(lines) + "\n")
    print(
        "Verified four measured polarities, 18 current sweeps and 33 flight responses"
    )
