"""Rebuild the public reports from the full sets of release, electrophysiology
and edge data. This file is not imported by a controller."""
from pathlib import Path
from statistics import mean, median
from collections import Counter, defaultdict
import sys, json

base = Path(__file__).resolve().parents[1] / "results/unified"
folder = base / "central"


def get(k):
    return json.loads((folder / (k + ".json")).read_text())


def save(name, s):
    p = folder / (name + ".md")
    body = s.strip() + "\n"
    if "--check" in sys.argv:
        assert p.read_text() == body
    else:
        p.write_text(body)


def row(*items):
    return "| " + " | ".join(map(str, items)) + " |"


def section(data):
    return "\n".join(data)


def report():
    current = get("current")
    refs = get("sources")
    assert len(current["rows"]) == len(refs) == 13
    matches = sum(r["matches"] for r in current["rows"])
    crows = []
    err = 0
    for r in current["rows"]:
        source = next(t for t in refs if t["key"] == r["key"])
        for a, b in zip(r["actors"], source["actors"], strict=True):
            assert a["index"] == b["j"] and len(b["signals"]) == 450
            assert len(a["cells"]) == 148 and all(
                x["type"].startswith("pC1_") for x in a["cells"]
            )
            assert a["fired"] == a["counts"]["pC1cluster"] == 0
            err = max(err, a["error"])
            crows.append(
                row(
                    r["key"],
                    1 + a["index"],
                    a["targets"],
                    len(a["sources"]),
                    f'{a["high"]:.3f}',
                    f'{a["low"]:.3f}',
                    a["fired"],
                    f'{a["p1"]:.3f}',
                    f'{a["song"]/100:.2f}',
                )
            )
    assert len(crows) == 20 and matches == 270
    comp = get("comparison")
    assert len(comp) == 60 and all(
        v["storage"]["direct"] == v["storage"]["restore"] and len(v["storage"]) == 22
        for v in comp
    )
    wiring = get("wiring")
    assert wiring["external"] + sum(j[-1] for j in wiring["inside"]) == wiring["all"]
    checks = get("behavior")
    assert len(checks) == 96
    for q in checks:
        if q["arm"] in ("base", "restore"):
            other = next(
                a
                for a in checks
                if a["seed"] == q["seed"]
                and a["id"] == q["id"]
                and a["arm"] == ("original" if q["arm"] == "base" else "all")
            )
            assert dict(q, arm=other["arm"]) == other
    paired = []
    for tag, desc in [
        ("scentMM", "双雄"),
        ("scentBare", "双雄去 cVA"),
        ("scentMF", "雌雄"),
        ("scentAdded", "雌雄加 cVA"),
    ]:
        arms = ["original", "all", "noE", "noPipe", "suppress", "pairLater"]
        z = {
            k: [
                a["sing"] / 100
                for q in checks
                if q["arm"] == k and q["id"] == tag
                for a in q["actors"]
            ]
            for k in arms
        }
        paired.append(row(desc, len(z["all"]), *[f"{mean(z[k]):.3f}" for k in arms]))
    r = comp[0]
    assert r["key"] == "scentMM" and r["actor"] == 0
    hit = r["hit"]
    roles = []
    for tag in [
        "base",
        "direct",
        "odor",
        "postOnly",
        "noL",
        "noVP",
        "noPN",
        "noPipe",
        "restore",
    ]:
        a = r["storage"][tag]
        roles.append(
            row(
                tag,
                f'{a["c"]:.4f}',
                f'{a["z"]:.4f}',
                *[f"{x:.2f}" for x in a["positive"] + a["negative"]],
            )
        )
    save(
        "CURRENT",
        f"""
# 求偶信号在什么地方出现

[总表](README.md) · [事先条件](../../../unified/central-plan.md) · [电位观测](current.json) · [逐帧输入](sources.json) · [原图接触](wiring.json)

复眼版先用真实 Or47b 和 VA1v_adPN 放电激活局部化学投射，再与视觉、酪胺、饱足等信号整合。表中局部 P1 峰值为这一群体近似的内部量。发放列只记录递归图中名称以 pC1_ 开头的 148 颗。8 颗 pC1x 分开[登记](../thirst/ACTIVITY.md)。鸣唱时长按翅部求偶肌肉激活超过 0.2 的帧累计，同一动作对神经输入没有直接命令权。

## 初始 4.5 秒内的信号

在既有复眼版轨迹中插入只读脉冲记录。每帧以 0.1 ms 步长按实际递质系数、压低量、胞体负荷及 1.8 ms 传导延迟，独立重建兴奋与抑制贡献。共 {current["sources"]:,} 颗可能来源，{current["wires"]:,} 对连接，{current["contacts"]:,} 个解剖接触。电位为相对模型静息值 −52 mV 的差，阈值为 +7 mV。与原积分器逐帧比较的最大误差 {err:.2e} mV。另在 {matches} 个个体时点与网页轨迹核对。除前三组外还包括双雄、雌雄及化学处理，不能把重复刺激当成新的随机个体。

| 条件 | 个体 | 收到事件的细胞 | 实际上游数 | 峰值 mV | 谷值 mV | 发放数 | 局部 P1 峰值 | 鸣唱 s |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
{section(crows)}

## 所有上游放电一起接入会怎样

[雄性连接图](https://doi.org/10.1016/j.cell.2026.08.015)提示 cVA 有多条传入。按原程序取 11 颗 pC1_1a 与 pC1_2a、7 颗 DNp13 和 AVLP718m、2 颗 pIP10。在这 20 颗之外找到 {wiring["count"]:,} 个上游，其中 {wiring["external"]:,} 个解剖接触进入这 20 颗细胞，内部另有 {wiring["all"]-wiring["external"]:,} 个。保留原有层间投射，排除外部求和中重复的内部输入。试验没有重建局部三层以外的全部回返连接。三层活动使用非负释放，另有不截断电位的对照。

原来的 8 颗 VA1v_adPN 使用 3 秒感受器校准中的 {r["rate"]:.4f} Hz 作为单细胞参考频率，55 ms 低通。试验也把这些参数应用到其余上游，作为可否推广的检验。各神经元对仍用原始接触数和递质系数。没有按性别、先前动作、体水或结果重新配权。[逐帧重放](comparison.json)共 20 只次、三种频率标尺、22 个条件。旧版两种活动量在原参考频率下最大重放误差 {max(t["deviation"]for t in comp):.2e}，包括八位小数舍入。

示例为本来就会接收到 cVA 的双雄第一只。VA1v_adPN 共发放 {hit['VA1v_adPN']} 次，DA1_lPN 为 {hit['DA1_lPN']} 次，LH007m 为 {hit['LH007m']} 次，LH008m 为 {hit['LH008m']} 次。表中前两项为 4.5 秒活动积分。后六项是三层新增或原有直接输入的时间积分，单位为按参考频率换算的有符号接触数乘秒。这里不重新运动。

| 投射 | 化学驱动 | pIP10 局部输出 | pC1 正 | 中继正 | pIP10 正 | pC1 负 | 中继负 | pIP10 负 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
{section(roles)}

base 为原 8 颗。direct 允许全部外部来源。odor 限定嗅觉相关类群。postOnly 排除第一层新增输入。noL 移去 LH007m、LH008m。noVP 和 noPN 分别移去 VA1v_vPN 和 VA1v_adPN。noPipe 仅断开 LH007m 到 pIP10。restore 为恢复。

## 会移动的动物

[全部 96 场记录](behavior.json)用三个起点、四个气味条件、八种接法。另两个起点改变了间距、朝向和种子，其余场景规则保持不变。原接法重建与全部接通后恢复在 12 组配对中分别逐步一致。每行统计每只雄性在 4.5 秒内的平均鸣唱秒数。双雄的两只成员互相影响。

| 化学条件 | 雄性只次 | 原接法 | 全部 | 去 LH008m | 断 LH007m 到 pIP10 | 仅加该抑制支路 | 两组只加在后两层 |
|---|---:|---:|---:|---:|---:|---:|---:|
{section(paired)}

[Clowney 等图 6](https://doi.org/10.1016/j.neuron.2015.07.025)给雌蝇添加 cVA 后，雄蝇 P1 对雌蝇接触的响应变弱。这里以自由相遇后的鸣唱作为行为方向核查，不能当作同一钙成像指标。把 VA1v 的换算方式原封不动推广到全部投射后，双雄和雌雄的气味对照都反向。即使去掉 LH008m，偏差仍在。这个接法不进入正式观察室。不能据此删除生物图谱中的通路或判定它们没有功能。
""",
    )


def physiology():
    raw = get("recordings")
    counts = raw["groups"]
    matched = get("matched_smooth")
    align = get("registration")
    summary = get("predictions")
    tests = summary["tests"]
    panel = get("morphology")
    labels = get("identities")
    assert align["passGeometry"] and len(align["trained"]) == 73
    assert len(panel["missing"]) == 14 and len(matched) == 31
    assert sum(raw["valid"]) == 3133 and len(tests) == 96
    n = counts["normal"]["estimates"]
    short = counts["Or67d"]["estimates"]
    at = [q for q in tests if q["base"] == 0 and q["distance"] == 0.1]
    selected = next(q for q in at if q["um"] == 8 and q["registration"] == "smooth")
    perf = []
    for v in at:
        a = v["single"]
        perf.append(
            row(
                v["registration"],
                v["um"],
                v["distinct"],
                a["predicted"],
                a["recorded"],
                a["rho"],
                a["meanAbs"],
            )
        )
    per = []
    for k, v in selected["types"].items():
        per.append(
            row(
                k,
                v["n"],
                v["unique"],
                v["allEM"],
                f'{v["averageModelType"]:.2f}',
                f'{v["averageData"]:.2f}',
                v["modelActive"],
                v["published"],
                v["corrected"],
            )
        )
    means = []
    for tag, r in [
        ("野生型全部", n["all"]),
        ("野生型原标记", n["author"]),
        ("野生型实际计数", n["count"]),
        ("Or67d 条目全部", short["all"]),
    ]:
        means.append(
            row(
                tag,
                r["n"],
                f'{r["meanHz"]:.2f}',
                *[f"{x:.2f}" for x in r["meanProfile"]],
            )
        )
    instrument = [panel["physiology"][q["record"]] for q in matched]
    volt = [q["voltageMV"] for q in instrument if q["voltageMV"] is not None]
    resist = [q["inputGohm"] for q in instrument if q["inputGohm"] is not None]
    hold = [q["holdPA"] for q in instrument if q["holdPA"] is not None]
    assert len(volt) and len(resist)
    tail = []
    phase = get("pulse")
    assert len(phase) == 168
    strong = next(q for q in get("spiking") if q["base"] == 0 and q["distance"] == 0.1)
    for v in get("spiking"):
        tail.append(
            row(
                v["base"],
                v["distance"],
                v["active"],
                f'{v["meanHz"]:.2f}',
                *[f"{x:.2f}" for x in v["profile"]],
            )
        )
    timing = get("timing")
    assert len(timing) == 904
    assert not any(q["counts"]["pC1_"] or q["counts"]["pIP10"] for q in timing)

    def group(ms, rate):
        h = [
            r
            for r in timing
            if r["spec"]["cut"] == "original"
            and r["spec"]["ms"] == ms
            and r["spec"]["hz"] == rate
        ]
        if not h:
            return
        assert len(h) == 4
        c = Counter()
        for q in h:
            for z in q["frames"]:
                if 215 <= z[0] < 265:
                    for j, x in zip(z[1::2], z[2::2]):
                        c[j] += x

        def f(k):
            ids = labels["indices"][k]
            return sum(c[j] for j in ids) / len(ids) * 0.5

        return row(
            ms,
            rate,
            f'{sum(r["orn"]for r in h)/408:.2f}',
            *[f"{f(k):.2f}" for k in ["DA1_lPN", "LC1", "DC1"]],
            sum(c[i] > 0 for i in labels["indices"]["DC1"]),
        )

    times = [
        t
        for ms in [10, 5, 2, 1]
        for hz in [9.12, 40, 50, 100, 150, 200]
        if (t := group(ms, hz))
    ]
    numerics = summary["summary"]["aSP-f"]
    assert all(
        len(v["within"])
        for p in panel["rank"]["smooth"].values()
        for v in p["match"].values()
    )
    save(
        "PHYSIOLOGY",
        f"""
# 拿活体记录检查嗅觉投射

[主报告](README.md) · [试验约定](../../../unified/central-plan.md) · [脉冲时刻复算](recordings.json) · [配准核对](registration.json) · [全部匹配分数](morphology.csv) · [配对结果](matched_smooth.json)

**能部分预测响应顺序，低估了反应强度。** 先按公开解剖标注和显微形态配对，再加入放电。主比较中，31 颗记录细胞的响应强弱与模拟的秩相关为 {selected["single"]["rho"]:.3f}。平均净频率为实测 {selected["single"]["recorded"]:.2f} Hz、模型 {selected["single"]["predicted"]:.2f} Hz。一份电镜标本、不同刺激递送、重复使用同一重建细胞和配准偏差都限制了这个比较。

## 先复算实验

[Kohl 等图 1](https://doi.org/10.1016/j.cell.2013.11.025)与 [frulhns 数据包](https://github.com/jefferis/frulhns/tree/{raw["ref"]})公开了气味刺激时刻、逐次放电和部分骨架。以 2,000 ms 开阀后 150 ms 起的 500 ms 为主窗。在 288 颗原始记录中，254 颗有用于统计的汇总矩阵。根据样本内指定的空白通道或其中的溶剂和对照通道，逐个复算 {raw['valid'][0]:,} 个空白和 {raw['valid'][1]:,} 个 cVA 有效窗。没有呈现刺激的试次保留缺失，呈现过但未放电的为零。

所有有效窗的 asr 表值都恰为该半秒内真实脉冲数的两倍。按原包的统计代码，用这两列表值的前四次记录、单侧精确检验、全部 254 个检验的 Benjamini–Hochberg 校正和 0.01 判据，复现野生型雄性 aSP-f 中 {n["author"]["n"]}/37 显著。换成实际脉冲数后是 {n["count"]["n"]}/37，两个差异样本为 nm20120404c0 和 nm20120814c0。按实际有效窗时长再作修正也是 {n["exposure"]["n"]}/37。实际计数复核是敏感性分析，不改写发表的原始分类。另有 Or67d 标记记录 {short["author"]["n"]}/20 达原包阈值，并未将它删除。

净均值按全部有效试次的刺激窗频率减去对应空白。后五列按原程序逐次扣除开阀前 2 秒的自发活动，再按每 200 ms 分箱。两种基线不同，不能直接连起来计算总脉冲数。频率均以 Hz 表示。

| 记录 | 颗数 | 500 ms 净均值 | 0–200 | 200–400 | 400–600 | 600–800 | 800–1000 |
|---|---:|---:|---:|---:|---:|---:|---:|
{section(means)}

## 用形态配对

[Cachero 等的 IS2 标准空间](https://doi.org/10.1016/j.cub.2010.07.045)和 [Bogovic 等的 JRC2018U](https://doi.org/10.1371/journal.pone.0236495)坐标不同。原记录文件号与骨架堆栈名必须一一对应，68 个野生型雄性 aSP-f、g、h 记录分别有 31/37、12/17、11/14 个可用配对。另保留缺失列表。以 [VFB 脑区](https://www.virtualflybrain.org/term/VFB_00101567/)和 [BrainGlobe 版本](https://brainglobe.info/blog/vfb-jrc2018-fly-atlases-added.html)逐体素核对，侧角所有 537,308 个占用体素一致。用 [IS2NP 表面](https://github.com/natverse/nat.flybrains)和模板内 73 个脑区的表面中心拟合，单独留出双侧侧角，双向表面距离中位数为 3.10–3.80 μm，90% 分位数为 6.57–8.99 μm。匹配尺度小于局部误差时须谨慎。

限于原始注释含这三个家族的 100 个候选。相同的 54 个标本在两种配准及三种距离尺度下最近候选都落在原家族。没有在全部 16 万颗细胞中盲猜身份。aSP-f 的 31 个记录中，{numerics["sameType"]} 个跨六种设置得到同一亚型，只有 {numerics["sameID"]} 个稳定对应到相同 ID。每颗允许比较镜像，另记录第一项不同亚型。平滑变形只用地标拟合，未以放电、摄入或下行接触优化。

| 配准 | 尺度 μm | 不重复电镜细胞 | 模型 Hz | 记录 Hz | 秩相关 | 平均绝对差 Hz |
|---|---:|---:|---:|---:|---:|---:|
{section(perf)}

下表按主比较的最近类型分组。模型均值覆盖整个该亚型。模型有发放按有记录配对的条目计，不能与实验显著性等同。没有阈值回归或择优替换标本。

| 类型 | 配对数 | 不重复数 | 同型电镜总数 | 模型均值 Hz | 实验均值 Hz | 模型有发放 | 原显著 | 实计显著 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
{section(per)}

31 个样本中，{len(resist)} 个有输入电阻读数，范围 {min(resist):g}–{max(resist):g} GΩ。{len(volt)} 个有膜电位记录，{len(hold)} 个有可读的维持电流记录。电极、维持电流与跨动物匹配限制了推断。这些值没有被直接用作自然静息电位、膜电容或行为阈值。

## 细胞覆盖和气味浓度

以下是[完整 168 场](pulse.json)中未切断条件的 [66 颗 DC1 数据](spiking.json)。输入为另一只雄蝇的距离对应的 Or67d 估计诱发增量，单位为 mm，四个感受器初相。IR8a 等其他新传入没有参与。单侧 DA1_lPN、DC1 与 LC1 的命名取自标本注释。DC1 与 aSP-f 的编号在此版重合，Ruta 的 LC1 有 25 颗，Cachero 的 aSP-k 有 75 颗，后两组的编号交集为零。名称不可随意互换。

| 背景 Hz | 距离 mm | 1 s 内有发放 / 66 | 净均值 Hz | 0–200 | 200–400 | 400–600 | 600–800 | 800–1000 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
{section(tail)}

[Ng 等](https://doi.org/10.3791/56147)指出，即使是高剂量 cVA，不同递送方式下 Or67d 记录也会从约 40 Hz 到 200 Hz 以上。下面将受器输入更新间隔从 10 ms 逐步缩短，内部积分始终为 0.1 ms。每次只允许一个电流脉冲。五毫秒下请求 200 Hz 实际只有约 146 Hz，因为受器的膜和不应期仍参与计算。模型结果不能只看设定频率。表内为有气味的 500 ms 窗，零额外背景，四个初相的平均。除最右列外，各频率列均为单细胞均值。

| 输入步长 ms | 请求 Hz | 实际 ORN Hz | DA1_lPN Hz | LC1 Hz | DC1 Hz | 窗内发放的 DC1 数 |
|---|---:|---:|---:|---:|---:|---:|
{section(times)}

[904 场完整记录](timing.json)包含切断和恢复。即使输入达到 200 Hz，1 ms 更新下也只有 12 颗 DC1 放电，148 颗 pC1_ 和两颗 pIP10 都没有发放。不能用加浓气味来补齐神经增益。体表接触、视觉运动和姿势反馈另测，没有在这个单嗅觉实验中强行加入。
""",
    )


def body():
    electrodes = get("ir52")
    bench = get("ir52_test")
    measurements = get("encounters")
    effects = get("effects")
    geometry = get("contact")
    assert (len(bench["trials"]), len(measurements), len(effects)) == (260, 117, 21)

    def arm(name, tag):
        return next(r for r in measurements if r["spec"] == dict(name=name, test=tag))

    tests = [q["spec"]["name"] for q in measurements if q["spec"]["test"] == "original"]
    assert len(set(tests)) == len(tests) == 13

    def compact(t):
        return "/".join(str(x) for x in t)

    def batch(a, labels):
        return compact(a["neural"][k]["count"] for k in labels)

    table = []
    for name in tests:
        src, base, local, full, restore = [
            arm(name, k) for k in ("original", "off", "cover", "full", "restore")
        ]
        assert src["network"] == base["network"] and src["body"] == base["body"]
        assert dict(full, spec=restore["spec"]) == restore
        assert local["body"] == base["body"]
        for j, x in enumerate(local["records"]):
            y = full["records"][j]
            old = base["records"][j]
            assert x["neural"]["pC1_"]["count"] == y["neural"]["pC1_"]["count"] == 0
            table.append(
                row(
                    name,
                    x["i"] + 1,
                    compact([sum(x["arms"][:6]), sum(x["arms"][6:])]),
                    batch(x, ["LgLG2", "WG1"]),
                    batch(x, ["AN05B102d", "ANXXX151"]),
                    batch(y, ["AN05B102d", "ANXXX151"]),
                    compact([v["neural"]["LC1"]["count"] for v in [old, x, y]]),
                    compact([f'{v["song"]/100:.2f}' for v in [old, x, y]]),
                )
            )
    assert len(table) == 20
    interventions = []
    inputs = []
    for v in bench["trials"]:
        s = v["spec"]
        if s["tag"] == "all" and s["hz"] == 60:

            def val(k):
                return v["count"][bench["labels"].index(k)]

            if s["cut"] in (
                "intact",
                "IR52",
                "AN05B102d",
                "AN05B023a",
                "ANXXX151",
                "restore",
            ):
                inputs.append(
                    row(
                        s["odor"],
                        s["offset"],
                        s["cut"],
                        *[
                            val(t)
                            for t in (
                                "AN05B102d",
                                "AN05B023a",
                                "ANXXX151",
                                "LC1",
                                "DC1",
                                "pC1_",
                            )
                        ],
                    )
                )
    for v in effects:
        y = v["rows"][0]
        d = y["diff"]
        interventions.append(
            row(
                v["id"],
                v["arm"],
                v["block"] or "未切",
                d["chem"]["first"][0] if d["chem"]["first"] else "—",
                f'{d["P1"]["max"]:.4g}',
                f'{y["distance"]:.5g}',
                f'{d["singing"]["delta"]/100:+.2f}',
            )
        )
    for k in tests:
        if k in ["contactB", "contactC", "contactD"]:
            continue
        assert arm(k, "full")["body"] == arm(k, "original")["body"]
    top = next(
        v
        for v in effects
        if v["id"] == "contactC" and v["arm"] == "full" and not v["block"]
    )
    assert all(
        row["distance"] == 0
        for v in effects
        if v["block"] == "AN05B102d"
        for row in v["rows"]
    )
    assert (
        geometry["mismatch"] == 0
        and max(x[-1] for x in geometry["engineOnlyExamples"]) < 1e-12
    )
    G = electrodes["groups"]
    shape = geometry["tests"]
    save(
        "CONTACT",
        f"""
# 翅缘触碰能否通过神经改变行为

[主报告](README.md) · [原实验条件](../../../unified/ir52-plan.md) · [受器与中继](ir52.json) · [接触几何](contact.json) · [整身轨迹对照](encounters.json) · [反事实定位](effects.json)

**在一个三只同场的模拟条件下会改变运动，效果依赖于未知的受器刺激范围。** 按实际接触点覆盖比例给输入，13 种初态的前 4.5 秒都没有改变八位小数的运动与局部信号摘要。若任一点触及就让同一部位的全部受器得到相同的刺激，接触 C 的第一只雄蝇有约 {top["rows"][0]["distance"]:.2f} mm 的最大位置差。只能作为刺激上界的结果。

## 先确认感受器

[He 等图 2、3](https://doi.org/10.1371/journal.pbio.2006619)在翅前缘感器看到 Ir52a 标记及个体间染料转移。[Luo 等图 3、5 和补图 8](https://doi.org/10.1016/j.cub.2024.10.001)的异位表达实验中，成年雄性和两种交配状态雌性的体表提取物引发相近反应。所试的 9 种单体不能单独重现。模型不从 7-T、7,11-HD、cVA 或性别计算这项刺激。提取物响应没有确定自然轻触剂量。

[Tastekin 等图 4、5](https://doi.org/10.1016/j.cell.2026.08.016)将 LgLG2 与 Ir52a、Ir52b 联系起来，WG1 的推断依据还包括同伴相关投射。原始图谱的受器标记均为候选。{len(G["LgLG2"])} 颗 LgLG2 分布在三对腿，{len(G["WG1"])} 颗 WG1 来自左右翅各 48 颗。它们向 AN05B102d 分别有 2,304、2,327 个接触，向 AN05B023a 有 2,274、2,832 个。AN05B102d 到 LC1 为 1,592 个，另有很多其它去向。没有直接向任何上升、下行神经或肌肉发刺激。

## 测量什么算碰到

使用渲染器原有的姿态、关节限制、100 个振翅相位和翅膜、翅脉网格。每侧等距 40 个截面取中性姿态前缘，另取中线和后缘作为几何对照。两面感器在这项近似中合到同一前缘。腿部取全部 30 个跗节及末端碰撞体。每个感觉点分别和另一只的表面比较。被墙挡住时无接触化学输入。每 10 ms 采样，不能捕获全部振翅过程的短时接触。没有模型支持具体感觉毛的长度、剂量或某颗电镜细胞对应哪一根毛。

[独立 MuJoCo 核对](../../../tools/ir52_oracle.py)含 {geometry["n"]} 个特设测试和 {shape["geometry"]:,} 次判断，覆盖三种翅部位置、腿和远离条件。{shape["edgeWithoutCentre"]} 组有前缘接触而无翅中线接触，{shape["centreWithoutEdge"]} 组相反。空间变换最大差 {geometry["maxError"]:.2e} mm。引擎的最近距离判断有 {geometry["engineOnlyMismatch"]} 次原始分歧，均为测试点与目标体中心重合，最大中心差低于 10⁻¹² mm。再验证点是否落在由原始形状最短半轴确定的内接球里，分歧归零。未删掉中心重合测试，也未扩大真实碰撞体。

## 受器刺激与气味同时给

[260 组单独神经实验](ir52_test.json)不计算身体动作。气味从 150 ms 起维持 500 ms，接触从 300 ms 起维持 100 ms。下表给出全体部位同时接受 60 Hz 输入的上界条件。首列 0 表示无气味，3 表示按 3 mm 对应的 cVA 受器反应。数值为一秒内细胞组的放电总次数。IR52 切断只关闭新增的接触电流，其余断路令相应中继保持沉默。

| 气味 | 初相 | 条件 | AN05B102d | AN05B023a | ANXXX151 | LC1 | DC1 | pC1_ |
|---|---:|---|---:|---:|---:|---:|---:|---:|
{section(inputs)}

两种输入各自出现时 LC1 都只有 1 次，联合时为 12 和 10 次。关闭 AN05B102d 都回到 1 次。恢复后又分别为 12 和 10 次。这是全图产生的非线性反应。不能据此宣称 LC1 是必需的行为开关。

## 实际相遇

[117 场](../../../unified/ir52_body.mjs)按 13 个条件各 9 种接法复算。每场保留身体反馈。关闭新增电流和不加检测时，逐帧神经与身体记录分别一致。整部位强刺激与复接完全相同。足与翅接触是各部位相加的 10 ms 帧次，可能重复计入同一时刻。中继列依次为 AN05B102d 和 ANXXX151 的放电数。末两列依次为关闭、覆盖比例和整部位上界。

| 条件 | 个体 | 腿/翅触碰 | 覆盖下腿/翅受器发放 | 覆盖下两组中继 | 上界下两组中继 | LC1 三组发放 | 鸣唱三组 s |
|---|---:|---:|---:|---:|---:|---|---|
{section(table)}

## 逐项查找差异

[所有摘要改变的条件](../../../unified/ir52_delta.mjs)均纳入。mid 为整部位 30 Hz，full 为整部位 60 Hz，noL 只保留翅部强刺激。位置为第一只雄蝇两个轨迹同一时刻的最大距离。化学驱动指 VA1v_adPN 投到局部 pC1 的量。鸣唱差为干预组减去同时关闭新增受器的对照组，单位秒。同一行两组都实施同样的中继阻断。

| 条件 | 受器 | 额外断路 | 化学驱动首差 ms | 局部 P1 最大差 | 最大位置差 mm | 鸣唱差 s |
|---|---|---|---:|---:|---:|---:|
{section(interventions)}

接触 C 的三个个体最大位移差分别为 {", ".join(f'{q["distance"]:.3f}'for q in top['rows'])} mm。切断 AN05B102d 后完全消失。切断 LC1、AN05B023a 或 ANXXX151 后仍在。B 和 D 只有极小的位置差，不能称为可见的行为变化。所有组中这 148 颗 pC1_ 仍然没有发放。局部的 P1、鸣唱驱动和机械反馈在工作。

按[更细的传播时钟](../../../perception/TRACE.md)检查 C 的首个偏差。前 1.21 秒身体测量值与对照完全一致。在第 1.22 秒，两处理 VA1v_adPN 累计为 58 和 56 次。此前 343 颗细胞曾出现放电次序或次数差异。[按第一处事件回溯](../perception/timing.json)查到经 DA1_vPN 和 LHAV4a4 的多条候选。接触数和先后关系只能用于制定逐段断路试验。
""",
    )


def main():
    report()
    physiology()
    body()
    save(
        "README",
        """
# 同伴信息怎样沿着突触到达运动回路

[观察室接触 C](https://megagimen.github.io/Cyber-Fruitfly/?scene=contactC) · [复算方法](REPRODUCE.md) · [触角实验](../antenna/) · [实蝇前足接触表](../contact/NEURONS.md) · [缺水和同伴](../thirst/)

下列实验共享同一雄性连接组。局部 P1 和全图中的 pC1 是两个不同的读数。展翅运动不能作为全图 pC1 已发放的证据。

| 问题 | 检查结果 | 仍需解决的部分 |
|---|---|---|
| [活体神经的放电强度能预测吗](PHYSIOLOGY.md) | 31 份配对记录的主分析秩相关约 0.57，平均净频率为模拟 4.69 Hz、实测 14.70 Hz | 对应 18 颗不同的电镜细胞。增加受器频率仍未达到活体量级 |
| [接收所有化学传入就更真实吗](CURRENT.md) | 逐个核对 3,690 个上游。把原来的频率标尺应用到三个下游层级，96 场运动对照里 cVA 作用反向 | 该映射被排除。保留原有标尺的适用范围，避免直接设定行为 |
| [翅缘受到刺激会改变行为吗](CONTACT.md) | 接触 C 在整部位强刺激下发生毫米级变化，阻断 AN05B102d 后消失，阻断 LC1 仍在 | 按实际接触比例给输入，原来的 13 场在前 4.5 秒都没有明显变化。活体剂量未知 |
| [求偶和寻水是否走同一套细胞](../thirst/ACTIVITY.md) | 追到共享的 pC1x_a 等中继，可测到突触输入 | 69 颗候选未发放。现有证据不能确定水和同伴的竞争机制 |

## 如何读这些记录

* 基准版按 10 ms 更新身体与感觉，全图以 0.1 ms 积分。干预只改变被测受器、连接或中继，不指定目标和动作。
* 实验的关闭、完整强刺激、按比例刺激和恢复有不同用途。完整强刺激表示接触某部位时该部位的全体受器都接受强度上限，不能视作默认自然剂量。
* 已经放电、收到上游电流、从整体轨迹量出的行为三者分别记录。数据能验证模拟内部的因果影响。跨标本的解剖和遗传标记只能约束模型。
""",
    )


if __name__ == "__main__":
    main()
