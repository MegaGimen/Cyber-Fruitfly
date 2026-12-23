"""Check the water-related release data and rebuild the two readers' guides."""
from pathlib import Path
from statistics import mean
import json, sys

base = Path(__file__).resolve().parents[1]
folder = base / "results/unified"


def get(k):
    return json.loads((folder / (k + ".json")).read_text())


def row(*items):
    return "| " + " | ".join(map(str, items)) + " |"


def table(lines):
    return "\n".join(lines)


def save(k, text):
    p = folder / k / "README.md"
    s = text.strip() + "\n"
    if "--check" in sys.argv:
        assert p.read_text() == s
    else:
        p.write_text(s)


def oral():
    edges = []
    scores = []
    for g, name in [("female", "雌"), ("male", "雄")]:
        v = get("visceral/" + g)
        raw = json.loads((base / "visceral" / (g + ".json")).read_text())
        grouped = raw["groups"]
        assert len(grouped["PhG4"]) == 4 and len(grouped["PhG3"]) == 2
        assert set(grouped["bridge"]).isdisjoint(
            raw["source"] + grouped["IN1"] + grouped["CEM"]
        )
        for i, t, n in raw["input"] + raw["toIN1"] + raw["toCEM"] + raw["direct"]:
            assert 0 < n <= raw["cells"][str(t)][3]
        edges.append(
            row(
                name,
                len(grouped["bridge"]),
                *[
                    f"{len(raw[t])} / {sum(c[2]for c in raw[t])}"
                    for t in ("input", "toIN1", "toCEM", "direct")
                ],
            )
        )
        for typ, series in v["scores"].items():
            scores.append(
                row(
                    name,
                    typ,
                    *[
                        f"{mean(r['measured'][out]['relative']):.2f}"
                        for out in ("CEM", "IN1")
                        for r in series
                    ],
                )
            )
    records = get("visceral/drinking")
    pulses = get("visceral/pulse")
    assert len(records) == 408 and len(pulses) == 240
    dose = []
    for t in pulses:
        if t["amount"] == 1 and t["label"] == "intact":
            dose.append(
                row(
                    t["specimen"],
                    t["glutamate"],
                    f'{mean(t["IN1"]):.7f}',
                    f'{mean(t["CEM"]):.7f}',
                )
            )
    result = []
    sw = []
    for diet in ("WW", "SS", "WS", "SW"):
        for water in [0.64, 0.94]:
            for energy in [0.32, 0.58, 1]:
                items = {
                    r["arm"]: r
                    for r in records
                    if (r["initial"], r["e"], r["diet"]) == (water, energy, diet)
                }
                assert len(items) == 17
                assert items["off"]["digest"] == items["previous"]["digest"]
                assert items["active"]["digest"] == items["restore"]["digest"]
                if diet == "SS":
                    assert items["previous"]["digest"] == items["active"]["digest"]
                if diet == "WW":
                    assert items["active"]["stats"]["in1"] == 0
                    for key in ["ppk28", "MN11", "MN12"]:
                        assert items[key]["swallowed"] == 0
                    if water == 0.64:
                        assert items["active"]["pure"] > 0
                    else:
                        assert items["active"]["pure"] == 0
                result.append(
                    row(
                        diet,
                        water,
                        energy,
                        *[
                            f'{items[t]["swallowed"]:.4f}'
                            for t in (
                                "previous",
                                "active",
                                "negative",
                                "positive",
                                "phIN1",
                                "phCEM",
                            )
                        ],
                        f'{items["active"]["stats"]["in1"]:.5f}',
                    )
                )
        subset = [r for r in records if r["diet"] == diet]
        sw.append(
            row(
                diet,
                *[
                    f'{sum(r[k] for r in subset if r["arm"]==z):.5f}'
                    for k in ("pure", "swallowed")
                    for z in ("previous", "active")
                ],
            )
        )
    err = max(r["error"] for r in records)
    assert err < 1e-7
    save(
        "visceral",
        f"""
# 水已进入口腔以后

[方案](../../../visceral/PLAN.md) · [突触投射](../../../visceral/path.mjs) · [细胞断路](pulse.json) · [口器和吞咽记录](drinking.json) · [自由移动的短时对照](../../survival3/transfer.json)

**咽部传入对本模型吞咽量的影响很小。** 水在口腔里才能激活这个候选通路。它不接收水源位置、体水百分比或尚未摄入的杯中液量。它不能解释为什么前足触水后没有伸吻。

## 哪些信号能到嗉囊入口

[Tastekin 等补图 14](https://doi.org/10.1016/j.cell.2026.08.016)提出 PhG3、PhG4 可能是 ppk28 阳性的水味神经。按论文的方法在[雌蝇 v783](female.json)与[雄蝇 v1.0](male.json)中分别起算。每条投射以接触数除以突触后细胞的全部输入。将同组信号逐层传播，每层以所有非零目标均值作相对标尺，最后对每组接受者求平均。下表给出不同传递次数的结果。保留了回返，不重复计算为独立神经元。没有重做论文的随机抽样显著性检验。

| 标本 | 来源 | CEM 一跳 | 二跳 | 三跳 | 四跳 | IN1 一跳 | 二跳 | 三跳 | 四跳 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
{table(scores)}

water 合并两颗 PhG3 和四颗 PhG4，sugar 合并 PhG1a 和 PhG1b。LB3a 和 LgAG2 是另两个参照组。CEM 为嗉囊入口运动神经。四跳相对值只描述目标在全图中的位置，未作为电流、放大倍数或每次摄入量写进模型。

## 哪些接触实际进入计算

每条两跳路径要求同一颗中继细胞同时有两段接触。排除传入与终点兼任中继的情况，防止给同一细胞创建两个状态。雄性图的一条 PhG4 到 GNG482 微弱直连保留为直连。表内每一格的两个数分别是有向连接对和解剖接触数。

| 标本 | 中继数 | 受器到中继 | 中继到 IN1 | 中继到 CEM | 受器直达终点 |
|---|---:|---|---|---|---|
{table(edges)}

[Yapici 等图 6](https://doi.org/10.1016/j.cell.2016.02.061)中，饮水时没有出现吞入蔗糖时的强 IN1 反应。[Cui 等](https://www.nature.com/articles/s41586-026-11315-8)研究了 IN1 抑制 CEM、使入口舒张的作用。原泵模型的四颗 IN1 用其 FlyWire 根号，新增咽部水味输入沿用相同顺序和相同的六颗 CEM。雄性 GNG482 的类型注释对应 CB0704，仅作独立网络比较。

两段计算均用接收者输入占比，经过中继饱和后求和。表列口腔全部由独立水充满时的平均输入增量。快速传递主条件中，胆碱能取正，GABA 取负，单胺、未定及不确定受体的谷氨酸取零。另两种处理只改变谷氨酸假设。两份标本的 CEM 增量不完全同号，不能将其当作普遍的活体方向。

| 标本 | 谷氨酸符号 | IN1 增量 | CEM 增量 |
|---|---:|---:|---:|
{table(dose)}

## 4 秒固定接触试验

[程序](../../../visceral/drinking.mjs)逐步给口器提供液体并计算口泵、吸液、吞咽与吸收。24 个条件，每个 17 种处理。W 为独立水，S 为甜液，每个字母代表 2 秒，交换时不清除残液。下表按 6 个体水与储能组合求和，单位为纳升。只给糖时每帧记录的泵和体水等状态一致。

| 刺激顺序 | 原纯水 | 加入后纯水 | 原全部液体 | 加入后全部液体 |
|---|---:|---:|---:|---:|
{table(sw)}

下表为每个条件的全部吞入液量，最后一列是主条件中四颗 IN1 平均值的峰值。两种断路只撤掉新增的相应投射。所有处理的最大收支误差为 {err:.2e}。单独给水时，关闭唇瓣水味、MN11 或 MN12 任一项都使模型摄入为零。原样本和全部撤下、接通和恢复各自逐步吻合。

| 顺序 | 体水 | 储能 | 原版 | 主条件 | 谷氨酸负 | 谷氨酸正 | 断至 IN1 | 断至 CEM | IN1 峰值 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
{table(result)}

## 复算

使用[同一份图谱与 Python 环境](../thirst/REPRODUCE.md)。依次运行 `python3 tools/gut_graph.py --check`、`python3 tools/gut_graph.py --male --check`、`node visceral/pulse.mjs --check`、`node visceral/drinking.mjs --check`。从已有数据复核报告用 `python3 tools/visceral_report.py --check`。
""",
    )


def moisture():
    ref = get("moisture/fig3")["channels"]
    record = get("moisture/response")
    series = []
    changes = record["shifts"]
    for tag, entry in ref.items():
        for j, (start, end) in enumerate(entry["rh"]):
            pair = entry["deltaF"][j]
            pred = entry["held"][j]
            series.append(
                row(
                    tag,
                    f"{start} 至 {end}",
                    f'{entry["pixel"]:.2f}',
                    *(f"{x:+.2f}" for x in [*pair, *pred]),
                )
            )

    def same(k):
        return sum(q["value"] * q[k] > 0 for q in changes)

    assert len(changes) == same("current") == 18
    tests = record["rows"]
    matrix = [v for v in tests.values() if v["projection"]]
    assert len(matrix) == 12
    sheet = []
    for key, s in tests.items():
        if key not in ["sensory", "previous"] and not key.startswith("native"):
            continue
        for cut in (
            ["intact", "Lkr", "IR8a", "IR40a", "IR68a", "zero", "opponent"]
            if key == "sensory"
            else ["intact"]
        ):
            d = [
                t
                for t in s["trials"]
                if t["hi"] == 70 and t["label"] == cut and t["d"] in [0, 1]
            ]
            assert len(d) == 2
            sheet.append(
                row(key, cut, *[f'{t[k]["turn"]:+.4f}' for t in d for k in ["l", "r"]])
            )
    obs = get("moisture/paths")
    areas = []
    for id0, v in obs["probes"].items():
        leg = v["sites"]["pre"]["legs"]
        areas.append(row(v["type"], id0, v["side"], leg["L"], leg["R"]))
    paths = []
    for line in obs["sensitivity"]:
        if line["trial"] != "native":
            continue
        paths.append(
            row(
                line["depth"],
                *[
                    f'{line["profile"][g][k]["contrast"]*1e6:.3f}'
                    for k in ("DNa02", "DNg13")
                    for g in ["HRN_VP4", "HRN_VP5", "ORN_DP1m"]
                ],
            )
        )
    total = sum(len(q["trials"]) for q in tests.values())
    save(
        "moisture",
        f"""
# 触角对湿度的反应为什么随缺水改变

[原实验计划](../../../moisture/PLAN.md) · [柱高和拟合](fig3.json) · [全图传递](paths.json) · [转向量](response.json) · [跨昼夜个体](../../survival3/)

实际缺水可能改变同一受器的响应方向。这里检查三层读数，受器的相对变化、实际连接的方向、身体控制器的输出。第一层有定量参考。第二层还不足以独立产生文献里的全部方向。第三层保留原来用于比较感受器活动的群体近似。

## 读图与线性近似

[Chu 等图 3 和补图 2](https://doi.org/10.1073/pnas.2404454121)比较饱水和缺水下的钙响应。以原 PDF 第 4 页的第二张图片读柱顶，不直接使用缩略图。同一感受器、同一体水状况下，把三个峰值分别对湿度阶跃幅度作过原点拟合。留出值用另外两次刺激拟合后预测。单位为 ΔF/F₀ 的百分数。像素列表示移动一个像素造成的绝对读数差，不代表标准误。

| 感受器 | 相对湿度 % | 每像素 | 饱水 | 缺水 | 留出预测饱水 | 留出预测缺水 |
|---|---|---:|---:|---:|---:|---:|
{table(series)}

IR8a 的拟合斜率归一化后为 +1 与 {ref['IR8a']['gain'][1]:.3f}。给受器保留相应的基线余量，湿度上升可以引发低于基线的活动，实际活动仍非负。IR68a 为 {ref['IR68a']['gain'][0]:.3f} 和 1。IR40a 为 1 与 {ref['IR40a']['gain'][1]:.3f}。不把不同遗传驱动、钙指示剂的幅度直接相除。两端点间按体水推得的缺水量插值，Lkr 干预只使 IR8a 返回饱水条件的增益。

旧模型与图示变化同号的为 {same("previous")}/18，新的为 {same("current")}/18。该比较包含参与估计的点。尤其 IR40a 和部分小变化时的留出误差较大。使用的是 5 秒湿度阶跃的峰值近似，不能据此声称已恢复每次短时气流变化的响应时序。

## 取哪侧的信号

[Yang 等](https://pmc.ncbi.nlm.nih.gov/articles/PMC12778575/)将两类下行神经与同侧转向联系起来。实际突触前区域由原始点集中的三对 LegNp 直接计数，口径是化学接触数。DNa02 与胞体同侧，DNg13 与胞体对侧。单纯把左右索引颠倒不能解决实验中的受器方向冲突。

| 下行类型 | 编号 | 胞体侧 | 左腿区接触 | 右腿区接触 |
|---|---|---|---:|---:|
{table(areas)}

对每颗接收者按其所有输入归一化，保留输入神经元的预估递质系数，计算单侧受器群到两侧下行神经的差。数值为同侧减对侧的两侧合计乘一百万，便于看小数，不能解释成转过的角度。允许回返。数值符号还依赖膜受体与突触后灵敏度。

| 跳数 | DNa02 干 | DNa02 湿 | DNa02 IR8a | DNg13 干 | DNg13 湿 | DNg13 IR8a |
|---:|---:|---:|---:|---:|---:|---:|
{table(paths)}

## 30% 与 70% 湿度交换

下表列出 {total:,} 组左右成对测试中的一部分。正值表示左转输入，负值表示右转，范围 −1 到 1。饱水应偏离 70%，缺水应偏向 70%。previous 为基准程序，sensory 保留中枢比较并更新受器。native 为用全图一至六跳传递的组合替换原群体比较。opponent 只撤掉这项比较，zero 撤掉三类受器。

| 设置 | 切断 | 饱水左湿 | 饱水右湿 | 缺水左湿 | 缺水右湿 |
|---|---|---:|---:|---:|---:|
{table(sheet)}

在原群体比较下，缺水、关闭 Lkr 时方向回到避湿。三种下行读出和四种递质约定构成的 12 个直接投射比较中，{sum(v["bothStates"] for v in matrix)} 个装置同时通过两端和左右互换，{sum(v["threeDirections"] for v in matrix)} 个符合三类受器的全部方向。此结果约束当前的受器和投射近似，不能推断直接下行在活体无关。单受器切断后的转向强度也不能直接和一组动物的 T 迷宫偏好等同。

## 复算

按[原始数据准备](../thirst/REPRODUCE.md)设置 Python 环境，另需要 Poppler 中的 pdfimages。依次运行 `python3 tools/moist_receptors.py --check`、`python3 tools/moist_paths.py --check`、`node moisture/test.mjs --check` 和 `python3 tools/visceral_report.py --check`。
""",
    )


if __name__ == "__main__":
    oral()
    moisture()
