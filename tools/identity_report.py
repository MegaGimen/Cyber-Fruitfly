"""Build the identity and physiology audit from stored, independently replayable trials."""
import json, sys
from collections import Counter, defaultdict
from pathlib import Path
from statistics import mean

folder = Path(__file__).resolve().parents[1] / "results/unified/identity"


def read(name):
    return json.loads((folder / (name + ".json")).read_text())


def write(name, s):
    dest = folder / name
    if "--check" in sys.argv:
        assert dest.read_text() == s, name
    else:
        dest.write_text(s)


def join(l):
    return "|".join(map(str, l))


def count(ids, key):
    return sum(a["counts"][key] for a in ids)


a = read("anatomy")
m = read("morphology")["cells"]
vol = read("volumes")
table = read("tables")
video = read("rubin_video")
assert len(m) == len(a["screen"]) == 241 and set(m) == set(a["screen"])
assert len(read("skeleton_hashes")) == 241
assert len(vol["bodyIds"]) == len(set(vol["bodyIds"])) == 297
assert len(read("stacks")) == 42 and len(vol["channels"]) == 74
assert all(row["anchorError"] is not None for row in m.values())
ids = {int(k): v["type"] for k, v in a["screen"].items()}
ids.update({x["bodyId"]: x["type"] for x in read("aipg_hashes")})
assert set(vol["bodyIds"]) == set(ids)
assert all(len(r["scores"]) == len(ids) for r in vol["channels"])
s = """# 身份核对

[预先写下的筛选范围和补充约定](../../../unified/social-identity-plan.md) · [连接计数](anatomy.json) · [已筛细胞之间的接触](synapses.json) · [全部形态得分](morphology.json) · [三维得分](volumes.json)

## 原始编号和分型

[Rubin 等补充视频 S1](https://ars.els-cdn.com/content/image/1-s2.0-S0960982226010237-mmc4.mp4)把遗传标记与电子显微镜骨架叠在一起。下表用屏幕下方的 SWC 文件名核对 MaleCNS v1.0 body ID。[逐个编号](rubin_video.json) · [FlyLight 实验元数据](https://janelia-flylight-imagery.s3.amazonaws.com/Rubin%20et%20al%202025/Rubin_et_al_2025.metadata.json)

|标记线|视频秒数|原图编号数|细胞类型|按分型查库时缺失 / 额外|
|---|---:|---:|---|---|
"""
for name, row in video["labels"].items():
    assert len(row["filenames"]) == len(set(row["filenames"]))
    assert sorted(row["filenames"]) == sorted(a["bodyIds"][name])
    method = (
        "直接抄录" if name == "SS99350" else f"{len(row['missing'])} / {len(row['extra'])}"
    )
    s += f"|{name}|{row['second']}|{len(row['filenames'])}|{', '.join(row['types'])}|{method}|\n"
s += """
SS99350 直接按视频列出，不算独立匹配。其余六行先按实验中列出的类型取细胞，再以视频文件名核对。SS100895 以正式发表版本为准。SS59911 只按论文的 pC1x_a、b、d 分型取群，不把它等同于 CAP 或 MAP。

## 论文矩阵和本地图

[补表 1](https://ars.els-cdn.com/content/image/1-s2.0-S0960982226010237-mmc2.xlsx) · [补表 2](https://ars.els-cdn.com/content/image/1-s2.0-S0960982226010237-mmc3.xlsx) · [逐类差异与分母敏感性](tables.json)

按发表的行列顺序核对每张表的 100 × 60 个单元。两表可能覆盖相同连接，不把 12,000 项当作不同的神经元对。百分比主比较按该目标类型的全部 Traced 输入计算。非零检验单独报告。表内重归一只用于诊断不同分母，不能代替原始比例比较。

|表|有无连接相符|其中非零相符|误差 ≤0.01 个百分点|最大误差，百分点|表内按目标重归一相符|
|---|---:|---:|---:|---:|---:|
"""
for k, label in [("inputs", "输入"), ("outputs", "输出")]:
    r = table["comparison"][k]
    assert not r["absent"] and r["presenceMatch"] == r["pairs"] == 6000
    s += f"|{label}|{r['presenceMatch']}/6000|{r['reproducedPresent']}/{r['totalPublishedPresent']}|{r['within001']}/6000|{r['maxError']:.4f}|{r['submatrixMatched']}/{r['submatrixTargets']}|\n"
s += """
同一目标的正值应当共享分母。以每个目标的隐含分母中位数为参照，输入表中 SIP108m 的 46 项与 ANXXX116 的 22 项均显示约两倍的相对比例。aIPg 若干列还共享分母。原因未定，未修改边权。SMP333 在输入仅取 Traced 时有 3642 个接触，正式补表比例对应约 3650。四个 pC1x 来源中 a、b、c、d 分别有 11、505、0、1 个接触，与补表一致指向 b 最强。预印本图注中的 a 不用于赋值。

## CAP 和 MAP 的候选边界

Chiu 图 2D、E 的四张雄性投影按胞体锚定，各自测试 162 种镜像、旋转和尺寸组合，给出双向截断轮廓距离的均值，单位 μm。先对每个细胞的两张图平均，再在类型内平均。下表只列各条件第一位，完整结果包括 241 个细胞和 2 个非独立的标记通道。对 CAP 的初筛有 14 个可能共享或未知性别差异的 dsx 类细胞。对 MAP 有 54 个雄性特有或可能特有、属于 pC1 且被标为 dsx 的候选。其余参与对照。标注不是逐个分子测量。

|目标|筛选|全骨架|仅画幅内|固定正面|
|---|---|---|---|---|
"""
for role, selected in [("CAP", "shared-search"), ("MAP", "male-search")]:
    for screen in [selected, "all"]:
        s += f"|{role}|{'同一初筛' if screen==selected else '所有候选'}|"
        for field in ["distance", "crop", "frontal"]:
            q = defaultdict(list)
            for z in m.values():
                if screen != "all" and z["screen"] != screen:
                    continue
                q[z["type"]].append(
                    mean(z[role + "_" + kind][field] for kind in ["photo", "driver"])
                )
            low, name = min((mean(v), k) for k, v in q.items())
            s += f"{name} ({low:.2f})|"
        s += "\n"
s += """
[原文图 2](https://authors.library.caltech.edu/records/tsgdb-exq24)是局部荧光图，不保证显示完整树突和轴突。骨架取自 [Janelia MaleCNS](https://male-cns.janelia.org/download/)，用原生骨架中最靠近标注胞体的节点定位同号 JRC2018 骨架节点。[校验值](skeleton_hashes.json)。胞体最近节点最大误差 %.2f μm。放开分子及性别限制时，两个目标的全骨架第一名相同，说明这一步不能可靠区分两类细胞。

## 独立三维信号检查

[FlyLight](https://registry.opendata.aws/janelia-flylight/) 已配准的 42 个雄脑图像栈共 74 个信号通道。[文件与校验值](stacks.json) · [aIPg 骨架](aipg_hashes.json)。在 297 个 EM 骨架上按弧长比较相对邻域的荧光。坐标使用发布的 JRC2018 Unisex 模板。以同线样本的平均信号计分，再按电镜细胞类型平均。MCFO 为稀疏标记，各细胞保留同线最大信号。信号通道数不代表独立生物学重复。目标排名按表内类型顺序列出。SS108135 图像预览用于排查坐标，不能作盲测。

|线|栈数|通道数|文献类型|无平移名次|允许小平移名次|平移后第一名|
|---|---:|---:|---|---|---|---|
""" % max(
    v["anchorError"] for v in m.values()
)
for line in sorted({q["line"] for q in vol["channels"]}):
    rows = [q for q in vol["channels"] if q["line"] == line]
    expected = a["driverTypes"].get(line, [])
    positions = []
    for mode in [0, 1]:
        types = defaultdict(list)
        for i, bid in enumerate(vol["bodyIds"]):
            values = [q["scores"][i][0][mode] for q in rows]
            types[ids[bid]].append(mean(values) if expected else max(values))
        ranks = sorted(types, key=lambda t: -mean(types[t]))
        positions.append(", ".join(str(ranks.index(t) + 1) for t in expected) or "—")
    s += f"|{line}|{len({q['j'] for q in rows})}|{len(rows)}|{', '.join(expected) or '范围较宽'}|{join(positions)}|{ranks[0]}|\n"
s += """
SS108033 下 pC1x_b 两种评分均居首位。多细胞标记的第一名却常常不属于目标群。R22F05、R60G08 两个亲本标记不能直接替代 Chiu 的交集或排除标记。FlyLight 的 SS108135 和 SS101570 使用同一个 Eb5-p65ADZp（JK22C），各自配合不同 DBD，均标记 pC1x_a。这两条线共享一个遗传元件，不能当作两次完全独立的确认。它们也没有复制原论文用的插入位点与组合。pC1x_a 可优先核查，但仍需原实验的分离标记三维图或单细胞追踪来确认。MAP 尚无稳定唯一解。
"""
screen = read("screen")
assert len(screen["rows"]) == 3 * (len(screen["shared"]) + len(screen["male"]) + 2)
s += """
## 功能筛查仍不足以命名

[逐细胞结果](screen.json)将 5 个共享候选类型和 17 个雄性候选类型分别施加 10、25、35 的离线电流，刺激 200 ms，随后记录 100 ms。求解器和完整带反馈的图保持不变。按类型同时刺激所有同类细胞，不等于实验标记只命中一对细胞。Chiu 等读出钙信号，不能换算成这里的膜电位。表中为强度 25 时各目标组最大的去极化幅度，单位 mV。

|外部刺激|切断投射的目标|pC1_18b|pC1_10c|pC1_19|雄性候选群脉冲总数|
|---|---|---:|---:|---:|---:|
"""
for row in screen["rows"]:
    if row["source"] not in screen["shared"]:
        continue
    cells = row["cells"]
    n = sum(v[0] for i, v in cells.items() if m[i]["type"] in screen["male"])
    if row["drive"] != 25:
        continue
    peaks = [
        max(v[1] for i, v in cells.items() if m[i]["type"] == k)
        for k in ["pC1_18b", "pC1_10c", "pC1_19"]
    ]
    s += (
        f"|{row['source']}|{row['target'] or '无'}|"
        + join(f"{v:.3f}" for v in peaks)
        + f"|{n}|\n"
    )
s += """
pC1x_a 到 pC1_18b 的五条直接边在断路后不再产生此前的微小升高。但 5 种共享候选分别被刺激时，没有一个雄性候选类型在三个强度中产生下游脉冲。未从此处确认 CAP 或 MAP。在 R22F05 图像评分靠前的 pC1x_b 存在雌性对应类型，不能单靠亲本线形态去指定雄性特有的 MAP。
"""
write("IDENTITY.md", s)

d = read("drivers")
driver = {q["name"]: q for q in d}
assert len(driver) == len(d)
assert not any(driver["silent"]["counts"].values())
for line, v in a["driverTypes"].items():
    assert driver[line]["counts"][line] > 0
assert (
    driver["SS86900"]["counts"]["SMP054"] > 0
    and driver["SS86900-cut"]["counts"]["SMP054"] == 0
)
assert (
    driver["SS59911"]["counts"]["SMP333"] > 0
    and driver["SS59911-cut"]["counts"]["SMP333"] == 0
)
assert driver["SS86900"]["minV"]["TuTuA_2"] < driver["SS86900-cut"]["minV"]["TuTuA_2"]
s = """# 放电与投射干预

[全图记录](drivers.json) · [实验脚本](../../../unified/driver_assay.mjs) · [细胞和标记对应](IDENTITY.md)

## 已有细胞类型的离线刺激

每次重建相同的完整 MaleCNS 初态。对标记线所含细胞施加 200 ms、强度 25 的模型电流，再观察 100 ms。外部电流不写入下游或肌肉。断路仅清空指定方向的化学连接，其他连接不重归一。每次接回后验证统计、每毫秒的电位极值与 10 ms 全网放电汇总均复原。电流幅度没有换算为实蝇光刺激强度。重叠标记对应的多组读数不能累加。

|输入|目标|移除边数|脉冲，完整 / 断路|最低电位 mV，完整 / 断路|最高电位 mV，完整 / 断路|
|---|---|---:|---:|---:|---:|
"""
for r in d:
    if not r["cut"]:
        continue
    k, j = r["cut"]
    q = driver[k]
    s += f"|{k}|{j}|{r['edges']}|{q['counts'][j]} / {r['counts'][j]}|{q['minV'][j]:.3f} / {r['minV'][j]:.3f}|{q['maxV'][j]:.3f} / {r['maxV'][j]:.3f}|\n"
s += f"""
SS86900（14 个 aIPg 细胞）到 SMP054 共 {a['projections']['SS86900']['SMP054']} 个接触。SMP054 到 TuTuA_2 共 {a['projections']['SMP054']['TuTuA_2']} 个接触。激活 SS86900 时，TuTuA_1 峰值 {driver['SS86900']['maxV']['TuTuA_1']:.3f} mV，TuTuA_2 谷值 {driver['SS86900']['minV']['TuTuA_2']:.3f} mV。切断第一段后，谷值变为 {driver['SS86900-cut']['minV']['TuTuA_2']:.3f} mV。这里看到抑制，没有看到自主攻击。

SS108033（pC1x_b）刺激能向 SMP333 传递，单独刺激 pC1x_a 时没有同样的放电。刺激 SS46542（pIP10）在该模型下激活 dPR1，也有少量翼展开神经元放电。断开直接通路后仍有其他路径。全部标记线的干预只发生在独立试验。中央细胞不接收观察室的动作指令。

## 休息活动的影响

[原始表重算](physiology.json) · [四个初相的离线反应](tutu.json) · [论文](https://doi.org/10.1038/s41586-024-08255-6)

实验中观察到自发活动，原来的无输入网络完全静默。扩展图 9 的源表与图标为 Firing Frequency (ms)，说明却描述约一分钟的瞬时频率。不能直接当作精确的 Hz。以每型四个雄性细胞各记录 60 s 作第一种估算，另将数字暂按 Hz 解释、用总间期倒算作敏感性分析。雌性刺激延迟单独保留；未把雌性刺激潜伏期当成雄性定量目标。

以简化模型无输入时的频率与直流关系反算两个 TuTuA 群的静息电流。各 1 秒的刺激前、刺激中与恢复期。SS86900 在中间一秒接受同样的诊断刺激。表格显示两个 TuTuA 群分别在这 1 秒内的合计脉冲数，非静默配置对四个相位取均值。它们共享同一张连接图，不能算四个独立动物。
"""
tutu = read("tutu")
phys = read("physiology")
s += """
|静息假设|等效频率 1 / 2|无刺激|完整|断 aIPg 到 TuTuA_1|断 aIPg 到 SMP054|断 SMP054 到 TuTuA_2|
|---|---:|---:|---:|---:|---:|---:|
"""
for mode, label in [
    ("silent", "无偏置"),
    ("densityHz", "事件密度"),
    ("interpretationHz", "间期反推"),
]:

    def output(arm):
        rows = [
            q["counts"][1]
            for q in tutu["rows"]
            if q["model"] == mode and q["arm"] == arm
        ]
        return " / ".join(f"{mean(x[i] for x in rows):.2f}" for i in [2, 3])

    hz = " / ".join(
        f"{phys['frequency'][f'TuTuA_{i}_Male'].get(mode,0):.2f}" for i in [1, 2]
    )
    s += (
        f"|{label}|{hz}|"
        + join(output(arm) for arm in ["sham", "intact", "first", "middle", "last"])
        + "|\n"
    )
s += """
这两个经验估算都没有可靠复现实验中的两组静息值。TuTuA_2 相对无刺激时的放电变化方向还会随基线假设改变。直接投射的抑制效应与行为能否恢复是两件事。观察室不使用这项额外偏置。

## 翅肌脉冲之前的真实输入

[逐脉冲重建](origin.json) · [求解脚本](../../../unified/wing_origin.mjs)

仅在上一轮关闭输入负荷缩放的离线试验中追溯这批放电。逐个源细胞按实际放电时刻加上 1.8 ms 传递延迟，排除落在目标不应期内、同一步被复位或迟于末帧的输入。按当时的短时抑制、递质符号和两项指数衰减，累加它们在目标下一次放电前贡献的膜电位。与历史记录逐脉冲核对翅肌放电，并对全部非感觉细胞放电验证重建电位超过 −45 mV（容许 0.001 mV 的浮点差）。这修正了只按接触总量排名的局限。最高贡献不等价于移除后效应最大。

排名只用 4119，固定每组前四个来源后再测另外两种初态。报告翼展开神经元合计放电数。各列都只断开所列目标接收的那四个输入细胞的直接投射，接回后恢复原始记录。
"""
origin = read("origin")
s += "\n"
for k, ls in origin["sourceIds"].items():
    assert ls == [q[0] for q in origin["cases"][0]["voltages"]["inputs"][k][:4]]
    s += (
        f"- {k} 的四个来源为 "
        + "、".join(
            f"{type_} ({i})"
            for i, type_, mv in origin["cases"][0]["voltages"]["inputs"][k][:4]
        )
        + "。\n"
    )
s += """
|种子|核对的非感觉脉冲|默认|放宽缩放|断翅肌上游|断 DNp31 上游|断 dPR1 上游|
|---|---:|---:|---:|---:|---:|---:|
"""
for c in origin["cases"]:
    v = c["voltages"]
    assert v["low"] > 6.999
    s += (
        f"|{c['seed']}|{v['total']}|{c['normal']['wing']}|{c['relaxed']['wing']}|"
        + join(c["cuts"][k]["wing"] for k in ["wing", "DNp31", "dPR1"])
        + "|\n"
    )
s += """
断 DNp31 的强传入时，DNp31 自身放电减少，但翅展开通路合计放电在三组中都增加。断 dPR1 的强传入在第三组也没有重现第一组的下降。回路存在反馈，不能把各段断路结果相乘。默认组没有翅肌放电，不能据此判定威胁或攻击。
"""
write("CIRCUITS.md", s.replace("保留；未", "保留。未"))

chem = read("leg_chemistry")
leg = read("legs")
tests = read("rivals")
t = read("tarsal")
fb = read("feedback")
assert len(t["rows"]) == len(fb) == 18
assert len(t["bench"]) == 24
assert sum(len(v) for k, v in chem["ids"].items() if k.startswith("LgAG1_")) == 25
contacts = lambda key: sum(n for i, j, n in chem["edges"][key])
assert contacts("AN05B023a>AN05B102a") == 625
assert (
    sum(
        contacts(k)
        for k in chem["edges"]
        if k.startswith("LgAG1_") and k.endswith("AN05B023a")
    )
    == 3390
)
assert all(a["counts"]["AN05B102a"] == 0 for row in t["rows"] for a in row["results"])
s = """# 从真实触碰到神经传递

[三蝇接触 A](https://megagimen.github.io/Cyber-Fruitfly/antenna.html?scene=contactA) · [B](https://megagimen.github.io/Cyber-Fruitfly/antenna.html?scene=contactB) · [C](https://megagimen.github.io/Cyber-Fruitfly/antenna.html?scene=contactC) · [D](https://megagimen.github.io/Cyber-Fruitfly/antenna.html?scene=contactD) · [身份核对](IDENTITY.md) · [放电与投射干预](CIRCUITS.md) · [论文依据](../../../essay.md#identity)

**足部接触引起的神经抑制已经在模型内复现。接触性扑击仍未跑通。** 四个新三蝇初态有两个出现 AN05B023a 放电和下游 PPN1 电位下降。切断相关投射后抑制消失。PPN1 在这些对照中没有放电，尚不能说明求偶或攻击的行为选择已经改变。未接入任何人工攻击决策。

## 在观察室复核

点「启动」。选「事件」，找雄蝇 1 或 2 的足部接触，再用左右键看相邻的 10 ms 窗口。A 在 1.95 秒记录到雄蝇 1 的右前足接触，1.97 秒窗口出现首次 AN05B023a 脉冲。切到「平均膜电位」观察 PPN1。琥珀圆点对应采样时的足部中心，身体显示步末姿态。网页显示各组在帧末的平均电位，下面的极小值按 1 ms 采样取组内最低值，两者口径不同。C、D 保留未通过的条件。

## 输入的身体来源

[接触测量](legs.json)在已有步态和身体关节角度上做正向运动学。取六条腿的第四跗节与末端爪部，和另一只果蝇的头胸、腹及腿的碰撞体比较。阻挡视线的墙也阻挡接触。体表 7-T 是归一化量，没有模拟具体分子。使用 [FlyBody 几何](../../../unified/contact_geometry.json) 与 10 ms 步长，未求解接触时每根感觉毛的弯曲，帧间短触可能漏记。

|核对条件|采样数|几何体对数|前端命中|MuJoCo 命中|符号不同|
|---|---:|---:|---:|---:|---:|
"""
for k, label in [("live", "双雄连续"), ("fixture", "固定姿态")]:
    row = leg["rows"][k]
    assert row["engine"] > 0 and row["maxDiscrepancyMM"] < 0.002
    s += (
        f"|{label}|"
        + join(row[q] for q in ["samples", "allPairs", "JS", "engine", "mismatch"])
        + "|\n"
    )
s += """
固定姿态包括刻意重叠和分离的几何测试。24 个差异均在数值零点附近，最大绝对间距小于 10⁻²⁸ mm。实际双雄窗口的 3 对命中完全一致。这里核对的是几何计算，不是对自然接触频率或三维姿态真实性的验证。

## 按腿分组的受器和回路

[逐边表](leg_chemistry.json)按 MaleCNS 的 entryNerve 和 rootSide 取 ProLN、MesoLN 和 MetaLN。LgAG1 是 Gr32a 相关候选群，未逐个验证受器表达。一次接触只给实际触碰一侧的那条腿输入。感受器电流等于 25 乘接触量，25 是模型参数。机械触碰与接触化学分开。没有向中继或下行神经元注入动作信号。

|腿|左 / 右受器数|左 / 右到 AN05B023a 接触数|
|---|---:|---:|
"""
for i, k in enumerate(["前", "中", "后"], 1):
    group = ["LgAG1_" + str(i) + side for side in "LR"]
    s += (
        f"|{k}|"
        + " / ".join(str(len(chem["ids"][v])) for v in group)
        + "|"
        + " / ".join(str(contacts(v + ">AN05B023a")) for v in group)
        + "|\n"
    )
s += """
25 个 LgAG1 到一对 AN05B023a 共 50 条边、3390 个突触接触。这一对到 PPN1（AN05B102a）共 4 条边、625 个接触，按递质估计为抑制性。反向到 LgAG1 的投射另做断路。

## 同场试验

[38 个窗口的放电与轨迹](rivals.json)。同一初态观察 3 秒，两只雄蝇分别计数。既往暴露仍为无慢适应的对照。前三项各含 9 组，其余为 4119 的独立断路或物理去除。无涂层去除 cVA 和 7-T，no7T 仅去除 7-T。表中右栏为全图所监测的翅展开运动神经元。

|条件|组数|发生足部化学接触的雄蝇数|LgAG1|AN05B023a|PPN1|pC1x a,b,d|aIPg 组|Tk|AIP|翼 MN|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
"""
assert len(tests["rows"]) == 38
for arm in dict.fromkeys(q["arm"] for q in tests["rows"]):
    rows = [x for x in tests["rows"] if x["arm"] == arm]
    assert all(r["error"] < 1e-5 for r in rows)
    seen = sum(sum(foot) > 0 for z in rows for foot in z["touches"][:2])
    stats = [q for r in rows for q in r["stats"][:2]]
    vals = [
        sum(q[k] for q in stats)
        for k in ["LgAG1", "AN05B023a", "AN05B102a", "SS59911", "SS86900", "Tk", "AIP"]
    ]
    vals.append(sum(q["left"] + q["right"] for q in stats))
    s += f"|{arm}|{len(rows)}|{seen}|" + join(vals) + "|\n"
s += """
## 固定所有感觉输入后的因果对照

[完整电流重放与 1 ms 记录](tarsal.json) · [反馈复验](feedback.json)

复验使用同一个体的感觉输入和视觉初相。第一对为双雄对照。其后四个三蝇条件选自已有下游放电的案例，属于排错组。末四个是未参与设计的新三蝇初态。每对列两只雄蝇，第一列为种子与个体编号。接触按足和帧计。下游极小值记录完整、去 7-T、断上行、断末段四种条件。反馈列只切断 AN05B023a 到感受器的投射。最后列为仅保留 7-T 输入时两群脉冲数。每个小格的双数顺序为 LgAG1、AN05B023a。

|初态 / 个体|触碰足帧|完整|去 7-T|断上行|断末段|PPN1 最低电位 mV|断反馈|断感受器互连|单独 7-T|
|---|---:|---:|---:|---:|---:|---|---:|---:|---:|
"""


def pair(z):
    c = z["counts"]
    return f"{c['LgAG1']} / {c['AN05B023a']}"


for r, f in zip(t["rows"], fb, strict=True):
    assert all(r[k] == f[k] for k in ["seed", "index", "name"])
    full, absent, ascending, last = r["results"]
    assert f["intact"]["counts"] == full["counts"]
    assert not absent["counts"]["LgAG1"] and not ascending["counts"]["AN05B023a"]
    assert ascending["edges"] == 50 and last["edges"] == 4
    assert (
        f["alone"]["counts"]["LgAG1"] == full["counts"]["LgAG1"]
        and f["alone"]["counts"]["AN05B023a"] == full["counts"]["AN05B023a"]
    )
    mv = [min(y[7] for y in x["trace"]) for x in r["results"]]
    if full["counts"]["AN05B023a"]:
        assert mv[0] < -53 and all(z == -52 for z in mv[1:])
        assert f["feedback"]["counts"]["LgAG1"] > full["counts"]["LgAG1"]
        assert (
            full["first"]["AN05B023a"]
            >= full["first"]["LgAG1"]
            >= r["contacts"][0][0] - 10
        )
    s += (
        f"|{r['seed']} / {r['index']+1}|{len(r['contacts'])}|"
        + join(pair(q) for q in r["results"])
        + "|"
        + " / ".join("%.2f" % v for v in mv)
        + "|"
        + join(pair(f[x]) for x in ["feedback", "recurrent", "alone"])
        + "|\n"
    )
s += """
六个出现 AN05B023a 放电的个体在去化学输入或断掉上行投射后均不再有这组放电。保留上行、仅断掉到 PPN1 的投射时，PPN1 的降低消失。单独断反馈会增加这六个个体的感受器放电。结果限定在这个模型和这批接触序列。没有复原 Gr32a 的亚型差异、触毛适应、PPN1 的正常背景输入或攻击性腿部输出。

## 重建

在仓库根运行 `npm run test:identity` 检查归档及样本重放。[数据来源和复算说明](../../../unified/IDENTITY.md)。部分大型二进制输入需要另外下载。所有历史模型和阴性结果继续保留。
"""
write("README.md", s)
