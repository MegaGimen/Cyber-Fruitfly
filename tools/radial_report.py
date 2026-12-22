"""Generate the tables directly from all saved rows. Running with --check
does not regenerate data, change any upstream threshold or modify a report."""
from pathlib import Path
from statistics import mean, median
from collections import Counter
import sys, json, hashlib, math
import numpy as np
from scipy.stats import spearmanr

root = Path(__file__).resolve().parents[1]
dest = root / "results/unified/radial"


def read(name):
    return json.loads((dest / (name + ".json")).read_text())


def write(name, s):
    p = dest / (name + ".md")
    s = s.strip() + "\n"
    if "--check" in sys.argv:
        assert p.read_text() == s, p
    else:
        p.write_text(s)
    print("OK", name)


def pct(x):
    return f"{x:.2%}"


def row(*vals):
    return "| " + " | ".join(str(k) for k in vals) + " |\n"


def select(data, **keys):
    return [x for x in data if all(x.get(k) == v for k, v in keys.items())]


def one(data, **keys):
    p = select(data, **keys)
    assert len(p) == 1, (len(p), keys)
    return p[0]


def span(v):
    return f"{min(v):.3f}–{max(v):.3f}"


def motion():
    a = read("anatomy")
    channels = {
        k: d for k, d in a["channels"].items() if isinstance(d, dict) and "total" in d
    }
    c = sum(x["used"] for x in channels.values())
    m = sum(x["total"] for x in channels.values())
    assert c == 1806412 and m == 1807941
    j = a["geometry"]
    n = j["lobula"]["LPLC2"]
    assert (
        n["allFour"] == 178
        and sum(v["contacts"] for v in n["arms"].values()) + 14 == 112941
    )
    gradient = j["gradient"]
    z = read("layers")
    assert z["T"]["sites"] == 112941 and z["LPi"]["sites"] == 15916
    assert len(j["withoutAnchor"]) == 1 and a["source"]["checkTm4"] == {
        "1": 62,
        "0": 128,
        "4": 1,
    }
    d = read("direction")["experiments"]
    assert d["intact"]["total"] == d["restored"]["total"]
    script = read("oracle")
    q = max(script["absoluteMax"].values())
    assert q < 1e-10
    s = f"""# 复眼亮度怎样传到扩张感受细胞

[观察室](https://megagimen.github.io/Cyber-Fruitfly/?scene=loom) · [总览](README.md) · [试验约定](../../../radial/PLAN.md) · [原始位置和计数](anatomy.json)

**在 24° 周期、1 Hz 漂移光栅下，{d['intact']['total'][0]:,} / 13,580 颗 T4 或 T5 的基频电位变化在预期方向上更大。** 这些是同一份雄性标本里的不同细胞。没有用行为轨迹训练，也不能换算成活体成功率。

## 从光到视柱

[头部光心](../../../tools/radial_head.py)来自 FlyBody。头部位置与眼睛一起变化。[相机](../../../radial/camera.mjs)用左右眼 879 和 892 个方向找最近的表面，再按同眼内半高全宽 7.7° 的孔径积分。光强为相对量，天空为 1，地面 0.39，墙 0.28，食水表面均为 0.22，同伴的头胸腹以近似体积代替。这里没有色觉、反射水面、散射和复眼肌运动。另有 4,030 个能配准的全图感受器和 77 个缺坐标的条目，缺失位置不补造信号。全图脉冲仅在雄性有同伴等条件下运行。

[九类传入](../../../tools/radial_data.py)在这个投射中有 {m:,} 个接触，{c:,} 个能使用，共缺 {m-c:,} 个。CT1 依接触所在的视柱分区，不能按胞体侧合并。对缺少列标的 Tm 细胞，用突触所在列的众数推断。用 191 颗有标注的右眼 Tm4 回查，128 颗完全相符、62 颗相差一格、1 颗差四格。T5a 的 bodyId 152777 对应本地图索引 107576。它有其它来源的 45 个接触，所选传入为零。该细胞通向 LPLC2 的 14 个接触仍在 112,941 个解剖接触内，计算运动输入方位时只使用其余 112,927 个。

| 上游 | 原接触 | 有位置可用 | 涉及的运动细胞 |
|---|---:|---:|---:|
"""
    for k, v in channels.items():
        s += row(k, v["total"], v["used"], v["targets"])
    s += """
## 两种运动模型

[离线电导模型](../../../tools/radial_voltage.py)采用 [Ramos-Traslosheros 与 Silies](https://doi.org/10.1038/s41467-021-24986-w)的传入时间滤波及电导参数。将树突简化为被动单区室。按每颗细胞的实际输入几何计算，类型标记只用于规定预期方向。刺激长 6 秒，后 3 秒比较基频振幅。所有干预和原始分类数见[逐类记录](direction.json)。

| 条件 | 预期方向基频更大 | 比例 |
|---|---:|---:|
"""
    for k, label in [
        ("intact", "24°，1 Hz"),
        ("phase", "改变相位"),
        ("slow", "0.5 Hz"),
        ("fast", "2 Hz"),
        ("faster", "4 Hz"),
        ("narrow", "12° 周期"),
        ("wide", "48° 周期"),
        ("cutCT1", "断 CT1"),
        ("cutMi4", "断 Mi4"),
        ("cutMi9", "断 Mi9"),
        ("cutTm9", "断 Tm9"),
        ("coincident", "传入位置重合"),
        ("permuted", "同眼内打乱空间位置"),
        ("restored", "恢复原图"),
    ]:
        s += row(label, d[k]["total"][0], pct(d[k]["total"][0] / 13580))
    s += f"""
[在线模型](../../../radial/motion.mjs)采用 [Ammer 等的三输入近似](https://doi.org/10.1038/s41593-023-01443-z)，先利用局部亮度变化及快慢通道形成方向敏感信号，再通过 751 颗 LPi 细胞及其相互抑制传到 185 颗 LPLC2。接触数决定同类传入的相对大小。膜时间、归一化、传入转换和删减的成分另见[计算约定](../../../radial/PLAN.md)。上表属于离线模型，不能把该命中数计到在线模型名下。

## 局部扩张和位置

[实蝇研究](https://doi.org/10.1038/nature24626)支持 LPLC2 对向外运动的选择性。按输入几何，{n['allFour']}/185 颗的四组中心全部具有向外的偏移。按每个接触的层位标注，{z['T']['allFour']}/185 颗都有四层传入。两者统计口径不同。[分层表](layers.json)中的 112,941 个运动接触有 {z['T']['byLayer'][0]} 个缺层位，15,916 个 LPi 接触有 {z['LPi']['byLayer'][0]} 个缺层位。未知层位保留分母，不擅自指定树突。

| 标本侧别 | LPLC2 数 | 仰角与巨纤维接触数的秩相关 | 上半视野中位数 | 下半视野中位数 |
|---|---:|---:|---:|---:|
"""
    for side in "LR":
        g = gradient[side]
        p = g["GF"]
        s += row(side, g["n"], p["rho"], p["above"], p["below"])
    s += """
这一方向与[背腹连接梯度](https://doi.org/10.1038/s41586-025-09037-4)一致。模型没有给上方目标额外权重。四组局部信号相乘取自[计算假说](https://doi.org/10.1016/j.isci.2023.106337)的简化版。它过度压制弱刺激和窄臂输入。[多种整合方式](branches.json)、[池化对照](loom.json)、[不同速度和方位](sweep.json)及[指示剂时间滤波](indicator.json)均保留。

| 半径 / 速度 ms | 暗盘扩张 | 亮盘扩张 | 退远 | 同步变暗 | 暗盘峰值相对末帧 ms |
|---:|---:|---:|---:|---:|---:|
"""
    test = read("sweep")
    assert len(test) == 83
    for t in range(0, 20, 4):
        block = test[t : t + 4]
        assert [v["task"]["kind"] for v in block] == ["dark", "bright", "recede", "dim"]
        s += row(
            block[0]["task"]["rv"],
            *[f"{v['records'][0]['local']:.5g}" for v in block],
            block[0]["records"][0]["when"],
        )
    front = [test[0]] + [test[i] for i in range(20, 72, 4)]
    better = sum(
        test[t]["records"][0]["local"]
        > max(test[t + 1]["records"][0]["local"], test[t + 2]["records"][0]["local"])
        for t in range(20, 72, 4)
    ) + int(
        test[0]["records"][0]["local"]
        > max(test[k]["records"][0]["local"] for k in [2, 3])
    )
    errors = [k["records"][0]["degree"] for k in front]
    cuts = {
        x["task"]["cut"]: x["records"][0]["local"] for x in test if "cut" in x["task"]
    }
    s += f"""
表中取离刺激中心最近的 5 颗细胞的平均活动峰值。参考点为右侧 35°。连同这个点的 14 处方位，暗盘扩张有 {better}/14 强于退远和同步变暗。累积活动最大的单细胞偏角误差中位数 {median(errors):.2f}°，最大 {max(errors):.2f}°。切断 T5、LPLC2 后，参考点近五颗峰值分别为 {cuts['T5']:.4g}、{cuts['LPLC2']:.4g}，恢复后 {cuts['restored']:.4g}。峰值随速度变化不完全符合成像，不能以方位符合代替时程检验。

[独立数值核对](oracle.json)用 {script['samples']} 帧逐项比较 Python 与浏览器实现的 {script['scalars']:,} 个数，最大绝对差 {q:.3g}。这项核查覆盖运动、跨层抑制和分支整合。它检验两份程序的一致性。
"""
    write("MOTION", s)


def receptors():
    sites = read("lc4_sites")
    x = read("terminal_streams")
    E = read("endings")
    mix = read("merged")
    assert (
        sites["verified"] == 305573 == sum(v["sites"] for v in sites["matrix"].values())
    )
    assert (
        E["direct"] + E["eligible"] + E["excluded"] == sites["matrix"]["PVLP"]["sites"]
    )
    assert E["excluded"] == 1111 and len(E["entries"]) == 338
    t = read("turner")
    samples = t["signals"]
    resp = read("retina")["records"]
    assert len(resp) == 33 and all(q["assay"] == q["restore"] for q in resp)
    text = f"""# LC4 的输入、位置和亮度适应

[总览](README.md) · [实验约定](../../../radial/PLAN.md) · [小叶和中央末端的全部统计](lc4_sites.json) · [独立成像参照](turner.json)

**变化后不再活动的画面可以重新达到静息水平。突变的整屏闪光仍然误报。** 新的局部模型接入了更多实际接触，跨刺激的相似性仍然较弱。不能把这个结果算作生理复现。

## 先按位置区分输入

在同一只雄性 MaleCNS 标本中，将 126 颗 LC4 的突触后位置逐对对回原始矩阵，共 {sites['pairs']:,} 个细胞对、{sites['verified']:,} 个化学接触。其中视叶小叶区（LO）269,892 个，中央脑的腹外侧后脑区（PVLP）33,443 个，其他区域 2,238 个。位置取实际突触处的标签。接触数没有给出电导、电压、神经肽释放量或电突触强度。

| 侧别 | 小叶接触 | 找到匹配的上游细胞 | 能回溯到 L1/L2 的细胞 | 关联接触 | T5 直接接触 | LPLC2 直接接触 |
|---|---:|---:|---:|---:|---:|---:|
"""
    for k in "LR":
        a = x[k]
        r = mix["info"][k]["counts"]
        text += row(
            k,
            a["raw"],
            a["count"],
            a["located"],
            a["contacts"],
            sum(v for n, v in r.items() if n.startswith("T5")),
            r["LPLC2"],
        )
    text += f"""
[分型表](terminal_streams.json)保留所有能匹配的末端。上游依[分层传播](../optic/README.md)回溯至多 9 次投射，接触数除以接收细胞的全部输入，每次保留来源递质符号。再加入最后一次到 LC4 的实际投射。为避免重复，排除 LC4 自身回流。在[合并计算](merged.json)中撤去 {mix['T']:,} 个 T5 末端和 {mix['L']:,} 个 LPLC2 末端的直接线性估计，改为读取这些相同编号细胞的在线活动。经其他细胞的间接路径仍然线性化。末端按原接触数求和，其前的电压和释放换算是模型估计。

[中央末端](endings.json)中 {E['direct']:,} 个接触来自 LC4 自身同类，{len(E['entries'])} 颗中继有 {E['eligible']:,} 个返回接触，另外 {E['excluded']:,} 个计入分母。以往一帧的同类活动和更早一帧的经中继输入分别计算。PVLP024 的三颗候选接收 {E['groups']['PVLP024']['input']:,} 个来自 LC4 的接触，返回 {E['groups']['PVLP024']['out']:,} 个。递质预测为抑制性，关掉这些输入的变化量很小。[分区分母及断路对照](loop.json)中未加入新的运动支路。跨两侧的连接不能直接认定为已知的视觉抑制通路。

## 对照成像

[Turner 等](https://doi.org/10.7554/eLife.82587)图 3A、3D 测的是雌蝇左侧投射末端钙信号。读出两幅 ChAT 图和一幅对 LC4 更具选择性的 Split-GAL4 图。图上为跨动物平均后的轨迹。先按各自基线取峰，再在图内归一化。两幅重复绘制的 ChAT 曲线在 30 个刺激上的峰值秩相关为 {t['replotRank']:.3f}，同一组动物不能重复算为独立验证。ChAT 和 Split-GAL4 两种标记的相关为 {t['labellingRank']:.3f}。这些是[矢量图估计](../../../tools/loom_reference.py)，没有取得 [Dryad 的逐试次数据](https://doi.org/10.5061/dryad.h44j0zpp8)。

复现[刺激顺序和参数](https://github.com/ClandininLab/visprotocol/blob/34e59b221bc96e3f73d2b97d4178ac5a75619a35/visprotocol/protocol/mht_protocol.py)及[圆盘扩张函数](https://github.com/ClandininLab/flystim/blob/bcc8f3e106544444e3442396b14b817df98937fd/flystim/trajectory.py)。每次从均匀灰色稳态开始，3 秒刺激，1.5 秒恢复。实际显示器近似为正前方 140° × 60°。使用 360 ms 指示剂时间滤波，仅读出左侧群体，不回送神经元。用同一只标本比较 30 种刺激的排序。另测原文未画的全场明暗闪光和空白，原文报告均匀闪光没有引起视小球响应。

| 模型和断路 | 与 ChAT 的 ρ | 与 Split 的 ρ | 扩张峰值 5 / 20 / 100 ms | 暗闪峰值 | 亮闪峰值 | 暗闪维持至 3 秒时的活动 |
|---|---:|---:|---|---:|---:|---:|
"""
    for key, name in [
        ("initial", "固定初始电位"),
        ("assay", "新输入和反馈"),
        ("noTlink", "断 T5 直连"),
        ("noLlink", "断 LPLC2 直连"),
        ("noFeedback", "断 PVLP 内回路"),
        ("PVLP024", "断 PVLP024"),
        ("part", "仅用终末区分母"),
        ("raw", "两个运动通道不定标"),
        ("restore", "恢复"),
    ]:
        y = [v[key][0] for v in resp]
        coeff = [
            spearmanr(y[:30], samples[k]["relative"]).statistic
            for k in ["LC4_ChAT", "LC4_split"]
        ]
        text += row(
            name,
            *[f"{v:.3f}" for v in coeff],
            " / ".join(f"{v:.4f}" for v in y[17:20]),
            f"{y[30]:.4f}",
            f"{y[31]:.4f}",
            f"{resp[30][key][3]:.3g}",
        )
    text += """
末列为瞬时归一化群体活动，其余峰值为指示剂代理，均不能解释为毫伏或实测荧光百分比。5 ms 快速刺激在 10 ms 步长下尤其容易错过最后阶段。图中两种标记在三种速度里均以 20 ms 最高，合并版以 100 ms 最高。短时误报、尺寸与速度关系以及相关性下降都是保留的失败。

## 三步排查

1. [原分层图](display.json)和[换眼定标](display_left.json)各 45 组条件。启动瞬间冻结的基线换成 [Pang 等](https://doi.org/10.1016/j.cub.2024.11.064)反馈式中的慢状态，按符号对应的系数换回稳态电位，作为局部活动参考。这一换算是待检验的生理假说。另有 1 秒、20 秒滤波和基于真实两跳负反馈的周边拮抗。长时残留减小，单纯加强周边抑制仍不能通过闪光对照。
2. [逐颗计算上游](cells.json)检验 20 种输入与换算。包括 [T2 明暗响应](https://pmc.ncbi.nlm.nih.gov/articles/PMC7210872/)启发的极性整合。把所有中继的负电位截成零会降低与实测的相似性。第一轮将 53 颗递质不确定的细胞、137 个接触视作正负二值，交叉核对发现约 0.000002 的偏差。保留[第一轮](cells_binary.json)和修正后的连续系数。
3. [在线计算的 33 组对照](retina.json)与[对应实现](../../../radial/terminal.mjs)。先按单独的右眼 45°、40 ms 参考刺激得出各群单细胞活动单位。进入 LC4 的光学项沿用 16.7 ms 的感受延迟，内部中继按 10 ms 一拍。起飞率、吞咽量或行为标签均未参与定标。LPLC1、LPLC4 等分支仍保留早先的简化感受器。
"""
    write("LC4", text)


def descending():
    q = read("array")["table"]
    g = read("crossed")
    sel = [
        r
        for r in g
        if not r["hold"]
        and r["input"].get("mode") == "dark"
        and abs(r["input"]["az"]) == 45
    ]
    assert len(sel) == 8 and len(g) == 56
    frac = []
    for v in sel:
        x, y = sorted(v["relay"]["none"]["peak"])
        frac.append(x / y)
    s = f"""# 同侧偏好、跨侧反应和中足运动神经元

[总览](README.md) · [试验设计](../../../radial/PLAN.md) · [固定图像阵列](array.json) · [双眼实验](crossed.json)

**前后方位偏好有部分支持，跨眼不变性没有复现。** 同一只雄性标本，固定眼位，测局部投射在刺激后的反应。控制器只能得到每个视柱的光强，不能读取方位标签。

## 三个竖排暗盘

依据 [Dombrovski 等图 3 及扩展图 4](https://doi.org/10.1038/s41586-022-05562-8)，把竖排三圆的平面下倾 20°。各圆从 0° 以每秒 500° 增至直径 30°。按各颗细胞始末对应的接触数求和，积分前 150 ms。表中是每种同侧接收神经元在 70° 相对 32.5° 的输入积分比，每侧各一颗。

| 标本侧别 | DNp02 | DNp11 | DNp04 | 巨纤维 GF |
|---|---:|---:|---:|---:|
"""
    for sign0, side in [(-1, "右"), (1, "左")]:
        t = [
            one(q, az=az * sign0, tilt=20, arm="intact")["sums"]
            for az in [32.5, 45, 57.5, 70]
        ]
        s += row(
            side,
            *[f"{t[-1][k]/t[0][k]:.3f}" for k in ["DNp02", "DNp11", "DNp04", "GF"]],
        )
    s += f"""
DNp02 在两端更偏前，DNp11 更偏后。中间四点并非都严格单调。此项测的是突触输入，不能直接解释为动作电位数或跳向。大于 70° 的结果另列为外推。

## 左右分别刺激

[实蝇电生理](https://doi.org/10.1242/jeb.244790)中，单侧扩张在同一颗巨纤维上能引起两边相近的峰值和时序。在模型里，用 10° 增至 63° 的单个暗盘，并把另一侧单独测试。这里用原 LC4 线性投射、四分支 LPLC2 和[化学中继](relays.json)。信号单位为接触数加权的相对活动峰值。早期基线模型的 [Python 和 JS 核查](lc4.json)在匹配刺激上的最大差为 {max(x['delta']or 0 for x in g):.3g}。

| 方向 | 半径 / 速度 ms | 直接同侧 | 加中继同侧 | 加中继对侧 | 去 PVLP151 后对侧 | 对侧 / 同侧 |
|---|---:|---:|---:|---:|---:|---:|
"""
    for r, u in zip(sel, frac):
        i = int(r["input"]["az"] > 0)
        d = r["relay"]
        s += row(
            "左" if i else "右",
            r["input"]["rv"],
            f"{d['noRelay']['peak'][i]:.2f}",
            f"{d['none']['peak'][i]:.2f}",
            f"{d['none']['peak'][1-i]:.2f}",
            f"{d['PVLP151']['peak'][1-i]:.2f}",
            pct(u),
        )
    paths = read("paths")["series"]
    assert paths["restore"] == paths["intact"] and len(paths["intact"]) == 10
    s += f"""
对侧只有同侧的 {pct(min(frac))} 至 {pct(max(frac))}。[扩至十跳](paths.json)的独立图检验，在 165,122 颗细胞上按接收者所有输入归一化，计入兴奋、抑制和多条路径，仍然没有恢复对称。例如右侧 LC4 向两颗 GF 的累计有符号作用为 {paths['intact'][-1]['LC4_R'][0]:.2f} 和 {paths['intact'][-1]['LC4_R'][1]:.2f}。这是线性路径和，不是实测膜电位。电突触、递质受体、远端整合和对侧视觉中继都可能影响结果。没有把两侧活动简单复制。

## 揭开两个绕过整合的地方

[原来的 80 场测量](launch.json)把额外 22 颗候选下行神经元与视觉投射接通。[逐条表](launch_map.json)含 9,944 个接触，其中 LPLC2 到两颗 DNp103 合计 5,065 个。外部暗影能驱动这些细胞，但八个原有暗影初态首次飞行仍为 70 ms，饱足开阔地的四个初态仍都没有飞行。早期暗影使用的是旧模型的外部刺激量，不能与新复眼下自由运动的物理物体合并统计。

[图 20 的解剖假说](https://pmc.ncbi.nlm.nih.gov/articles/PMC13384506/)提供了八颗长模式候选下行神经到腿部的另一组路径。[逐一核对](ventral.json)发现投射数据里有三组连接未在前一版实时计算中使用，共 1,351 个接触。此次接回 AN18B001 的 695 个、AN05B006 的 343 个和三类腿中继的 313 个。后一组中有 311 个来自 DNp11。已经接通的 AN19B001 与直接 TTMn 投射没有重复累计。

旧实现分别算慢、快两路的 TTMn 活动再取较大值。现在将慢支路电流滤波，下一拍与快速化学传入及电耦合共同进入同一颗 TTMn，再使用原来的快速阈值。IN21A026、IN21A027 到 TTMn 的 820 个接触采用文中提出的净兴奋假说，同时试了通用的抑制符号。受体符号仍缺直接测量。IN07B023 通过其它细胞间接影响输出。

[388 场配对干预](convergence.json)中，加入中继使活动可测，但 23 个完整条件的终点都与补接前相同。后方视野另有[224 场](rear.json)，仍没有持续飞行。下一步定位至[中足和振翅](BODY.md)。
"""
    assert len(read("launch")) == 80
    assert len(read("convergence")["rows"]) == 388
    assert len(read("rear")["rows"]) == 224
    for v in select(read("convergence")["rows"], arm="intact"):
        assert (
            v["end"]
            == one(read("coupled")["rows"], trial=v["trial"], arm="intact")["end"]
        )
    assert (
        sum(
            read("ventral")["counts"][k]["synapses"]
            for k in ["long>legIN", "long>lower", "long>inhibit"]
        )
        == 1351
    )
    write("DESCENDING", s)


def muscles():
    controls = read("coupled")["rows"]
    assert len(controls) == 250
    stages = read("power")
    assert len(stages) == 234
    k = read("rig")
    assert len(read("terminal")["data"]) == 64 and k["corrected"]["n"] == 0
    assert k["uni"] == [[142900, 1, 0, 1], [146333, 0, 1, 0]]
    s = """# 伸腿、承重与翼力

[复眼与起跳](https://megagimen.github.io/Cyber-Fruitfly/?scene=loomLeft) · [试验约定](../../../radial/PLAN.md) · [完整记录](stance_active.json)

**在 39 个动态初态中，只有两次达到原定飞行标准。两次起飞均没有中足蹬地冲量。** 单次跳起、动力肌放电和持续飞行分开记录。物体不追踪成虫，控制器没有收到开始时间、目标距离或动作指令。

## 从实验光场到自由运动

[外轨球的早期 48 场试算](body.json)先换了 LPLC2 传入。可见运动球能激活局部感受器，六个完整条件都没能飞起。随后加入 LC4。箱外圆盘沿轴向运动。从箱体原点看，起始视直径为 15°，止动时为 90°，实际眼位按每一帧的身体重算。仰角 45° 和半径速度比 8、14、40、70、140 ms 取自 [von Reyn 等](https://doi.org/10.1038/nn.3741)的自由行为试验。另有两个新初态和六个球的条件。[前侧与外轨共 250 场](coupled.json)。

| 处理 | 试验数 | 有动力肌脉冲 | 有中足跳肌脉冲 | 确认飞行场次 | 最高 mm |
|---|---:|---:|---:|---:|---:|
"""
    for arm, label in [
        ("intact", "局部模型完整"),
        ("stop", "同初态物体静止"),
        ("T5", "断 T5"),
        ("LC4", "断 LC4"),
        ("LPLC2", "断 LPLC2"),
        ("gf", "断巨纤维"),
        ("long", "断 8 颗慢支路下行"),
        ("TTMn", "断中足跳肌运动神经"),
    ]:
        v = select(controls, arm=arm)
        s += row(
            label,
            len(v),
            sum(q["peak"]["ifm"] > 0 for q in v),
            sum(q["peak"]["tdt"] > 0 for q in v),
            sum(q["flights"] > 0 for q in v),
            f"{max(q['peak']['z']for q in v):.3f}",
        )
    s += """
## 足先落下还是翅先发力

[234 场动力肌试验](power.json)增加两侧各四个方位、两种速度的 16 个条件，合计 39 个输入。每组是同一个体复制到不同初态的配对仿真。采用[共同前级输入的解剖证据](https://pmc.ncbi.nlm.nih.gov/articles/PMC11356479/)和[异步肌成对记录](https://pmc.ncbi.nlm.nih.gov/articles/PMC1449689/)，把原本只对 10 颗 DLMn 使用的[电导模型](https://doi.org/10.1038/s41586-023-06099-0)也用于 14 颗 DVMn。DVMn 的通道参数是移用的假说，电耦合只在敏感性试验里打开。未以最高起飞率选择耦合强度。

| DVMn 处理 | n | 翼力超过体重 | 确认飞行 | 左前 45°、8 ms 时 DLMn / DVMn 首脉冲 ms |
|---|---:|---:|---:|---|
"""
    for arm, label in [
        ("oldDvm", "原积分阈值"),
        ("common", "共用通道方程"),
        ("dvmGap", "另加同侧电耦合"),
        ("noTransient", "去一项启动暂态"),
        ("fine", "积分步长从 0.1 到 0.05 ms"),
        ("static", "静止物体"),
    ]:
        v = select(stages, arm=arm)
        ti = one(v, index=10)["times"]
        s += row(
            label,
            len(v),
            sum(q["above"] > 0 for q in v),
            sum(q["flights"] > 0 for q in v),
            f"{ti.get('dlm','—')} / {ti.get('dvm','—')}",
        )
    assert [r["index"] for r in stages if r["arm"] == "common" and r["flights"]] == [
        r["index"] for r in stages if r["arm"] == "fine" and r["flights"]
    ]
    s += f"""
在表中所指的例子里，身体在第 90 ms 一帧跳起，第 130 ms 一帧已再次着地。DVMn 首脉冲从 159 ms 提前到 128 ms，升力建立仍晚。DLMn 与 DVMn 的时刻按 1 ms 记录，整身按 10 ms 采样，分辨不了实蝇短于 7 ms 的逃逸模式。飞行判据沿用[同一记录器](../../../observe/world/flights.mjs)，包括翼振量大于 0.25、无支撑、至少五个采样、抬高 0.75 mm 和平均上升力不低于体重的三成。短暂接触按原定义合并。

## 先求足位，再算地面冲量

原有转肌回路算出了基节偏置，观察室漏传了这两个数值，跳跃时总有向前的水平分量。现在用同一份身体几何计算复眼、足位和画面。按 [Card 与 Dickinson 图 2](https://pubmed.ncbi.nlm.nih.gov/18760606/)的质心与中足相对位置，近似以实际发力足的支撑点指向质心分配冲量。双足时使用中点。一侧发力时仍没有完整的翻转力矩、滑移和摩擦锥，不能据此推断真实三维跳向。肌肉收缩使用[8.2 ms 达峰的单次响应](https://pubmed.ncbi.nlm.nih.gov/15339947/)。质心积分的冲量大小仍沿用原先的简化标度。

[几何校验](rig.json)在 {k['target']} 个姿势中检查两侧足垫，穿入平面的个数从 {k['raw']['n']} 降到 {k['corrected']['n']}。另用种子 538251 测 4,096 个新姿势，8,192 个中足最低点中原来 4,261 个穿地，修正后为零。两轮抽取 60 和 316 个姿势，用 [MuJoCo 独立正向运动学](../../../tools/stance_match.py)复算相同关节，坐标最大差低于 0.0000001 mm。只验证这两只中足末端和等效质量点的运动学，其它十个小体的质量并入所在的刚体。

[64 组末端检验](terminal.json)覆盖左右、双侧、无输入以及各自支撑组合。编号 800146 和 804642 的肌肉通道按各自入神经根对应右、左。保留敏感性对照，另取消两足载荷直接乘到 TTMn 末端去极化的旧条件。[系留实蝇记录](https://doi.org/10.1038/nn.3741)支持巨纤维脉冲可以伴随伸腿。支持状态仍经感觉投射进入 GFC2，只有放电脚接地才给冲量。

## 同一组条件下的完整和切断结果

| 身体与视觉 | n | 穿地采样 | 跳肌脉冲 | 借力帧 | 确认飞行场次 | 上升最高 mm |
|---|---:|---:|---:|---:|---:|---:|
"""
    for f, arm, label in [
        ("stance", "rawPads", "原始脚位、保留载荷门"),
        ("stance", "intact", "已修正脚位、保留载荷门"),
        ("release", "intact", "修正脚位、收缩独立于接地"),
        ("stance_active", "intact", "观察室新视觉"),
        ("stance_active", "static", "同一观察室、物体静止"),
        ("stance_active", "noTlink", "仅断 T5 到 LC4"),
        ("stance_active", "noLlink", "仅断 LPLC2 到 LC4"),
        ("stance_active", "DNp02", "断 DNp02"),
        ("stance_active", "DNp11", "断 DNp11"),
        ("stance_active", "LC4", "断 LC4"),
        ("stance_active", "LPLC2", "断 LPLC2"),
        ("stance_active", "oldLean", "去掉基节偏置"),
        ("stance_active", "localTerminal", "仅 PVLP 接触作分母"),
    ]:
        raw = read(f)
        v = select(raw, arm=arm)
        assert len(raw) == (727 if f == "stance_active" else 337) and len(v) == 39
        s += row(
            label,
            len(v),
            sum(a["penetration"] for a in v),
            sum(a["pulses"] for a in v),
            sum(q["impulse"] > 0 for a in v for q in a["events"]),
            sum(a["flights"] > 0 for a in v),
            f"{max(a['maxZ']for a in v):.3f}",
        )
    s += """
原始脚位是专门保留的旧近似。穿地采样指任一中足端点低于地面超过百万分之一毫米的步数。带载荷门的[337 场](stance.json)和去除载荷门的[337 场](release.json)用的是上一阶段视觉。[当前 727 场](stance_active.json)的高增益区室对照有更多飞行，不能从次数推断它的生物参数更对。

| 完整条件下有中足脉冲的试验 | 时刻 ms | 左 / 右接地 | 左 / 右累计脉冲 | 速度增量 mm/s | 飞行计数 | 空中 ms |
|---|---:|---|---|---:|---:|---:|
"""
    for z in select(read("stance_active"), arm="intact"):
        for q in z["events"]:
            p = one(stages, index=z["index"], arm="common")["params"]
            s += row(
                f"{p['az']}°，{p['rv']} ms",
                q["ms"],
                " / ".join(map(str, q["pads"])),
                " / ".join(map(str, q["spikes"])),
                f"{q['impulse']:.2f}",
                z["flights"],
                z["air"] * 10,
            )
    s += """
左侧为正角。实际收到地面反力的那一次没有接上持续飞行。一次离地全部由翅力支撑也可满足判据，不能等同于实蝇快速逃逸。对本组，去掉基节偏置也没有消除起飞，仍需另测方向控制。单独去掉 T5 到 LC4 的直连使两次短飞消失，不能从两个正例证明这条通路在真实动物中是必需的。
"""
    write("BODY", s)


def rooms():
    blocks = [
        (
            "contact/resources",
            "原观察室",
            json.loads((dest.parent / "contact/resources.json").read_text()),
        ),
        ("resources", "复眼与固定基线", read("resources")),
        ("free", "换中足和翅肌", read("free")),
        ("active", "合并观察室", read("active")),
    ]
    order = [(q["seed"], q["id"]) for q in blocks[0][-1]]
    assert len(order) == len(set(order)) == 44

    def adult(q):
        return q["history"][-1]["flies"][0]

    for n, _, group in blocks:
        assert [(q["seed"], q["id"]) for q in group] == order
        for z in group:
            assert z["ms"] == 60000 and z["error"] < 1e-5
            if adult(z)["drink"] > 0:
                assert z["history"][-1]["tally"]["lip"] > 0
            assert adult(z)["relaunched"] <= max(0, adult(z)["flights"] - 1)
            if n in ("free", "active"):
                assert z["geometry"]["deep"] == 0
    active = blocks[-1][-1]

    def subset(p, k):
        return select(p, id=k)

    def count(p, k, v):
        return sum(adult(z)[v] > 0 for z in subset(p, k))

    def amounts(p, k, v):
        return " / ".join(f"{adult(q)[v]:.1f}" for q in subset(p, k))

    def nums(p, k, v):
        return " / ".join(str(adult(q)[v]) for q in subset(p, k))

    alive = lambda p: sum(v["alive"] for d in p for v in d["history"][-1]["flies"])
    current = read("room")
    assert len(current) == 39 and len({k["bundle"] for k in current}) == 1
    # Check this executable against the independent minute assay, using the
    # common 4.5 s timepoint of both records (including both animals).
    checks = 0
    for q in active:
        if q["seed"] != 4119:
            continue
        test = one(current, id=q["id"])
        saved = next(t for t in test["poses"] if t[0] == 4500)
        for i, z in enumerate(q["history"][0]["flies"]):
            r = saved[i + 1]
            assert [r[0], r[1], r[2], r[4], r[5], r[6]] == [
                z[k] for k in ["x", "y", "z", "fruit", "drink", "flights"]
            ]
            checks += 1
    s = f"""# 果园、饮食、绕墙和复飞

[观察室](https://megagimen.github.io/Cyber-Fruitfly/) · [复现方式](../../../radial/README.md) · [全部场景的逐帧验算](room.json) · [同一组实验的约定](../../../radial/PLAN.md)

**每个版本 44 场，每场 60 秒。** 种子固定为 4119、105821、271723、891211，后续表格按这个顺序列出数值。比较 11 个初态。配对表示使用同一组初始条件，不保证改变感觉和身体后实际轨迹相同。各版本和同一次释放的前缀没有当成新的动物样本。

## 每个条件四次，分子为至少发生一次的场数

| 版本 | 同伴在场时吃到果汁 | 缺水独处饮水 | 缺水有同伴饮水 | 墙后取食 | 开阔地复飞 | 饱足开阔地曾离地 | 终点存活个体 |
|---|---:|---:|---:|---:|---:|---:|---:|
"""
    for k, name, group in blocks:
        href = "../contact/resources.json" if "/" in k else k + ".json"
        s += row(
            f"[{name}]({href})",
            count(group, "hungry", "fruit"),
            count(group, "thirstSolo", "drink"),
            count(group, "thirst", "drink"),
            count(group, "screen", "fruit"),
            count(group, "open", "relaunched"),
            count(group, "openFed", "flights"),
            str(alive(group)) + "/56",
        )
    s += """
每个版本共 56 只次，行为列统计每场第一只雄蝇。复飞要求前一次飞行后有承重记录。原观察室为体表接触版。后面三版依次增加视觉、中足和肌肉、LC4 与运动系统的同细胞传入。最后两版只有 LC4 的输入模型不同。机械地改变场景名称或加入任务字段不会产生动作。

## 同一雄蝇的两种社交环境

| 版本 | 独处时实际吞水 nL | 有雌蝇时实际吞水 nL |
|---|---|---|
"""
    for k, name, v in blocks:
        s += row(name, amounts(v, "thirstSolo", "drink"), amounts(v, "thirst", "drink"))
    s += """
| 合并版初态 | 种子 | 首次足触 s | 首次唇触 s | 唇触累计 s | 唇触低速累计 s | 首次实吞 s | 最接近时距水面边缘 mm | 首次接合 s |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
"""

    def onset(q, k):
        return f"{q['onset'][k]/1000:.2f}" if k in q["onset"] else "—"

    for q in active:
        if q["id"] not in ("thirstSolo", "thirst"):
            continue
        s += row(
            "独处" if q["id"].endswith("Solo") else "有雌蝇",
            q["seed"],
            onset(q, "foot"),
            onset(q, "lip"),
            f"{q['history'][-1]['tally']['lip']/100:.2f}",
            f"{q['geometry']['stillLip']/100:.2f}",
            onset(q, "water"),
            f"{q['depth']['water']:.2f}",
            onset(q, "engaged"),
        )
    s += """
距离由身体参考点到水面圆心的三维距离减半径。负值表示进入这一几何范围，不能单独证明嘴碰到水。唇触低速指该帧平移不足 1 mm/s。破折号表示在一分钟内未发生。没有设置见到水就喝、口渴就停止求偶或雌蝇在场就拒绝饮水的程序分支。数据同时存在独处失败和有同伴成功，不能推出所有果蝇的偏好。

## 为什么一次只喝了很少

[28 场单体配对](drink.json)检查早期版本。只换光场和局部 LC4 时，种子 4119 能找到水，但接触期仍运动。对照列中的“切断”指离线移除指定支路，正常观察室不提供这些条件。停留与吞咽相关，不等于该支路直接控制口器。

| 4119 的处理 | 首次吞水 s | 总唇触 s | 低速唇触 s | 接触时平均速率 mm/s | 接触时警戒量 | 吞入 nL | 失去接触后才吞下 nL |
|---|---:|---:|---:|---:|---:|---:|---:|
"""
    drinks = read("drink")
    assert len(drinks) == 28
    for k, n in [
        ("prior", "原始"),
        ("compound", "固定视觉基线"),
        ("oldExpansion", "原扩张支路"),
        ("LC4", "断 LC4"),
        ("LPLC2", "断 LPLC2"),
        ("launchOnly", "仅补直接下行"),
        ("elevation", "换翅肌电导"),
    ]:
        v = one(drinks, arm=k, seed=4119)

        def avg(k):
            return sum(t[k] * t["n"] for t in v["intervals"]) / v["lips"]

        s += row(
            n,
            f"{v['first']['drink']/1000:.2f}",
            f"{v['lips']/100:.2f}",
            f"{v['stopped']/100:.2f}",
            f"{avg('speed'):.3f}",
            f"{avg('alarm'):.3f}",
            f"{v['drink']:.2f}",
            f"{v['late']:.2f}",
        )
    s += """
## 取食和飞行

| 版本 | 饥饿同场的果汁 nL | 墙后果汁 nL | 墙后场次飞行 | 低储能开阔地起飞 | 其中复飞 |
|---|---|---|---|---|---|
"""
    for k, n, v in blocks:
        s += row(
            n,
            amounts(v, "hungry", "fruit"),
            amounts(v, "screen", "fruit"),
            nums(v, "screen", "flights"),
            nums(v, "open", "flights"),
            nums(v, "open", "relaunched"),
        )
    s += f"""
墙后四个试验都吃到了果汁，但没有持续飞行。过墙中线的坐标和高度保存在每个文件的 crossings 字段。没有用“吃到了”推断飞越障碍或避障机制已充分验证。开阔地初始储能 0.49 和 0.89 的结果仍有很大差别。这个窗口不足以评价数天生存。

[界面复验](room.json)在 39 个场景逐帧比较浏览器打包的计算程序与源码，记录预览、回放、事件和神经读数。种子 4119 的 11 组还另与一分钟运行的第 4.5 秒对照，{checks} 只次的位置、饮食及离地次数相符。模型记录计算用的神经量，并不从屏幕运动推断这些量。
"""
    write("LIVING", s)


if __name__ == "__main__":
    motion()
    receptors()
    descending()
    muscles()
    if "--partial" not in sys.argv:
        rooms()
