"""Build the public optical evidence tables from the measured trials alone."""
from pathlib import Path
from statistics import median, mean
import csv, sys, json, math
from collections import Counter

root = Path(__file__).resolve().parents[1]
folder = root / "results/unified/optic"


def read(name):
    def valid(o):
        if isinstance(o, dict):
            for k in o.values():
                valid(k)
        elif isinstance(o, list):
            for k in o:
                valid(k)
        elif isinstance(o, (int, float)):
            assert math.isfinite(o), name

    q = json.loads((folder / (name + ".json")).read_text())
    valid(q)
    return q


def save(name, s):
    p = folder / name
    if "--check" in sys.argv:
        assert p.read_text() == s, name
    else:
        p.write_text(s)


def row(*v):
    return "|" + "|".join(map(str, v)) + "|\n"


def pair(v):
    return " / ".join(map(str, v))


def header(title):
    return f"# {title}\n\n[定位](README.md) · [时程](TIMING.md) · [尺寸偏好](TUNING.md) · [实验约定](../../../unified/optic-plan.md) · [原始数据复算](../../../unified/OPTIC.md) · [论文](../../../essay.md#optic)\n\n"


def anatomy():
    a = read("columns")
    v = read("axes")
    q = read("flow")
    f = read("fields")
    t = read("terminals")
    with (folder / "columns.csv").open() as fp:
        cols = list(csv.DictReader(fp))
    assert len(cols) == len(set(r["bodyId"] for r in cols)) == a["cells"]
    assert (
        sum(
            int(r["edges"]) for r in cols if int(r["bodyId"]) in a["missingPreNoOutput"]
        )
        == 0
    )
    with (folder / "axes.csv").open() as fp:
        axes = list(csv.DictReader(fp))
    assert len(axes) == 1771 and all(
        -180 <= float(r["azimuth"]) <= 180 and -90 <= float(r["elevation"]) <= 90
        for r in axes
    )
    with (folder / "fields.csv").open() as fp:
        assert len(list(csv.DictReader(fp))) == 275
    assert len(a["missingPreNoOutput"]) == 65
    assert all(set(b) == {"0"} for b in a["validation"].values())
    assert sum(b["0"] for b in a["validation"].values()) == 1411
    s = header("从视柱到 LC10a 的解剖检验")
    s += """**空间位置基本对齐，目标尺寸偏好未复现。** 这些是独立的神经实验。没有以过关或追逐为目的寻找个体权重。原求偶模型仍以局部特征估计驱动 LC10a，不能把这里的离线读数当作观察室的全图放电。

## 视柱定位

[9,434 个细胞的身份和视柱](columns.csv) · [分型统计、缺列和差异](columns.json) · [1,771 个视柱的光轴](axes.csv) · [配准误差](axes.json)

在 MaleCNS v1.0 中用突触前位置众数校验已有的手工视柱。1,411/1,411 位置一致，含右侧 892 颗 L3。再用这个办法定位缺少标注的左侧 L3 及 R7、R8。另查 19 个稀缺的 L1、L2 后，总计请求 5,025 份突触前记录。65 个没有记录的编号在连接图也没有传出边。无位置、未追踪和电位为零分开处理。双眼 R1–R6 的 1,394 颗可追踪细胞中，以向 L1–L3 投射最多的列定位了 1,386 颗。漏掉的视柱未填入虚拟细胞。

|侧|视柱|能定位到 R1–R6 投射的列|直接沿用的光轴|边缘外推|平移次选方案差异中位数|旧线性角度与新估计的中位差|
|---|---:|---:|---:|---:|---:|---:|
""".replace(
        "9,434", f"{len(cols):,}"
    )
    for key in "RL":
        d = v["sides"][key]
        assert d["direct"] + d["extrapolated"] == d["loci"]
        s += row(
            key,
            d["loci"],
            a["census"]["R1-R6_" + key]["columns"],
            d["direct"],
            d["extrapolated"],
            f"{d['alternateShift']['median']:.2f}°",
            f"{d['legacyDifference']['median']:.2f}°",
        )
    s += f"""
**坐标差异**　对照论文代码的手工位置表，右侧 L1、L2、L3、Mi1 的唯一编号全部相符。左侧表的 L2 只有 522/879 完全相同，348 个相差一列，4 个相差两列，5 个在 v1.0 没有指定列。主条件始终使用同一版标记。位置误差不等于神经元沉默。

**光轴来源**　借用 [Zhao 等的雌蝇实测](https://www.nature.com/articles/s41586-025-09276-5)右眼 778 个已匹配方向。按内部格点重叠最大化求整数平移，左眼作镜像。未覆盖的方向用邻近 12 个格点含距离并列值作局部平面延拓。六折留出角度误差中位数 {v['sixFold']['all']['median']:.2f}°，仅反映同一标本内部插值。[Stavenga 整理的另一只雌蝇](https://doi.org/10.1007/s00359-026-01855-9)剔除作者补的一个点后，699 个光轴和上述映射相差中位数 {v['buchner']['difference']['median']:.2f}°。跨眼方向误差较大，不能称作雄蝇实际光轴。

## 层级与极性

[按类型的全部预测、反例和不匹配](flow.json) · [右侧反馈](recurrent_R.json) · [左侧反馈](recurrent_L.json)

按 [Hoeller 等表 S1](https://doi.org/10.1016/j.cell.2026.08.014)右视叶的层级取递增方向，再用原突触数除以接收者从整张图收到的总数。向前最多十次传递。左半球使用对称类型的层级。带符号时使用仓库中每个细胞的递质估计值。前向和保留同层、返向输入的两个图都在同一版 Traced 子集上计算。与原文去掉视叶第一层并补全部分 R7、R8 的方法有差别。

|侧|匹配细胞|递增有向边|递增接触|含同层及返向接触|层表中数量不同的项|
|---|---:|---:|---:|---:|---:|
"""
    for side in "RL":
        g = q["sides"][side]["graph"]
        full = read("recurrent_" + side)["graph"]
        s += row(
            side,
            *(
                f"{d:,}"
                for d in [
                    g["neurons"],
                    g["pairs"],
                    g["contacts"],
                    full["contacts"],
                    len(g["differences"]),
                ]
            ),
        )
    s += """
将 S2 明暗实验按原文分组。下表为方向相符、相反、没有可判别方向的组数，每侧 54 组。第三项包括中位数为零的情况，不能解释成整组细胞都没有活动。输入本身不参与打分。

|输入与读出规则|右|左|
|---|---:|---:|
"""
    for k, title in zip(
        q["views"],
        [
            "未分符号，L1 与 L2 比较",
            "有符号 L1、L2",
            "有符号 L1–L3",
            "加入内感光通道和眼点",
            "只从已定位 R1–R6 传给 L1–L3",
            "外周实接与内感光通道",
        ],
    ):
        groups = []
        for side in "RL":
            z = q["sides"][side]["signs"][k]
            counts = [z["correct"], len(z["reversed"]), len(z["silent"])]
            assert sum(counts) == 54
            groups.append(pair(counts))
        s += row(title, *groups)
    s += """
未分符号时 Mi9、Tm9 两类在 L1 与 L2 上均无差别。作者实现将 L1 不大于 L2 的结果归为 OFF，按此规则两个相同项计为正确，即 45/54。本表单列未判定。LC10a 的预测中 L2 大于 L1，与表中的 ON 归类相反。移动小方块、亮暗长条和全场输入必须分开比较。

## 空间分布

[逐颗视野](fields.csv) · [跨层路径和视野宽度](fields.json) · [逐细胞分区](terminals.json) · [原文交互图](https://reiserlab.github.io/visualpathways/gallery_vpn/pages/LC10a_R.html)

"""
    d = f["R"]["chart"]
    assert d["n"] == 892 and d["body"] == 21065
    s += f"""编号 21065 在 892 个位置的非负路径总权重与原文示例的相关系数为 {d['all']['correlation']:.5f}，水平反转位置后为 {d['all']['mirroredCorrelation']:.5f}。两者峰值均在 ({pair(d['all']['best']).replace(" / ",", ")})。权重和分别为 {d['all']['total']:.5f}、{d['referenceMass']:.5f}，并未逐点重合。这是单个示例在同一解剖来源上的计算复核。

按两种实测光学半高全宽对传入场卷积，穿过峰值位置沿大圆读出半高宽度。右、左分别有 140、135 颗 LC10a。下面给中位数，未将论文汇总的 20° × 20° 生理数据作为拟合目标。

|侧|光学宽度|水平|垂直|无法读出水平 / 垂直|
|---|---:|---:|---:|---:|
"""
    for side in "RL":
        for a0 in f["apertureDegrees"]:
            u, z = [f[side]["width"][d + "_" + str(a0)] for d in ["az", "el"]]
            s += row(
                side,
                f"{a0:.2f}°",
                f"{u['median']:.2f}°",
                f"{z['median']:.2f}°",
                pair([u["unresolved"], z["unresolved"]]),
            )
    all_count = sum(
        v["census"][k] for v in t["sides"].values() for k in ["LO", "AOTU", "other"]
    )
    assert all_count == 251485 and len(t["cells"]) == 275
    s += """
## 突触在哪里

275 颗 LC10a 的原始突触后记录中，可配对的 251,485 个接触按两端编号与整图逐一核对。分视叶 LO 与前视结节 AOTU 统计，另有其他脑区。分区标注与轴突、树突标签不是同一件事。

|侧|LO|AOTU|其余|前十类份额平均绝对偏差，百分点|
|---|---:|---:|---:|---:|
"""
    for side in "RL":
        d = t["sides"][side]
        c = d["census"]
        s += row(
            side,
            c["LO"],
            c["AOTU"],
            c["other"],
            f"{100*d['comparison']['LO']['meanAbsoluteError']:.5f}",
        )
    s += """
前十类与 [Schretter 等图 3b](https://doi.org/10.1038/s41586-024-08255-6)雄性列比较，分母为同侧 LO 的全部已配对输入。该研究使用右侧数据，左侧结果为跨侧比较。位置表、递质方向和时程分别来自不同来源。解剖分布相近不保证对运动刺激的反应正确。
"""
    save("README.md", s)


def dynamics():
    l = read("lamina")
    s = header("分级电位、反馈和环形刺激")
    s += """[光闪与自然亮度序列](lamina.json) · [反馈投射](returns.json) · [全部视柱刺激](spatial.json)

## 时间响应

[Pang 等](https://doi.org/10.1016/j.cub.2024.11.064)图 3B 的分级电位模型包含一个有快、慢两个时间尺度的负反馈。只从公开的强光闪光均值解析求出每型一对输入尺度和一个共享零点。没有重新训练连接网络。测量的是相对荧光，ASAP2f 按电压方向取反。原论文称 20 ms 光闪，作者在 120 Hz 数据上用第 2 至 4 号三个采样表示。下表同样按三个采样复算。每格为暗、亮顺序，均为 R²。

|细胞|膜时间常数 ms|反馈时间常数 ms|高照度|去反馈|直接迁移到低照度|
|---|---:|---:|---:|---:|---:|
"""
    for key, x in l["cells"].items():
        assert x["pulseOrder"] == ["dark", "bright"]
        s += row(
            key,
            1000 * x["tauV"],
            1000 * x["tauY"],
            *(
                pair(f"{n:.3f}" for n in x[k])
                for k in ["highR2", "feedbackOffR2", "lowR2"]
            ),
        )
    s += """
低照度的 L1 暗闪出现负 R²。不能把明处重现当作夜间校准。再使用不参与幅度求解的 2 秒自然亮度序列。表中为 52 个感兴趣区域的均值与模型时程的相关系数平方，仅比较形状。原文的 16.7 ms 映射到最近的 6 个采样，作者的自然刺激笔记本另用 5 个采样。

|延迟 ms|有反馈|去反馈|单纯亮度反相|单区域正相关数|
|---:|---:|---:|---:|---:|
"""
    for x in l["natural"]["samples"].values():
        assert x["feedback"]["r2"] > x["noFeedback"]["r2"]
        s += row(
            f"{x['ms']:.2f}",
            *(f"{x[k]['r2']:.3f}" for k in ["feedback", "noFeedback", "intensity"]),
            x["feedback"]["positiveROI"],
        )
    s += """
## 反馈起点

按同一 L 型经一个中继再返回同型的全部路径计算。每段取接触占比，两段符号的乘积为负时列入负反馈。它可能是来自附近视柱的抑制或去兴奋，具体突触受体未查明。下表按视角分箱给出每型在各距离的贡献占比。真实直接 C3 → R1–R6 → L2 的统计单列，没有以这两段的存在证明完整生理功能。

|侧|通道|0–1°|1–5°|5–10°|10–15°|15–20°|20° 以上|
|---|---|---:|---:|---:|---:|---:|---:|
"""
    route = read("returns")
    sp = read("spatial")
    for side in "RL":
        for k, t in route[side]["return"].items():
            v = t["negative"]["bins"]
            assert len(v) == 6 and abs(sum(v) - 1) < 1e-6
            s += row(side, k, *(f"{x:.1%}" for x in v))
    s += """
|侧|中继|到 R1–R6 的接触|同时能到 L2 的首段接触|R1–R6 个数|到达 L2 个数|
|---|---|---:|---:|---:|---:|
"""
    for side in "RL":
        for k in ["C2", "C3", "Lai"]:
            z = route[side]["outer"]["sources"][k]
            s += row(side, k, z["contacts"], z["via"], z["dest"], z["L2"])
    s += """
## 亮暗与周围刺激

按实测负反馈路径占比分配已标定的反馈项。分配比例为零时只用本列，为 1 时全部按连接分配，0.5 为灵敏度对照。没有负回路的列保留时间反馈。各列均匀受刺激时两种算法应一致。每侧七个等距索引，未按活动大小选取。比较 3 秒光盘及暗盘，圆环外半径为 20°。两种盘的数值是最后一秒的平均相对电位。两项环响应为三秒均值方向与圆盘相反的位置数。

|侧|分配比例|8° 暗盘|20° 暗盘|8° 亮盘|20° 亮盘|10° 内环，暗 / 亮|4° 内环，暗 / 亮|
|---|---:|---:|---:|---:|---:|---:|---:|
"""
    errors = []
    for side in "RL":
        errors.extend(sp[side]["uniform"].values())
        for m in sp[side]["measurements"]:
            late = m["late"]
            b = m["mean"]
            assert len(b) == 7 and all(len(t) == 24 for t in b)
            rev = lambda k: pair(
                [sum(v[k] < 0 for v in b), sum(v[k + 12] > 0 for v in b)]
            )
            s += row(
                side,
                m["mix"],
                *(f"{late[i]:.4f}" for i in [2, 5, 14, 17]),
                rev(9),
                rev(6),
            )
    assert max(errors) < 2e-6
    s += f"""
均匀闪光的最大数值差 {max(errors):.3g}。按连接分配全部反馈后，内半径 10° 的两种极性各有 14/14 反向。4° 时仍不足，尤其是亮刺激。[Freifeld 等](https://doi.org/10.1016/j.neuron.2013.04.024)报告的是活体钙信号，这里比较方向，不能把电位当作实测荧光。

对照 [Henning 等](https://doi.org/10.7554/eLife.108529)的 C2、C3 干预，另测全场静态亮度线性传播。下面的量为 Mi1 的平均相对变化。切断只停止该群传出，不改变其他神经元及分母。C2 与 C3 的局部电位仍可能变化。

|侧|未切断|去 C2|去 C3|两者都去|恢复|
|---|---:|---:|---:|---:|---:|
"""
    for side in "RL":
        a = read("recurrent_" + side)["intensity"]
        assert (
            a["none"] == a["restored"] and a["none"]["C2"] > 0 and a["none"]["C3"] > 0
        )
        s += row(
            side,
            *(f"{a[k]['Mi1']:.5f}" for k in ["none", "C2", "C3", "both", "restored"]),
        )
    s += """
两侧 C2 切断时 Mi1 的 ON 响应均增强。没有由这个上游效应推断 LC10a 已能区分目标尺寸。
"""
    save("TIMING.md", s)


def tuning():
    t = read("tuning")
    motion = read("motion")["scans"]
    later = read("lateral")
    p = read("profile")
    b = read("branches")
    assert len(later) == 12 and len(motion) == 36
    s = header("LC10a 对移动矩形大小的响应")
    s += """[实测曲线的读数](tuning.json) · [首次模型与变体](motion.json) · [分配反馈](lateral.json) · [区域拆分](branches.json) · [运动噪声对照](profile.json)

**没有通过。** 有解剖连接且能产生光响应，仍然会对过大的移动块反应过强。快速和慢速刺激均有相反排序。因此不把该模型接管局部求偶追逐，也不能用其活动宣布识别成功。

## 参考曲线

[Schretter 等](https://doi.org/10.1038/s41586-024-08255-6)测右眼 LC10a，7 颗神经元、5 只雄蝇。图 3a 以 100°/s 移动暗矩形。读取 PDF 中 49 份平均轨迹的峰值，减去前 24 个采样的均值，使用前 48 点为基线的结果另存为敏感性检查。扩展图 2d 的 50°/s 只有 25 格等值区，从印刷颜色条找最近值，精度较低。各取相对峰值，不能视作 74 只独立动物或原始电压。

|速度 °/s|格数|实测图峰值所在的宽 × 高 °|模型峰值宽 × 高 °|秩相关|
|---:|---:|---|---|---:|
"""
    for key in ["fast", "slow"]:
        ref = t[key]
        a = ref["normalized"]
        sizes = ref["degrees"]
        assert len(a) == len(sizes) and all(len(r) == len(sizes) for r in a)
        where = [
            f"{x} × {y}" for y, r in zip(sizes, a) for x, v in zip(sizes, r) if v == 1
        ]
        first = next(
            m
            for m in motion
            if m["side"] == "R"
            and m["version"] == "layers"
            and m["case"] == "base"
            and m["speed"] == ref["speed"]
        )
        candidate = first["results"]["lamina_half12"]
        s += row(
            ref["speed"],
            ref["n"],
            "、".join(where),
            f"{candidate['width']} × {candidate['height']}",
            f"{candidate['rho']:.3f}",
        )
    s += """
上述模型列取从 L1、L2 输入并半波整流的右侧递增路径，不是事后挑选的最佳成绩。按传入场峰值居中逐个细胞给图像，求逐细胞的正峰值再平均。单独只用原始 R1–R6 投射，再分别组合两个输入模型、是否在 L1 和 L2 施加半波整流、是否加入持续的暗正向 L3 代理。图像光强是输入，没有角速度或目标位置传到这些细胞。每种方案对照全部尺寸。角度网格仅沿模拟扫动方向进行线性插值。

## 排查

|变体|比较次数|正相关次数|最低 ρ|最高 ρ|
|---|---:|---:|---:|---:|
"""
    cases = dict(
        base="递增路径",
        alternate="替代光轴",
        halfStep="半度采样",
        reversed="运动反向",
        dimAperture="暗适应光学宽度",
        longer="延长扫动距离",
        noFeedback="撤去时间反馈",
        held="保留同层与返向，输入层固定",
        returned="允许信号传回输入层",
    )
    allscores = []
    for key, title in cases.items():
        vals = [
            a["rho"]
            for m in motion
            if (m["case"] if m["version"] == "layers" else m["version"]) == key
            for a in m["results"].values()
        ]
        assert len(vals) == 32
        allscores += vals
        s += row(
            title,
            len(vals),
            sum(v > 0 for v in vals),
            f"{min(vals):.4f}",
            f"{max(vals):.4f}",
        )
    assert len(allscores) == 288
    s += """
这里每行含两侧、两个速度和八种通路。只在右侧有对应的活体记录，左侧是同源敏感性检验。相关取 Spearman ρ。另把前一项实验证实有周围抑制的空间反馈接入。每侧 7 颗作初试，其余全部细胞单独报告。下表为每个条件在四种 L 输入组合上的范围。初始解剖例示及数据排查已观察过全体细胞，不能当成盲法的动物实验。

|侧|速度 °/s|空间反馈份额|初试 7 颗 ρ|其余细胞数|其余细胞 ρ|
|---|---:|---:|---|---:|---|
"""
    for r in later:

        def bounds(k):
            v = [q["rho"] for q in r[k]["scores"].values()]
            assert len(v) == 4
            return f"{min(v):.3f} 至 {max(v):.3f}"

        assert r["discovery"]["count"] == 7 and r["validation"]["count"] == (
            133 if r["side"] == "R" else 128
        )
        s += row(
            r["side"],
            r["velocity"],
            r["mix"],
            bounds("discovery"),
            r["validation"]["count"],
            bounds("validation"),
        )
    s += """
## 视叶与前视结节

从视叶实际落点重新计算末端传入，先不允许 LC10a 成为中间节点，再独立检查前视结节的单次返回和迭代返回。直接的 LC10a 互连与经一个中继返回的投射不重复记账。这里的线性闭环只是静态近似，没有把输出当作原始动作电位。

|侧|LO 接触总数|能映射入视叶模型|末端兴奋性|末端抑制性|符号未定|
|---|---:|---:|---:|---:|---:|
"""
    for side in "RL":
        z = b[side]
        e, i = z["excitatory"]["contacts"], z["inhibitory"]["contacts"]
        assert e + i + z["unsigned"] == z["contributing"]
        s += row(side, z["available"], z["contributing"], e, i, z["unsigned"])
    s += """
|细胞群|进入中继的接触数|返回接触数|同侧平均权重，右 / 左|跨侧平均权重，右 / 左|
|---|---:|---:|---:|---:|
"""
    for k in ["LC10a", "TuTuA_2", "TuTuA_1", "AOTU042"]:
        z = b["AOTU"]["relays"][k]
        s += row(
            k,
            z["up"] if k != "LC10a" else "直接",
            z["down"],
            *(
                pair(f"{p[side]['lateral'][k][mode]:.6f}" for side in "RL")
                for mode in ["ipsi", "contra"]
            ),
        )
    s += """
## 用另一份实测运动剖面检查强度

[Ribeiro 等图 5I](https://doi.org/10.1016/j.cell.2018.06.020)记录混合 LC10 群的运动噪声相关，不能等同于 LC10a 细胞或静态亮暗响应。读取原图中心五点。在等幅 ON、OFF 瞬变假设下，解析计算全组共享的一对换算量，未改任何单条接触数。先从右侧估计，原样用于左侧，另报告直接用左侧重算的差异。此处不使用下游轨迹。末端递质符号和整条路径符号的含义不同。

|分组|右侧抑制相对兴奋比|左侧重算|右侧逐点留一范围|
|---|---:|---:|---:|
"""
    for k, label in [("path", "整条路径符号"), ("lobe", "视叶末端"), ("hub", "前视结节反馈")]:
        z = p["R"]["stats"][k]
        w = z["leaveOut"]
        s += row(
            label,
            f"{z['ratio']:.3f}",
            f"{p['L']['stats'][k]['ratio']:.3f}",
            f"{min(w):.3f} 至 {max(w):.3f}",
        )
    s += f"""
原始反馈矩阵谱半径 {p['R']['spectralRadius']:.3f}。按运动剖面推定的中枢增益使其达到 {p['R']['stats']['hub']['closedRadius']:.3f}，大于 1。该线性循环不稳定，保留单次传递对照，拒绝循环应用。下表列各个稳定模型和切断实验的尺寸排序。移除的是中枢返回投射，感受野位置保持固定。重接后与干预前矩阵逐项核对。

|区域计算|右眼 ρ 范围|左眼 ρ 范围|
|---|---|---|
"""
    for k, title in [
        ("lobe", "视叶"),
        ("single", "一次返回"),
        ("pathScale", "按整条路径换算"),
        ("lobeScale", "按视叶末端换算"),
        ("hubScale", "中枢一次返回换算"),
        ("closed", "原始循环"),
        ("removeAOTU042", "去 AOTU042"),
        ("removeLC10a", "去 LC10a 互连"),
        ("removeTuTuA_1", "去 TuTuA_1"),
        ("removeTuTuA_2", "去 TuTuA_2"),
    ]:
        bounds = []
        for side in "RL":
            z = p[side]["tests"][k]
            v = [r["rho"] for q in z.values() for r in q.values()]
            assert len(v) == 8
            bounds.append(f"{min(v):.4f} 至 {max(v):.4f}")
        s += row(title, *bounds)
    s += """
空间配准、早期负反馈、末端分区和群体增益的诊断均不能单独推断实际运动选择。还缺少对多种中间神经元释放、分区电压与运动选择性的同步验证。
"""
    save("TUNING.md", s)


if __name__ == "__main__":
    anatomy()
    dynamics()
    tuning()
    print(
        "Checked site assignment, flash responses, 54-class polarity, 275 LC10a fields and all tuning conditions"
    )
