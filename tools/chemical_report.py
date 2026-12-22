"""Rebuild analysis from all trials. This tool does not run or drive the simulated animals."""
from pathlib import Path
import json, sys, math
from statistics import mean, median
from collections import Counter

folder = Path(__file__).resolve().parents[1] / "results/unified/contact"


def read(file):
    return json.loads((folder / (file + ".json")).read_text())


check = "--check" in sys.argv


def save(name, text):
    p = folder / name
    if check:
        assert p.read_text() == text, name
    else:
        p.write_text(text)


def row(*v):
    return "|" + "|".join(map(str, v)) + "|\n"


def cell(values):
    return " / ".join(map(str, values))


def pairs(v, *ks):
    return cell([v[k] for k in ks])


def sequence(c, keys):
    return cell([c[k]["spikes"] for k in keys])


def time(q):
    return "—" if q is None else f"{q:.2f}"


def heads(title):
    return f"# {title}\n\n[同场行为](README.md) · [神经与干预](NEURONS.md) · [身体与受器](PHYSICAL.md) · [实验约定](../../../unified/contact-plan.md) · [论文依据](../../../essay.md#contact)\n\n"


def anatomy():
    mat = read("matrix")
    d = read("contact_cells")
    connections = read("contact_pairs")

    def types(name):
        return [q for q in d["cells"].values() if q["type"] == name]

    assert len(d["cells"]) == 908
    assert sum(len(v) for v in connections.values()) == 34224
    assert all(
        v["consensus_nt"] == "glutamate" and v["sign"] == -1 for v in types("AN09B017f")
    )
    assert (
        len(mat["identity"]["strictBest"]) == 45 and mat["identity"]["labelCost"] == 0
    )
    assert sum(mat[k]["entries"] for k in ["E", "F_m", "F_v"]) == 1147
    s = heads("前足到求偶细胞的实测连接与模型传递")
    s += """## 与独立论文对表

[Ryba 等图 S3](https://ars.els-cdn.com/content/image/1-s2.0-S0960982226001430-mmc1.pdf)使用 v0.9 的连接。按原图行列对照 MaleCNS v1.0。手工录入图内数值，F 的非空位置以原图文字像素定位。校验时不根据本地图填空。表格只能证明解剖分型的对应程度。

|补图|表格位置|原表接触总数|本地总数|不同位置|
|---|---:|---:|---:|---:|
"""
    for key, tag in [
        ("D", "D 前足到上行组"),
        ("E", "E 上行到 mAL"),
        ("F_m", "F 上部 mAL 到 P1"),
        ("F_v", "F 下部上行到 P1"),
    ]:
        a = mat[key]
        assert len(a["mismatches"]) == (19 if key == "D" else 0)
        s += row(
            tag, a["entries"], a["priorTotal"], a["observedTotal"], len(a["mismatches"])
        )
    s += """
补图 A 的前足组是合并类型。LgLG5、8 到 AN09B017f 标为 701。图 D 两格为 70 与 1。v1.0 两格为 701 与 0。没有把图 D 值写回模型。E 和 F 的 1,147 项全部相符。按对应输入向量匹配，45 个旧名都唯一对应相同后缀的 pC1_ 类型，仍不能把整个 pC1 群当作单个遗传驱动线。以原图中的 P1_3c 和方法中的 P1_4a、4b 分列。[输入矩阵](matrix.json) · [原文表格核对](experimental.json) · [各细胞](contact_cells.json) · [逐对接触](contact_pairs.json)

## 递质与受体不可互换

[八份 P1 表达样本](p1_expression.json)按基因编号从 [GSE223552](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE223552)提取，分别合计两个测序文件的计数，先核对作者的总数，再按每百万条基因计数归一化。末列直接读取 [Crocker 等的附表](https://static-content.springer.com/esm/art%3A10.1038%2Fs41598-026-60767-5/MediaObjects/41598_2026_60767_MOESM2_ESM.xlsx)与全头比较的 log₂ 变化倍数。不同基因之间不能直接按转录本比例给突触分配符号。

|基因|非零样本 / 8|每百万计数中位数|与全头比较|
|---|---:|---:|---:|
"""
    data = read("p1_expression")
    assert len(data["samples"]) == 8
    for k in [
        "Nmdar1",
        "Nmdar2",
        "GluRIA",
        "GluRIB",
        "GluClalpha",
        "Rdl",
        "GABA-B-R1",
        "nAChRalpha3",
        "Dop1R2",
    ]:
        g = data["genes"][k]
        s += row(
            k,
            sum(n > 0 for n in g["counts"]),
            f"{median(g['cpm']):.2f}",
            f"{g['foldLog2']:+.2f}",
        )
    stim = read("stimulation")
    assert len(stim["rows"]) == len(stim["plan"]) == 268
    s += """
## 离线电流方向试验

图中的谷氨酸输出默认按抑制处理。假设一组终末改由兴奋性受体介导时，只改变指定组内原负电流的正负号。所有突触的原始接触数和电流绝对值不变。按下表首列相加选择条件，0 为初始版本，7 只变前三组，15 代表四组都变。这个开关只在离线试验中使用。

|位值|来源|目标|解剖接触|原负电流改为正的接触|
|---:|---|---|---:|---:|
"""
    for j, c in enumerate(stim["changes"]):
        s += row(2**j, c["source"], c["dest"], c["contacts"], c["shifted"])
    s += """
[全部强度和分组](stimulation.json)。下表电流为统一模型中的 25，持续 200 ms，观察 300 ms。包含双前足 F 与 M 候选群、四颗或六颗 vAB3、中继单独刺激和 PPN1。刺激上行细胞的结果不代表触足时会有相同强度。沉默 mAL 使用全部 98 颗 mAL_m 细胞。

|刺激|位值|另沉默|vAB3 e / f / g|PPN1|mAL|3c / 4a / 4b|全图 pC1|Tk / AIP|
|---|---:|---|---|---:|---:|---|---:|---|
"""
    for q, t in zip(stim["plan"][:54], stim["rows"][:54]):
        if q["off"] not in [None, "mAL"] or q["target"] not in [
            "F",
            "M",
            "LgLG1a",
            "LgLG1b",
            "vAB3ef",
            "vAB3",
            "PPN1",
        ]:
            continue
        a = t["v"]
        s += row(
            q["target"],
            q["mask"],
            q["off"] or "无",
            sequence(a, ["AN09B017e", "AN09B017f", "AN09B017g"]),
            a["PPN1"]["spikes"],
            a["mAL"]["spikes"],
            sequence(a, ["pC1_3c", "pC1_4a", "pC1_4b"]),
            a["pC1cluster"]["spikes"],
            sequence(a, ["Tk", "AIP"]),
        )
    s += """
## 面积与刺激时长

[Liu 等的生理数据复算](calibration.json)保留 156 个位置，包括原文缺失的 21 个。13 类侧角神经元的 54 份骨架都可重算出原文面积。按细胞类型整体留出后的单电位平均绝对误差为 0.226 mV。本地另取 56 个有对应注释的细胞作尺度比较。按类型平均后取比值的中位数，粗骨架为 1.566，高分辨率骨架为 0.803。这些不是同一只动物的测量。高分辨率包含不连续分支。几何面积不等于可传递到胞体的膜面积。[两种骨架逐个结果](surfaces.json) · [283 个目标的换算系数](sensitivity.json)

[560 项面积与干预比较](area_trials.json)。表内使用位值 15，四档刺激依次为 10、16、25、35。每个数字是 300 ms 内的 pC1_3c 脉冲数。最后两种方法用上述中位比值换算到对应的面积尺度。

|面积估计|F 刺激|M 刺激|vAB3 e、f|vAB3 e、f 加 mAL 沉默|
|---|---|---|---|---|
"""
    size = read("area_trials")
    assert len(size["rows"]) == len(size["scenarios"]) == 560
    for name, label in [
        ("original", "原负荷近似"),
        ("coarse", "粗骨架"),
        ("fine", "细骨架"),
        ("coarseRelative", "相对粗骨架"),
        ("fineRelative", "相对细骨架"),
    ]:

        def get(source, off=None):
            filtered = [
                r["counts"]["pC1_3c"]
                for c, r in zip(size["scenarios"], size["rows"])
                if c["k"] == name
                and c["mask"] == 15
                and c["target"] == source
                and c["off"] == off
            ]
            assert len(filtered) == 4
            return cell(filtered)

        s += row(label, get("F"), get("M"), get("vAB3ef"), get("vAB3ef", "mAL"))
    s += """
[324 项时长比较](duration.json)。以下使用高分辨率面积、位值 7，刺激电流 25。每格依次为左、右、两侧同时刺激的 pC1_3c 脉冲数。

|毫秒|F 组|M 组|两组同时|
|---:|---|---|---|
"""
    runs = read("duration")
    assert len(runs) == 324
    for duration in [10, 20, 40, 80, 160, 200]:

        def get(source):
            filtered = [
                r["counts"]["pC1_3c"]
                for r in runs
                if r["arm"]["duration"] == duration
                and r["arm"]["mask"] == 7
                and r["arm"]["method"] == "fine"
                and r["arm"]["target"] == source
            ]
            assert len(filtered) == 3
            return cell(filtered)

        s += row(duration, *[get(k) for k in ["F", "M", "FM"]])
    replay = read("replay")
    assert len(replay["rows"]) == 16 and len(replay["arms"]) == 17
    positives = [q for q in replay["rows"] if q["trials"][0]["counts"]["PPN1"]]
    assert len(positives) == 3
    assert all(r["trials"][1]["counts"]["PPN1"] == 0 for r in positives)
    s += """
## 同一身体的电流重放

[早期双末节恒流记录](replay.json)包含 10 种初态、16 只雄蝇各 3 秒。数组中负荷写作 null 表示移除负荷缩放，未给身体这个选项。逐组切断受器或换用受体假设，恢复时要求所有计数和电位一致。初始条件中 3 只 PPN1 曾放电，分别是三蝇接触 A 的两只雄蝇与 C 的第一只。沉默 LgLG1a 后均消失，沉默 LgLG1b 则均保留。这与仅靠 F 组兴奋 PPN1 的解释冲突。该结果为诊断，不能当作已经验证的配偶识别。

[面积复测](area_replay.json)使用完全相同的身体输入，以下列出这 16 只的累计结果。改变假设时涉及的局部输出是试验值，不会改写原来的姿态。

|面积版本|位值|另沉默|vAB3 f|mAL|PPN1|pC1 3c|pC1 群|Tk / AIP|
|---|---:|---|---:|---:|---:|---:|---:|---|
"""
    rr = read("area_replay")
    assert len(rr["rows"]) == 16 and len(rr["arms"]) == 12
    for j, arm in enumerate(rr["arms"]):
        q = sum((Counter(x["trials"][j]["counts"]) for x in rr["rows"]), Counter())
        s += row(
            arm[0],
            arm[1],
            arm[2] if len(arm) > 2 else "无",
            q["AN09B017f"],
            q["mAL"],
            q["PPN1"],
            q["pC1_3c"],
            q["pC1cluster"],
            pairs(q, "Tk", "AIP"),
        )
    s += """
只有相对粗骨架的一种假设产生了 1 次 pC1 放电。即使上游对一个强刺激可以传递，换成实际的单侧、短暂、离散接触仍可能完全失败。进一步使用不同足部覆盖和实测频率的结果见[身体与受器](PHYSICAL.md)。
"""
    save("NEURONS.md", s)


def physical():
    p = read("physical")
    s = heads("如何从同伴体表产生感觉输入")
    s += """## 材料与受器

三种成分分开。7-T 和 7,11-HD 来自跗节接触，cVA 从腹端到两根触角。另以雌雄共有的短程气味驱动 Or47b。提供同样姿态、同样体表化学量，只改变标签，受器输入应逐个相同。[交换与收支](physical.json) · [论文表与图点](coats.json)

表内为雌雄体表估计量，单位 ng。另两列是受器的目标增量或首秒参考放电率，单位 Hz。年龄曲线在已知时刻之间插值。雄蝇 cVA 以成年值作参照，没有羽化早期的分泌量变化。两条接触输入的参考值不能视为每只动物真实的生理权重。

|日龄 h|雄 7-T|雌 7-T|雌 7,11-HD|Or47b 参考|Tm4c 的 7,11-HD / 7-T|
|---:|---:|---:|---:|---:|---:|
"""
    for r in p["steady"]:
        s += row(
            r["h"],
            *[f"{n:.2f}" for n in [r["m"][0], r["f"][0], r["f"][1], r["palmitoleic"]]],
            cell([f"{n:.2f}" for n in r["tarsal"]]),
        )
    s += """
## 物质转移的独立验证

固定的 20 分钟先验机械试验用于分离材料通道，随后仅推演受体身体至第 6 小时。三项为贴合压力、通道密闭程度与肌肉驱动，取值 0 到 1。下面是 6 小时端点。真实观察室不使用此固定时间安排。场景中的肌肉由神经和感觉反馈控制。体表 cVA 和生殖道中的 cVA 分开记账。

|机械试验|转入精子|转入 7-T ng|受体表面 7-T ng|受体表面 cVA ng|生殖道 cVA ng|已流失 cVA ng|最大收支误差 ng|
|---|---:|---:|---:|---:|---:|---:|---:|
"""
    for r in p["physical"]:
        point = r["data"][-1]
        v = point["recipient"]
        assert r["maxErr"] < 1e-6
        s += row(
            pairs(r, "pressure", "seal", "pump"),
            point["sperm"],
            *[f"{v[i]:.2f}" for i in [6, 0, 2, 3, 4]],
            f"{r['maxErr']:.2g}",
        )
    assert p["swap"]["male"]["sides"] == p["swap"]["virgin"]["sides"]
    assert p["swap"]["wall"]["n"] == 0
    s += """
## 接触几何

新增的是两条前足的第 1、2、3 跗节，Gr32a 候选群仍只收第 4、5 节的传入。以同一帧的骨架姿态和 FlyBody 碰撞体计算，前端沿胶囊体轴线以不大于 4 μm 间距检查，独立对照用 MuJoCo 的最近点距离。首 120 帧双雄中新增部位为零接触，保留它们后增加近距离配对和四种三蝇初态，逐对核查。几何接触的一对形状与一次被毛刷触到的生物事件不能划等号。

|记录|有序姿态对|检查形状对|前端命中|MuJoCo 命中|不一致|最大不一致距离 mm|
|---|---:|---:|---:|---:|---:|---:|
"""
    geometry = [("早期输入", "geometry")]
    if (folder / "geometry_room.json").is_file():
        geometry.append(("整合版", "geometry_room"))
    for label, name in geometry:
        q = read(name)
        for kind, tag in [("live", "运动"), ("fixture", "固定")]:
            r = q["rows"][kind]
            assert r["samples"] == (7920 if kind == "live" else 120)
            assert r["maxDiscrepancyMM"] < 0.002
            s += row(
                f"[{label} · {tag}]({name}.json)",
                r["samples"],
                f"{r['allPairs']:,}",
                r["JS"],
                r["engine"],
                r["mismatch"],
                f"{r['maxDiscrepancyMM']:.3g}",
            )
    s += """
## 实测频率与强电流

[记录](rates.json)中的 Tm4c 来自 [Ng 等图 7](https://ars.els-cdn.com/content/image/1-s2.0-S0896627319307470-gr7.jpg)。每次给左右两条前足相同的满幅化学输入，持续一秒。F、M 是候选感受器组。短电流按每个感受器的目标放电频率积累独立相位，在完整网络中允许反馈改变实际放电。恒流 25 的对照容易高估响应，短电流也低估了 F 组。后者说明单个 Tm4c 的局部记录不能直接当成整个受器群的中枢活动。

|日龄|组|实测参考或插值 Hz|恒定电流 Hz|短电流 Hz|短电流与细骨架、受体假设 Hz|
|---:|---|---:|---:|---:|---:|
"""
    h = read("rates")
    assert len(h["benchmark"]) == 18 and len(h["rows"]) == 48
    for j in range(0, 18, 3):
        v = h["benchmark"][j : j + 3]
        assert [r["mode"] for r in v] == ["constant", "measured", "anatomy"]
        s += row(
            v[0]["days"],
            v[0]["cue"],
            f"{v[0]['expected']:.2f}",
            *[f"{r['perCell']:.2f}" for r in v],
        )
    s += """
## 固定原有运动历史的触足复验

使用雌雄共有气味条件的早期身体轨迹，未由 v2LN36 整合后的新运动代替。每种配置均在 10 种场景、16 只雄蝇上逐帧重放记录的电流。感受器输入和放电不能混用。接触列按「时间窗、接收者、供体、跗节」计数，多节同时触及会多计。数字是 16 份 3 秒记录的总和。表面积与兴奋性假设指细骨架方案及位值 7。

|受器覆盖与刺激|模型|接触|F / M 脉冲|vAB3 e / f / g|mAL|PPN1|pC1 群|
|---|---|---:|---|---|---:|---:|---:|
"""
    for mode, label in zip(h["modes"], ["末两节 · 短电流", "五节 · 短电流", "五节 · 恒流"]):
        t = [r for r in h["rows"] if [r["proximal"], r["measured"]] == mode]
        assert len(t) == 16
        for j, title in enumerate(["原参数", "面积与兴奋性假设", "再断 F 组", "再断 mAL"]):
            c = sum((Counter(q["trials"][j]["counts"]) for q in t), Counter())
            s += row(
                label,
                title,
                sum(len(q["contacts"]) for q in t),
                pairs(c, "F", "M"),
                pairs(c, "AN09B017e", "AN09B017f", "AN09B017g"),
                c["mAL"],
                c["PPN1"],
                c["pC1cluster"],
            )
    s += """
实测参考输入下接触次数增加，前足受器的放电也增加，但这批记录未引出 pC1 放电。即使通过了局部刺激试验也不能据此认定自主求偶的上行链已经贯通。
"""
    save("PHYSICAL.md", s)


def odor():
    a = read("va_contacts")
    assert a["ids"]["v2LN36"] == [515161, 521581]
    q = read("va_trials")
    assert len(q["plan"]) == len(q["rows"]) == 29
    assert q["counts"] == {
        "incoming": 4243,
        "outgoing": 761,
        "presyn": 282,
        "recurrent": 2642,
        "direct": 12002,
    }
    s = heads("在同一张图上定位气味抑制")
    s += """
## 从触角到投射神经元

[Chou 等](https://doi.org/10.1126/sciadv.abm7723)描述的 TC-LN 在这份 MaleCNS 里标为 v2LN36，对应 515161 和 521581，两者都标注为谷氨酸能。传出电流按本图原来的负符号计算。下表从[逐对连接](va_contacts.json)统计，不做增补和左右配平。使用论文的实验观察来比较方向，不能据此认为这对中继在动物体内已经得到相同的断路验证。

|来源|到 v2LN36|到 VA1v 投射神经元|到 Or47b 受器|到 DA1 lPN|
|---|---:|---:|---:|---:|
"""
    for k in [
        "ORN_DA1",
        "ORN_VA1v",
        "v2LN36",
        "DA1_lPN",
        "VA1v_adPN",
        "il3LN6",
        "DA1_vPN",
    ]:
        s += row(
            k,
            *[
                a["counts"][k].get(key, 0)
                for key in ["v2LN36", "VA1v_adPN", "ORN_VA1v", "DA1_lPN"]
            ],
        )
    s += """
## 只施加感觉输入

以 4 日龄为主。在不移动身体的独立三秒重放中，用相同的棕榈油酸（PA）归一输入，分别给定 Or67d 的 cVA 诱发率。对照表是八个 VA1v_adPN 的总脉冲数。入段指 ORN_DA1 到 v2LN36，出段指 v2LN36 到 VA1v_adPN，反馈指 v2LN36 到 ORN_VA1v，直连指 ORN_VA1v 到 VA1v_adPN。每组均重建图状态，多次比较不等同于多只动物。所有 29 组恢复后须与该组最初结果逐字段相同。

|PA|cVA Hz|日龄|初相偏移|完整|断入段|断出段|断反馈|断直连|沉默 v2LN36|关闭 Or67d 后|恢复|
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
"""
    for cfg, v in zip(q["plan"], q["rows"]):
        assert v["intact"] == v["restore"]
        s += row(
            *cfg,
            *[
                v[k]["counts"]["VA1v_adPN"]
                for k in [
                    "intact",
                    "incoming",
                    "outgoing",
                    "presyn",
                    "direct",
                    "silence",
                    "cutCVA",
                    "restore",
                ]
            ],
        )
    r = q["rows"][4]
    assert [r[k]["counts"]["VA1v_adPN"] for k in ["intact", "outgoing", "restore"]] == [
        13,
        109,
        13,
    ]
    s += """
[全部计数和阈下电位](va_trials.json)。无 PA 输入时，cVA 加到每秒 18 次，模型平均电位由 −52 降至约 −52.50 mV。单独 cVA 没有触发 VA1v_adPN 放电。在中等 PA 输入下，关掉反馈段对抑制影响很小，切入段或出段则有明显作用。该效应并不恒定。PA 为 0.68，cVA 为每秒 4 次时，完整组是 35 次，PA 单独是 34 次，未见抑制。2 日龄参考强度下也出现了两组零响应。

## 为什么更换运动模型的输入

[早期比较](drive.json)都用同一出生状态和真实运动。最先使用的局部模型只给雌蝇假定气味源。把 Or47b 换成雌雄共有的气味之后，如果继续直接把外部量送入旧化学通道，就会绕过完整连接图里的抑制。直接把单帧的脉冲数当作旧模型的连续活动量又会丢掉大部分驱动。下面每格为 4.5 秒内第一只雄蝇鸣唱指标超过 0.2 的秒数。阈值只用于读出，未送回身体。

|初态|早期雌性点源|雌雄共有气味|未换算的投射脉冲|pC1 电位与脉冲|只读 pC1 脉冲|
|---|---:|---:|---:|---:|---:|
"""
    early = read("drive")
    assert len(early["data"]) == len(early["plan"]) == 30
    for name in dict.fromkeys(q[0] for q in early["plan"]):
        s += row(
            name,
            *[
                f"{r['rows'][0]['song']/100:.2f}"
                for r in early["data"]
                if r["id"] == name
            ],
        )
    b = read("va_body")
    assert len(b["rows"]) == len(b["plan"]) == 54
    assert b["referenceHz"] == q["rows"][6]["intact"]["counts"]["VA1v_adPN"] / 24
    s += """
## 让身体自由运动

[54 场全部原始记录](va_body.json)。标准输入 PA 为 1、cVA 为 0 的三秒试验，8 颗目标细胞共有 185 次放电。换算参考为 7.708 Hz。先按 55 ms 时间常数平滑各细胞放电率，除以这个参考，再将活动交给局部 pC1 投射。对照使用 15 Hz。此处保留的饱和函数、增益与下游局部回路是建模近似。完整 pC1 的 148 颗细胞没有因这个换算得到额外输入。

每项依次为该场中的各雄蝇。下表记录鸣唱秒数。断开一段后，后续运动会改变触角采样，因此这不是固定输入实验。恢复组从相同初始条件独立求解，要求所有在表中和表外的逐只统计相同。

|场景|标准|15 Hz|断入段|断出段|沉默 v2LN36|去 cVA|去 Or47b|断直连|恢复|
|---|---|---|---|---|---|---|---|---|---|
"""
    for k in range(6):
        rr = b["rows"][k * 9 : k * 9 + 9]
        assert rr[0]["stats"] == rr[-1]["stats"]
        assert all(r["error"] < 1e-5 for r in rr)
        s += row(
            rr[0]["name"],
            *[cell([f"{a['song']/100:.2f}" for a in r["stats"]]) for r in rr],
        )
    s += """
在种子 4119 的双雄试验中，去掉 cVA 与切断抑制性投射产生同方向的鸣唱变化。雄蝇 1 的鸣唱从 0.19 秒分别变成 2.31 和 2.48 秒。雌雄果园组则在 1.02 秒接合，断出段后时刻不变。近距离配对组没有鸣唱。三蝇组两个体的变化甚至方向不同。早期缺水组曾在 4.5 秒内摄入 4.64 nL 纯水，这个输入版本在同一短窗没有喝到。完整模型不能仅凭鸣唱一项通过生存或求偶验收。
"""
    save("INHIBITION.md", s)


def summary():
    data = read("validation")
    assert len(data["plan"]) == len(data["rows"]) == 48
    arms = [
        "intact",
        "outgoing",
        "noCVA",
        "noOr47b",
        "restore",
        "pair",
        "pairCVA",
        "pairCut",
    ]
    sets = []
    for arm in arms:
        r = [q for cfg, q in zip(data["plan"], data["rows"]) if cfg["arm"] == arm]
        assert len(r) == 6
        sets.append([a for group in r for a in group["state"]])
    assert sets[0] == sets[4]
    assert all(a["alive"] and a["seal"] is None for v in sets for a in v)
    assert all(r["error"] < 1e-5 for r in data["rows"])
    assert all(t["spikes"]["pC1cluster"] == 0 for v in sets for t in v)

    def amount(j):
        return [r["song"] * 0.01 for r in sets[j]]

    def seconds(j):
        return f"{mean(amount(j)):.2f}"

    url = "https://megagimen.github.io/Cyber-Fruitfly/"
    s = f"""# 从气味到鸣唱的自由运动试验

**在当前模型中，改变同伴身上的气味，会通过两颗真实编号的神经元改变雄蝇鸣唱。** 这只验证了部分回路。读取的是仿真中的振翅指标，未验证实际声波。下游仍包含局部求偶模型。全图的 148 个 pC1 在下面这批试验中未放电。

[气味断路与恢复](INHIBITION.md) · [足部上行与 P1](NEURONS.md) · [生理与接触](PHYSICAL.md) · [实验方案](../../../unified/contact-plan.md) · [复算命令](../../../unified/CONTACT.md) · [论文](../../../essay.md#contact)

## 直接观察

以下四项使用第一组新位置，点击后按「启动」。同伴的种类、体表量等来自身体初态。网页不包含人工断路、试验标签或预存轨迹。在右侧选择「嗅觉与求偶」，并用左右键查看相邻的 10 ms 窗口。PA 是棕榈油酸，雌雄都有。cVA 是另一种可转移的化学物质。可展开左侧「自身化学量」并切换观察个体。

|同一块食物前的条件|第一只雄蝇鸣唱秒数|首次鸣唱时刻|v2LN36 总脉冲|VA1v 投射总脉冲|
|---|---:|---:|---:|---:|
"""
    for i, k, name in [
        (0, "scentMM", "双雄 · 自然体表"),
        (2, "scentBare", "双雄 · 去除 cVA"),
        (5, "scentMF", "雌雄 · 自然体表"),
        (6, "scentAdded", "雌雄 · 雌蝇增加 cVA"),
    ]:
        q = sets[i][0]
        s += row(
            f"[{name}]({url}?scene={k})",
            f"{q['song']*.01:.2f}",
            time(None if q["first"] is None else q["first"] * 0.001),
            q["tc"],
            q["spikes"]["VA1v_adPN"],
        )
    s += f"""
每次从相同身体和物体摆放出发，计算 4.5 秒。雌蝇添加的 cVA 按成年雄蝇体表参照量 90 ng 设定，这是一个人工改变环境输入的对照，不能当作交配后雌蝇的典型剂量。对应的双雄组只改变两只的体表初值。[上版三蝇接触观察室]({url}antenna.html?scene=contactA)单独保留，旧时刻不适用于新身体。

## 预先写下的六个新起点

双雄组只统计每场的两只雄蝇。12 只雄蝇在完整、断开 v2LN36 到 VA1v 的 761 个接触、恢复连接时平均各鸣唱 {seconds(0)}、{seconds(1)} 和 {seconds(4)} 秒。雌雄组的六只雄蝇在雌蝇保持原表面、额外赋予 cVA、保留 cVA 并断开同一投射时，平均各鸣唱 {seconds(5)}、{seconds(6)} 和 {seconds(7)} 秒。去掉 Or47b 的实验只在双雄组进行。

|条件|雄蝇数|每只鸣唱秒数|每只 VA1v 脉冲|每只 v2LN36 脉冲|接合雄蝇数|
|---|---:|---:|---:|---:|---:|
"""
    labels = [
        "双雄 · 完整",
        "双雄 · 断投射",
        "双雄 · 去 cVA",
        "双雄 · 无 Or47b 输入",
        "双雄 · 恢复",
        "雌雄 · 完整",
        "雌雄 · 增加 cVA",
        "雌雄 · 保留增加量并断投射",
    ]
    for i, z in enumerate(sets):
        s += row(
            labels[i],
            len(z),
            seconds(i),
            f"{mean(r['spikes']['VA1v_adPN']for r in z):.2f}",
            f"{mean(r['tc']for r in z):.2f}",
            sum(r["seal"] is not None for r in z),
        )
    s += """
[完整 48 场](validation.json)含各只的运动采样、触足、食水、存活、神经活动与接合。多次运动比较使用同一份电镜图，不等同于实验动物的独立重复。鸣唱读数按每 10 ms 单翼振动活动高于 0.2 的窗口相加。这个条件只用于统计，未参与选择身体动作。

|种子|初始间距 mm|双雄完整|双雄断投射|双雄去 cVA|雌雄完整|雌雄增加 cVA|增加后断投射|
|---|---:|---|---|---|---:|---:|---:|
"""
    for j, cfg in enumerate(data["plan"][::8]):

        def duration(i):
            return (
                cell(f"{v:.2f}" for v in amount(i)[j * 2 : j * 2 + 2])
                if i < 5
                else f"{amount(i)[j]:.2f}"
            )

        s += row(cfg["seed"], cfg["d"], *[duration(k) for k in [0, 1, 2, 5, 6, 7]])
    x = sum(a > b for a, b in zip(amount(1), amount(0)))
    y = sum(a < b for a, b in zip(amount(6), amount(5)))
    z = sum(a > b for a, b in zip(amount(7), amount(6)))
    s += f"""
双雄组 {x}/12 在断投射后延长鸣唱。雌雄组 {y}/6 在增加 cVA 后减少，{z}/6 在保留 cVA 并断投射后增加。双雄 6 组恢复结果与对应完整组逐项相同，包括动作、神经计数与资源记录。六组新起点的雌雄都没有在短窗内接合。这些数据支持特定条件下的化学感觉影响鸣唱，不足以通过交配概率、追逐、攻击或生存验收。

## 仍然分开的两部分

1. 雄蝇的 Or47b、Or67d、v2LN36 和 VA1v 投射神经元在 165,122 个真实编号的连接图中计算，随后由 8 颗投射神经元的放电率进入已有的 11 个 pC1 局部目标。兴奋性和抑制性传递、动作和随后的刺激会互相影响。
2. 局部 P1 和全图 pC1 仍有不同的动力学。需要原生 P1、mAL、视觉和胸部回路共同通过实际接触、自然刺激及运动反馈的检验，才能替换下游。没有用人工性别判断触发鸣唱、追逐或扑击。性别仍会决定具身器官、可用的局部生殖回路和交配物理配对。
"""
    save("README.md", s)


if __name__ == "__main__":
    anatomy()
    physical()
    odor()
    summary()
