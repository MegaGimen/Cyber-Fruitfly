"""Validate recorded contact maps and the three successive low-light preparations."""
from pathlib import Path
from collections import defaultdict
import sys, json, math, hashlib, statistics

R = Path(__file__).resolve().parents[1]
D = R / "results/night"
N = R / "night"
read = lambda folder, key: json.loads((folder / (key + ".json")).read_text())


def put(name, text):
    path = D / name
    if "--check" in sys.argv:
        assert path.read_text() == text, name
    else:
        path.write_text(text)


def geometry():
    m = read(N, "impulse")
    prev = read(D, "impulse-endpoint")
    assert m["dt"] == 0.0005 and abs(m["massMG"] - 0.98462147) < 1e-7
    assert m["wingsMG"] == [0.008, 0.008]
    assert len(m["directions"]) == 25 and len(m["distanceMM"]) == 61
    v = []
    for role in ("train", "validation"):
        part = m[role]
        old = prev[role]
        assert part["intervals"] == 19 * part["blocks"] and part["agreement"] < 1e-5
        assert part["sha"] == old["sha"]
        with (R / "docs/recordings" / (part["source"] + ".bin")).open("rb") as f:
            assert hashlib.file_digest(f, "sha256").hexdigest() == part["sha"]
        a = [q for layer in part["values"] for q in layer]
        assert len(a) == 25 * 61 and all(
            len(q) == 5 and all(map(math.isfinite, q)) for q in a
        )
        assert all(
            q[1] >= -1e-6 and q[3] >= -1e-6 and q[4] + 1e-5 >= abs(q[2]) for q in a
        )
        v.append(a)
    metric = [
        sum(abs(x[j] - y[j]) for x, y in zip(*v)) / sum(abs(y[j]) for y in v[1])
        for j in (1, 2, 3)
    ]
    return m, prev, metric


def confirm(name, total):
    d = read(D, name)
    assert len(d["cases"]) == len(d["rows"]) == total
    z = defaultdict(list)
    for q, v in zip(d["cases"], d["rows"], strict=True):
        a = v["history"]
        labels = d["columns"]
        ev = v["events"]
        assert q["seed"] in (40000, 40173, 40346)
        assert a[0][0] > 0 and abs(a[-1][0] - q["seconds"]) < 0.101
        assert all(x[0] < y[0] for x, y in zip(a, a[1:]))
        assert all(len(x) == len(labels) and all(map(math.isfinite, x)) for x in a)
        assert v["peakKiB"] > 0 and v["elapsed"] > 0 and v["error"] < 1e-5
        assert v["started"] == len(ev)
        assert v["repeat"] <= max(0, v["started"] - 1)
        ended = [e for e in ev if e["touch"] is not None]
        assert v["landed"] == len(ended)
        assert sum(e["extension"] for e in ended) == v["leg"]
        assert sum(e["slowing"] for e in ended) == v["slowing"]
        assert sum(e["extension"] and e["slowing"] for e in ended) == v["resolved"]
        for e in ended:
            assert e["touch"] > e["start"] and e["impulse"] > 0
            assert e["slowing"] == (
                e["peakDown"] > 1 and e["impact"] < 0.9 * e["peakDown"]
            )
            assert e["extension"] == (
                e["touchReach"] > 0.025
                and e["firstReach"] is not None
                and e["firstReach"] < e["touch"]
            )
        if "contactModel" in v:
            h = v["contactModel"]
            assert h["positive"] <= h["dissipated"] + 1e-5
        z[q["mode"]].append(v)
    for mode, values in z.items():
        assert len(values) == 3 and [
            q["seed"] for q in d["cases"] if q["mode"] == mode
        ] == [40000, 40173, 40346]
    if name == "development":
        for x, y in zip(z["legacyDay"], z["day"], strict=True):
            assert x["events"] == y["events"] and x["history"] == y["history"]
    return z


def stats(a):
    obj = {
        k: sum(x[k] for x in a)
        for k in ("started", "landed", "slowing", "leg", "resolved", "repeat")
    }
    obj["number"] = len(a)
    obj["flying"] = sum(bool(x["started"]) for x in a)
    obj["peakSpeed"] = max(x["maxImpact"] for x in a)
    obj["maxClear"] = max(x["clear"] for x in a)
    obj["top"] = round(sum(x["top"] for x in a), 5)
    return obj


def row(mode, v):
    return f"| {mode} | {v['flying']}/{v['number']} | {v['started']} | {v['repeat']} | {v['landed']} | {v['leg']} | {v['slowing']} | {v['resolved']} | {v['peakSpeed']:.1f} | {v['maxClear']:.2f} | {v['top']:.2f} |"


def report():
    m, prev, metric = geometry()
    tbl = read(N, "columns")
    assert list(map(len, tbl["groups"].values())) == [1772, 1771]
    e = tbl["edges"]["L3>Tm9"]
    assert len(e) == 3353 * 3 and sum(e[2::3]) == 49158
    outputs = [
        "# 持续暗处飞行的开发记录",
        "",
        "[原始失败](README.md) · [方法与判据](../../night/PROTOCOL.md) · [解剖和生理依据](../../essay.md#940-持续黑暗起飞与着陆伸足)",
        "",
        "同一批开发种子 40000、40173、40346。每场 75 秒，25°C，无风、无食物。按实际起飞、持续净空、接地和再离地分别计数。模拟在飞行中结束时，接地次数可能小于起飞次数。下列数据不进入生存样本。",
        "",
        "## 接触估计",
        "",
        "解码已有的 0.5 ms 关节姿态片段，按 24 个水平方向和正上方的平面计算翅前缘和翅膜的椭球外缘。只取已判飞行、振幅至少 0.85 的时间块。主表使用大箱每八块中的一块，对照表使用小室全部合格块。每块 20 帧，仅对同一块内的 19 对相邻帧求差。逐块核对原始 10 ms 末帧。",
        "",
        "| 来源 | 块数 | 相邻姿态 | 翼频 Hz | 末帧坐标最大误差 |",
        "|---|---:|---:|---:|---:|",
    ]
    for role in ("train", "validation"):
        q = m[role]
        outputs.append(
            f"| {q['source']} | {q['blocks']} | {q['intervals']} | {q['referenceHz']:.2f} | {q['agreement']:.2g} |"
        )
    peak = lambda d: max(x[3] for y in d["train"]["values"] for x in y)
    outputs += [
        "",
        f"以小室表各格绝对值之和为分母，两表对应格的绝对差之和分别占法向加速度的 {metric[0]:.1%}、偏航角加速度的 {metric[1]:.1%} 和碰撞损失率的 {metric[2]:.1%}。两者均来自关节模拟，不能解释成与活体的误差。",
        "",
        f"[旧估计](impulse-endpoint.json)把末帧的力臂和整步平均速度放在一起，在翅尖转向时高估冲量。用损失功率除以平均转动动能和翼频的乘积，主表的最大比值从 {peak(prev):.2f} 降到 {peak(m):.2f}。比值不是被截断为 0 至 1 的概率。新估计使用接触点插值，要求每次碰撞转移的能量不超过对应翅的瞬时转动动能。详见[计算脚本](../../night/contact_map.py)和[力学表](../../night/impulse.json)。",
        "",
        "## 各组表现",
        "",
        "着陆前的减速与伸足必须发生在同一飞行内。表中速度是最大接地下降速度，单位 mm/s。净空和触顶单位为秒，前者为最长连续净空，后者为整组胸部触及上界的总时间。",
    ]
    names = {
        "development": "初版亮度输入",
        "uniform": "保留均匀视野下的静息输入",
        "impacts": "翅面碰撞与能量损失",
        "wind": "触角气流试验",
    }
    details = {
        "development": "legacyDay 和 legacyDark 为原有明暗组。day 与 dark 使用亮度输入。missingFlow 只去除缺失视动带来的额外升力，oldFlow 保留旧增升。duskLeg 和 illuminationGate 分别关闭暗处伸足增益与光照对启动的调制。",
        "uniform": "flat 不添加空间纹理，保留视动细胞的静息输入；horizontal、up、down 以水平和上下倾斜的轴测试触角偏转，open 去掉起飞调制，moderate 保留一半。",
        "impacts": "impulse 同时考虑接触反力和估算的损失功率，previousLoss 保留旧的双侧阻尼，energyOnly 只换损失估计。前三组和 bright 用半量起飞调制，highGate 用全量。bright 是明期。",
        "wind": "direct 使用触角回路的原始增益。moderate 和 matched 分别为电流匹配量的平方根和全量。reversed 与 lateral 改用另外两种几何轴。sensory 去掉反力，dusk 在第 4 秒关灯。各组使用相同的翅面接触表。",
    }
    names["dynamic"] = "触角信号的时间变化"
    details[
        "dynamic"
    ] = "两侧较快的传入与缓慢变化的基线相减。reduced、middle、fullCurrent 依次使用匹配倍数的 1/2、3/4 和 1 次方。shorter 缩短基线时间尺度，independent 分侧输入，noImpulse 去掉翅面反力，steady 不减去基线，dusk 在第 4 秒关灯。"
    names["wing-load"] = "翅负荷与下行神经元"
    details[
        "wing-load"
    ] = "base 去掉额外的翅部与触角投射，unit 不放大电流，natural 按独立压力台架给定量级。half、double 分别减半、加倍，driveOnly、boostOnly 各保留一组下行输入。cancelled 只留直接边，dusk 在第 4 秒关灯。组名只用来描述干预。"
    wanted = {"development": 24, "uniform": 18, "impacts": 15}
    if "--wind" in sys.argv or (D / "wind-summary.json").exists():
        wanted["wind"] = 21
    if "--dynamic" in sys.argv or (D / "dynamic-summary.json").exists():
        wanted["dynamic"] = 24
    if "--load" in sys.argv or (D / "wing-load-summary.json").exists():
        wanted["wing-load"] = 27
    for label, total in wanted.items():
        block = confirm(label, total)
        outputs += [
            "",
            f"### [{names[label]}](./{label}.json)",
            "",
            details[label].replace("；", "。"),
            "",
            "| 条件 | 有飞行 | 起飞 | 复飞 | 接地 | 伸足 | 减速 | 两项均满足 | 峰值速度 | 最长净空 | 触顶 |",
            "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
        ]
        agg = {key: stats(v) for key, v in block.items()}
        for key, summary in agg.items():
            outputs.append(row(key, summary))
        if label in ("wind", "dynamic", "wing-load"):
            put(label + "-summary.json", json.dumps(agg, indent=2) + "\n")
            changing = block["dusk"]
            active = [v["edge"] for v in changing if v["edge"]["flight"]]
            initial = [v for v in active if v["reach"] > 0.025]
            new = [v for v in active if v["reach"] <= 0.025 and v["firstAfter"] != None]
            delays = "、".join(f"{v['firstAfter']*1000:.0f}" for v in new) or "无"
            outputs += [
                "",
                f"三个固定关灯时刻有 {len(active)} 次在飞行，其中 {len(initial)} 次刺激前已经有伸足读数。其余样本的伸足阈值延迟为 {delays} ms。只把飞行且刺激前未达阈值的个体用于计算新反应。",
            ]
    outputs += [
        "",
        "前三组显示，单独降低起飞兴奋或保留视动基线都可能使部分初态不再起飞。仅看碰撞次数会误判成改善。增加暗处着陆下行电流可恢复部分伸足，仍然存在没有主动减速的接地。所有工程替代机制均须同时考察正常起飞和触地条件。",
        "",
        "复核本页用 `python3 tools/dusk_report.py --check`。",
    ]
    put("preliminary.md", "\n".join(outputs) + "\n")
    print("Audited", sum(wanted.values()), "darkness and illumination contrasts")


if __name__ == "__main__":
    report()
