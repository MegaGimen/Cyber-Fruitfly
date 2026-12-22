"""Cross-check all spatial, voltage and sensory records, including failed comparisons."""
import json, sys
from pathlib import Path
from collections import Counter
from statistics import mean

repo = Path(__file__).resolve().parents[1]
folder = repo / "results/unified/antenna"


def load(s):
    return json.loads((folder / (s + ".json")).read_text())


def check(name, text):
    p = folder / name
    if "--check" in sys.argv:
        assert p.read_text() == text, name
    else:
        p.write_text(text)


def row(*values):
    return "|" + "|".join(map(str, values)) + "|\n"


def scalar(values):
    return " / ".join(f"{v:.2f}" for v in values)


geo = load("geometric")
anatomy = load("anatomy")
coverage = load("coverage")
sites = load("sites")
source = load("source")
assay = load("assay")
A = assay["rows"]
kin = load("kinetics")
B = load("arbors")
room = load("local_room")
point = load("room")
names = anatomy["ids"]
assert len(coverage["skeletons"]) == len(names["ORN_DA1"]) == 204
assert geo["measurements"] == 624 and geo["maxErrorMM"] < 1e-9
assert (
    len(A) == len(assay["plan"]) == 135
    and len(B["rows"]) == 18
    and len(kin["rows"]) == 60
)
assert all(f["rows"]["restore"] == f["rows"]["spatial"] for f in B["rows"])
assert all(k in A for k, p in assay["plan"])
assert len(room["rows"]) == len(point["rows"]) == len(room["plan"]) == 54
assert room["plan"] == point["plan"]
assert sum(s["match"] == 60 for s in room["rows"]) == 38
assert [s["tarsal"] for s in room["rows"] if s["tarsal"]] == [[True, True]] * 4
for batch in [point, room]:
    for p, r in zip(batch["plan"], batch["rows"]):
        assert r["error"] < 1e-5 and (p["seed"], p["arm"]) == (r["seed"], r["arm"])
        assert len(r["positions"]) == 60
        for f in r["flies"]:
            assert len(f["trace"]) == 300 and f["counts"]["ORN_DL3"] == 0
            for j in range(2):
                assert (
                    abs(sum(t[j] for t in f["trace"]) * 0.01 - f["drive"][j]) < 0.00001
                )
            assert (
                f["counts"]["DA1_lPN"]
                == f["counts"]["DA1_lPN_L"] + f["counts"]["DA1_lPN_R"]
            )
            assert not any(
                f["counts"][k]
                for k in ["SS59911", "SS86900", "Tk", "AIP", "left", "right"]
            )
assert all(
    r["positions"] == s["positions"] for r, s in zip(room["rows"], point["rows"])
)
for j in range(42, 54, 2):
    intact, removed = room["rows"][j : j + 2]
    assert (intact["arm"], removed["arm"]) == ("novel", "noOdor") and intact[
        "seed"
    ] == removed["seed"]
    assert intact["positions"] == removed["positions"]
    assert all(v["counts"]["DA1_lPN"] > 0 for v in intact["flies"])
    assert all(
        v["counts"]["DA1_lPN"] == 0 and v["counts"]["ORN_DA1"] == 0
        for v in removed["flies"]
    )
arms = ["spatial", "silence", "feed", "inhibit", "skeleton", "hemisphere"]
held = B["rows"][3:]


def metric(q, n, k):
    values = [r["rows"][k][n] for r in q]
    return [sum(a[s] > 0 for a in values) for s in "LR"] + [
        sum(min(a.values()) > 0 for a in values)
    ]


def counts(q, k):
    return [mean(r["rows"][k]["ipsi"][s] for r in q) for s in "LR"]


left, right, both = metric(held, "contra", "spatial")
passed = metric(held, "ipsi", "spatial")[-1]
s = f"""# 同伴气味进入两侧触角叶

[三蝇接触 A](https://megagimen.github.io/Cyber-Fruitfly/antenna.html?scene=contactA) · [论文与假设](../../../essay.md#antenna) · [解剖与覆盖度](SITES.md) · [校准与时间响应](RATES.md) · [试验设计](../../../unified/antenna-plan.md) · [复算](../../../unified/ANTENNA.md)

**局部抑制能传递，左右定位尚未复现。** 15 组新增镜像条件中，左、右 DA1 区的 il3LN6 分别有 {left} 和 {right} 组对侧响应更强。下一级 DA1_lPN 同时表现出左右同侧偏好的只有 {passed} 组。六组新同场条件里去除 cVA 改变神经活动，未观察到运动变化。

## 观察室读数

点启动，再从事件里选雄蝇 1 的右侧 il3LN6 首次局部输出。A 组的 0.03 秒窗口内，左右触角的每个受器估计诱发增量约为 7.62、7.67 Hz。右侧 il3LN6 区有一次局部输出。0.04 秒窗口左侧也有输出。选 1.97 秒的 AN05B023a 事件，再按右箭头看已有的足部接触抑制。读数逐帧计算，声称的时刻均是采样窗口的结束时间。个体外观和传入采样分别对应步末与步初。

触角距离与 MuJoCo 的独立对照共 {geo['measurements']} 次，最大绝对差 {geo['maxErrorMM']:.2g} mm。两根触角随头部运动，自身关节保持中性。球面距离、气味叠加及静止空气中的浓度场都属于物理近似。

## 镜像与断路

[左右重复刺激](arbors.json)。将刺激腹端置于触角中点下方 0.5 mm，并在左右侧对称取样 3 秒。原文水平位移为 1.25 mm，另测 0.8、1.1、1.6 mm。每个位置与相位组合各含左右两次刺激。按同一侧神经元自身的计数比较两次刺激，不直接比较不同侧的群体总量。局部区检验对侧刺激是否更强。lPN 检验同侧刺激是否更强。相等不算通过。平均差是同侧刺激减去对侧刺激的原始脉冲数，每侧内比较。

|条件|组合|局部左 / 右 / 两侧通过|lPN 左 / 右 / 两侧通过|左 / 右 lPN 平均差|
|---|---:|---:|---:|---:|
"""
labels = ["DA1 局部分区", "沉默 il3LN6", "切断受器到局部区", "切断 il3LN6 到 lPN", "骨架路径定位", "只分左右触角叶"]
for q, title in [(B["rows"][:3], "原位置"), (held, "新增")]:
    for key, tag in zip(arms, labels):
        s += row(
            title + " · " + tag,
            len(q),
            " / ".join(map(str, metric(q, "contra", key))),
            " / ".join(map(str, metric(q, "ipsi", key))),
            scalar(counts(q, key)),
        )
s += """
18 组中每次恢复后都与未干预结果一致。干预直接投射和沉默整颗神经元的结果不必相同，后者还影响了受器和其他目标。这里只重复了同一张图、不同位置或相位，不能当作 18 只独立生物样本。论文的效应以荧光测得，本表未直接拟合钙信号。

## 同场逐只复测

[分区记录](local_room.json) · [相同触角、单点模型](room.json) · [旧输入](../identity/rivals.json)。每组同时保留两只雄蝇，记录各 3 秒。后两列是同场全部雄蝇脉冲之和。局部为 il3LN6 区域的模型释放事件。

|条件|组数|单点 lPN|左 / 右局部|分区后 lPN|m45 / m43|足传入 LgAG1 / AN05B023a|Tk / AIP|翅展开 MN|
|---|---:|---:|---:|---:|---:|---:|---:|---:|
"""


def pools(dataset, arm):
    flies = [f for r in dataset["rows"] if r["arm"] == arm for f in r["flies"]]
    return len(flies) // 2, sum((Counter(f["counts"]) for f in flies), Counter())


for arm in dict.fromkeys(r["arm"] for r in room["rows"]):
    n, c = pools(room, arm)
    s += row(
        arm,
        n,
        pools(point, arm)[1]["DA1_lPN"],
        f"{c['il3LN6_L']} / {c['il3LN6_R']}",
        c["DA1_lPN"],
        f"{c['M_lvPNm45']} / {c['M_lvPNm43']}",
        f"{c['LgAG1']} / {c['AN05B023a']}",
        f"{c['Tk']} / {c['AIP']}",
        c["left"] + c["right"],
    )
s += """
既往暴露没有接入慢性适应。novel 是六组新姿态，noOdor 是同姿态移除同伴 cVA，触觉与 7-T 保留。二者每 50 ms 的位置与翅展开记录逐项一致。38 个原场次各自的 60 个采样点仍与旧身体轨迹一致。四个接触场次的足部接触记录均重现。不能据此认为嗅觉分支已经能控制追逐或攻击。当前运动仍包含其他回路的输出。
"""
check("README.md", s)
s = """# 实际突触在哪里

[分区依据](sites.json) · [逐对接触](anatomy.json) · [投射神经元和受器骨架](coverage.json) · [回到同场结果](README.md)

## 触角叶

取 [MaleCNS v1.0](https://male-cns.janelia.org/download/) 的两套突触对象索引，按输入和输出的原始编号、位置和方向核对。8 nm 等体素的电镜坐标与原始粗骨架同框。两颗 il3LN6 各自跨越两个触角叶。此表读取接触位置，不使用 il3LN6 的胞体侧分组。

|神经元|所在触角叶|来自同侧 ORN_DA1|来自对侧|来源侧未标|对侧 / 同侧|
|---|---|---:|---:|---:|---:|
"""
assert sorted(sites) == ["10473", "523591"]
for i, data in sites.items():
    for j, s0 in [("1", "L"), ("2", "R")]:
        v = data["rawBySide"][j]
        same = v[s0]
        opposite = v["R" if s0 == "L" else "L"]
        s += row(i, s0, same, opposite, v["unknown"], f"{opposite/same:.2f}")
assert (
    sum(sum(v.values()) for r in sites.values() for v in r["rawBySide"].values())
    == 8350
)
layout = json.loads((repo / "unified/da1_sites.json").read_text())
assert layout["contacts"] == 153471 and layout["moved"] == 15454
s += """
在 8,350 个 ORN_DA1 输入接触中，6 个没有明确触角叶区域，按最近受器接触位置分区。上表只列作者明确标出区域的部分。Taisz 等的[补表 4](https://github.com/jefferislab/2023_cVA_Taisz_Galili/tree/1f9e401b2f0b89bc6b3bef7f01964a19e8fcd6b5/Supplemental_Tables)在另一只雌蝇的 hemibrain 中记录到 1,901 个对侧和 359 个同侧接触。本文使用雄性 MaleCNS 的原数，不按这个比例缩放。

## 用不同信息核查分区

首先按有类型的嗅觉传入末梢定位。用未参与定位的 DA1_lPN 输出目标检查相应突触所在位置，并用其他后缀为 _lPN 的目标作对照。按骨架的复算先将每个点映射到最近骨架节点，沿骨架找最近的受器输入。少数触角叶以外的区域保留在原细胞。

|位置方法|命中正确侧 DA1_lPN 接触|其他 _lPN 误入|搬至分区的接触|需单独存储的源细胞行数|
|---|---:|---:|---:|---:|
"""
for k, label in zip(
    ["spatial", "skeleton", "hemisphere"], ["空间最近邻", "骨架距离", "只分左右触角叶"]
):
    m = [v["methods"][k] for v in sites.values()]

    def total(a):
        return sum(q[a] for q in m)

    part = layout if k == "spatial" else load(k)
    assert (
        sum(t[2] for t in part["entries"]) == part["moved"]
        and part["contacts"] == layout["contacts"]
    )
    s += row(
        label,
        f"{total('lpnHit')} / {total('lpnTotal')}",
        f"{total('otherLpnDA1')} / {total('otherLpn')}",
        f"{part['moved']:,}",
        B["audits"][k]["cells"],
    )
s += """
两颗 il3LN6 共涉及 153,471 个 Traced 子图内接触，包含双向与自连接，每个接触只计一次。分区时移动释放位置或接收位置，不新增解剖连接。程序逐一将分区重新归并到原 body ID，必须恢复每一对源与目标的原始计数。整图仍有 165,122 个细胞、124,025,046 个接触。默认仅需替换 337 行的路由，其余行共享原图。监测的 M_lvPNm45 和 M_lvPNm43 在本地均带有 Taisz 2023 的 lvPN 同义名。[Taisz 补表 3](source.json)的 757258507 可与 [Virtual Fly Brain 的 m45 标注](https://www.virtualflybrain.org/blog/2022/01/01/m_lvpnm45_r-vfb_jrchk0xk/)交叉确认。m43 独立报告，不把两组混合。

## 覆盖缺口

每一项均为这些细胞收到的原始接触数。未纳入列包括未注释小片段、孤立片段和其他非 Traced 来源。受器三列来源已经追踪，仅在最后一列不确定所属触角。

|类型|侧|细胞|全部输入|未纳入|比例|同侧 DA1 受器|对侧 DA1 受器|侧不明|
|---|---|---:|---:|---:|---:|---:|---:|---:|
"""
ratios = []
for k, group in coverage["groups"].items():
    for side, other in [("L", "R"), ("R", "L")]:
        v = [q for q in group.values() if q["side"] == side]
        total = sum(q["inputs"] for q in v)
        missing = sum(q["untraced"] for q in v)
        origins = sum((Counter(q["roots"]) for q in v), Counter())
        s += row(
            k,
            side,
            len(v),
            f"{total:,}",
            f"{missing:,}",
            f"{missing/total:.1%}",
            origins[side],
            origins[other],
            origins["unknown"],
        )
        if k == "DA1_lPN":
            assert missing == (7401 if side == "L" else 2016)
            for j in range(9):
                part = v[0]["transfer"][j]
                ratio = sum(q["transfer"][j]["impedance"][side] for q in v) / sum(
                    q["transfer"][j]["impedance"][other] for q in v
                )
                ratios.append([side, part["radius"], part["hz"], f"{ratio:.4f}"])
unknown = Counter(
    v["zones"] for v in coverage["skeletons"].values() if v["root"] == "unknown"
)
assert sum(unknown.values()) == 48
s += f"""
48 份缺少触角根侧标签的受器骨架中，{unknown['L']} 份只接近左 DA1，{unknown['R']} 份只接近右 DA1，{unknown['LR']} 份接近两侧。用 ORN 到 il3LN6 的同侧空间中位位置和第 95 百分位半径作解剖地标。受器可投射到两边，靠近某个嗅小球不能证明它来自哪一根触角。原图缺失的部分没有补写。

## 被动电缆敏感性

13 个 DA1_lPN 按实际骨架上相邻节点间的长度和平均半径形成圆柱网络。用电路互易性，从侧角释放位置均匀注入单位电流，求各个输入到这些位置的平均复传递阻抗。对每个细胞同来源的输入先相加再取模，按同侧与对侧分别跨细胞求和。只看已标明根侧的受器。表中给出同侧除以对侧，半径为原骨架数值的倍数。这个被动线性分析不用于改动观察室中的权重。

|投射侧|半径倍数|频率 Hz|同侧 / 对侧|
|---|---:|---:|---:|
"""
for v in ratios:
    s += row(*v)
s += """
三种频率和半径下，左侧仍不足一，右侧都大于一。未追踪输入和侧向不明输入的相对位置、递质、突触强度和活动仍未知。这个结果只说明当前资料与计算的局限。
"""
check("SITES.md", s)
s = """# 受器校准、恢复和时程

[论文图与数据来源](source.json) · [单点全图结果](assay.json) · [终末动力学](kinetics.json) · [分区与同场](README.md)

## 单感器的距离响应

[Laughlin 等图 1C](https://doi.org/10.1016/j.cell.2008.04.046)以一只活雄蝇为来源。表内单感器记录取图上的方形均值，近端上限按正文每秒 50 次。模型输出为保留网络反馈的 204 个受器一秒均值。留一点列在预测该距离前先删去对应图点。端点不做插值留出。最后一列统计单节点全图在同一秒内的 lPN 脉冲。

|距离 mm|图上增量 Hz|输入 Hz|受器输出 Hz|留一点预测 Hz|同法留出 Hill Hz|13 颗 lPN 合计脉冲|
|---:|---:|---:|---:|---:|---:|---:|
"""
err = []
for d, _, _, v in source["spikes"]:
    a = A["SSR/" + str(d)]
    out = a["counts"]["ORN_DA1"] / 204
    err.append(abs(out - a["drive"][0]))
    uq = next((q[2:] for q in source["leaveOneOut"] if q[0] == d), ["—", "—"])
    s += row(d, v, a["drive"][0], f"{out:.3f}", *uq, a["counts"]["DA1_lPN"])
s += f"""
完整电流的最大受器误差 {max(err):.3f} Hz 只检验指令传到受器的精度。逐个拿掉内点时，对数插值的平均绝对误差为 {mean(abs(q[1]-q[2]) for q in source['leaveOneOut']):.2f} Hz，最大为 {max(abs(q[1]-q[2]) for q in source['leaveOneOut']):.2f} Hz。靠近 1 mm 的插值尤其不能当作精确标定。

|目标 Hz|恒流|恒流切受器互连|短电流|短电流切互连|
|---:|---:|---:|---:|---:|
"""
for hz in [0, 2, 5, 10, 20, 35, 50]:
    s += row(
        hz,
        *[
            format(A[f"rate/{hz}/{mode}/{cut}"]["counts"]["ORN_DA1"] / 204, ".2f")
            for mode in ["tonic", "pulse"]
            for cut in ["none", "recurrent"]
        ],
    )
s += """
## 独立的轴突钙信号曲线

[Taisz 等图 2D–F](https://doi.org/10.1016/j.cell.2023.04.038)的颜色标记均值取自开放论文图像。钙信号和放电率单位不同，没有把荧光当成细胞放电。此处仅比较曲线随距离的变化与饱和。模型取第一秒的每细胞均值。lvPN 两组分别计，m45 在近端才有明显的模型放电。在 0.75 mm 处切断受器到 lPN 的 30,067 个接触，lPN 第 1 秒由 802 次降至 0，恢复后回到 802 次。

|毫米|实测相对荧光 ORN / lPN / lvPN|模型 Hz 受器 / lPN / m45 / m43|
|---:|---:|---:|
"""
for j, (d, *_) in enumerate(source["calcium"]["ORN"]):
    q = A["Calcium/" + str(d)]
    s += row(
        d,
        scalar([source["calcium"][k][j][-1] for k in ["ORN", "lPN", "lvPN"]]),
        scalar(
            [
                q["counts"][k] / assay["sizes"][k]
                for k in ["ORN_DA1", "DA1_lPN", "M_lvPNm45", "M_lvPNm43"]
            ]
        ),
    )
for k in ["pair/0.75/transmission", "pair/0.75/reset"]:
    assert A[k]["contacts"] in [30067, 0]
assert A["pair/0.75/transmission"]["counts"]["DA1_lPN"] == 0
assert (
    A["pair/0.75/reset"] == A["Calcium/0.75"]
    and A["Calcium/0.75"]["counts"]["DA1_lPN"] == 802
)
s += """
## 传导与耗竭能否解释差异

保留四个局部 DA1 区，独立重放每个发放事件。在外侧终末对原有的 30,067 个 ORN_DA1 到 DA1_lPN 接触改变时间参数，其中 8,323 个有明确的对侧来源。六组镜像刺激按每组两次各 3 秒，在 10 ms 与 1 ms 两种受器采样下比较。长刺激在 0.75 mm 处持续 10 秒，按 10 ms 电流窗。未换参数时须与原分区试验对应条件的 18 个群体计数逐项一致。

|条件|10 ms 双侧同向 / 6|1 ms 双侧同向 / 6|长刺激 lPN 首半秒|长刺激 lPN 末半秒|
|---|---:|---:|---:|---:|
"""
assert kin["count"] == 30067 and kin["delayed"] == 8323
for k, label in zip(
    ["unchanged", "delayed", "simple", "dual", "combined"],
    ["原参数", "加对侧延迟", "单成分耗竭", "双成分耗竭", "双成分与延迟"],
):
    a = kin["sustained"][k]
    ok = [
        sum(
            min(q["diff"]) > 0
            for q in kin["rows"]
            if q["unit"] == dt and q["mode"] == k
        )
        for dt in [10, 1]
    ]
    s += row(label, *ok, a["first"], a["last"])
s += """
DM6 与 VM2 的时间参数移到这里并不能同时通过双侧偏好与持续响应。这里只更换耗竭和延迟，保留原有突触与膜电位滤波。没有复现完整的生物电导。以上干预留在离线副本。
"""
check("RATES.md", s)
