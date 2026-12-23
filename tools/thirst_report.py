"""Summarize the anatomical and passive thirst probes, including nonresponders."""
from pathlib import Path
import json, csv, sys, collections

root = Path(__file__).resolve().parents[1]
folder = root / "results/unified/thirst"


def read(file):
    return json.loads((folder / (file + ".json")).read_text())


def publish(file, body):
    data = body.strip() + "\n"
    dest = folder / file
    if "--check" in sys.argv:
        assert dest.read_text() == data
    else:
        dest.write_text(data)


def row(*items):
    return "| " + " | ".join(map(str, items)) + " |"


def section(rows):
    return "\n".join(rows)


def main():
    n = read("network")
    a = read("activity")
    groups = read("convergence")
    cells = collections.defaultdict(list)
    count = 0
    err = 0
    by = []
    for rec in a["rows"]:
        for t in rec["actors"]:
            count += 1
            err = max(err, t["error"])
            assert len(t["cells"]) == 69
            for q in t["cells"]:
                cells[q["type"]].append(q)

            def select(label):
                return sum(q["arrivals"] for q in t["cells"] if q["type"] == label)

            by.append(
                row(
                    rec["key"],
                    t["index"] + 1,
                    t["touches"],
                    select("GNG101"),
                    select("pC1x_a"),
                    select("NPFL1-I"),
                    t["fired"],
                )
            )
    assert count == 20 and len(a["rows"]) == 13 and err < 1e-4
    cols = []
    for tag, group in sorted(cells.items()):
        ids = sorted(set(q["body"] for q in group))
        assert len(ids) * count == len(group)
        cols.append(
            row(
                tag,
                len(ids),
                sum(q["arrivals"] for q in group),
                f'{min(q["low"]for q in group):.4f}',
                f'{max(q["high"]for q in group):.4f}',
                sum(q["pulses"] for q in group),
            )
        )
    assert (
        sum(x["arrivals"] for x in cells["GNG101"]) == 20
        and sum(x["arrivals"] for x in cells["pC1x_a"]) == 103
    )
    assert not sum(x["pulses"] for z in cells.values() for x in z)
    publish(
        "ACTIVITY.md",
        f"""
# 找到解剖路径后，实际到达了多少信号

[主报告](README.md) · [原始记录](activity.json) · [测量程序](../../../unified/p1_measure.mjs)

观察室复眼版，13 种释放条件，20 只次雄蝇。各取前 4.5 秒，其中包含同起点的化学对照。以 0.1 ms 时钟记录从 {a["sources"]:,} 个可能上游通过 {a["wires"]:,} 对细胞的 {a["contacts"]:,} 个接触到达 69 颗候选的信号。每 10 ms 重建一次膜电位，与只读的实际电位比较，最大差 {err:.2e} mV。每半秒核对所有同场个体的位置、摄入和部分神经计数。

事件按一次传递到一颗目标计，同一上游的多个解剖接触决定传递量。电位是相对 −52 mV 的模型内变化，发放阈值为上升 7 mV。上、下界含起始零值。记录没有给任何候选额外输入。GNG101 在果园三组没有传入，另外四个条件合计有 20 次传入。pC1x_a 有 103 次传入。所有受测目标合计仍无发放，所以不能说这一桥接通路已经驱动行为。

| 类型 | 细胞数 | 突触事件 | 最低 mV | 最高 mV | 受测细胞发放 |
|---|---:|---:|---:|---:|---:|
{section(cols)}

## 各个体

足触帧沿用原接触取样。全图的 NPFL1-I 与原有独立的局部神经活动计算要分开理解。全图未发放时仍可能有局部驱动。没有新增湿度、翅缘和咽部受器的结果不能推断这些传入在活体中不会产生作用。

| 释放条件 | 个体 | 足触帧 | GNG101 传入 | pC1x_a 传入 | NPFL1-I 传入 | 69 颗合计发放 |
|---|---:|---:|---:|---:|---:|---:|
{section(by)}
""",
    )
    female = read("female")
    fw = []
    for t in ["CB0060", "CB0066"]:
        v = next(q for q in female["groups"] if q["type"] == t)
        for key, phase in [
            ("single", "单颗去重"),
            ("pair", "明确左右各一颗"),
            ("matched", "双侧较大数"),
            ("unique", "同类合并"),
        ]:
            fw.append(row(t, phase, *v["merged"][key]["counts"], v["ovi"]))
    candidates = ["SMP712m", "SMP714m", "ICL010m", "SIP128m"]
    values = []
    for name in candidates:

        def locate(records):
            return next(r for r in records if r["type"] == name)

        rank = locate(read("ranks"))
        rings = locate(read("ring_groups"))
        activity = n["streams"][name]
        dist = locate(read("lobes")["proximity"])
        values.append(
            row(
                name,
                rank["n"],
                "/".join(rank["nt"]),
                f'{dist["median"]:.2f}',
                rings["g34"]["coverage"],
                rings["g45"]["coverage"],
                activity["pC1"],
                activity["toTypes"]["oviIN"],
            )
        )
    proximity = read("proximity")
    comparisons = []
    for key, v in groups["labels"].items():
        for target in candidates + ["NPFL1-I", "oviIN", "5thsLNv_LNd6"]:
            p = proximity["groups"][key]["probe"][target]
            r = v["routes"][target]
            comparisons.append(
                row(
                    key,
                    target,
                    r["to"]["total"],
                    r["back"]["total"],
                    len(r["to"]["middle"]),
                    p["direct"],
                    f'{p["quartiles"][1]:.2f}',
                    f'{p["fractions"][2]*100:.2f}%',
                )
            )
    n0 = read("anchors_rank")
    n1 = read("region_rank")
    a0 = read("isolated")
    assert (
        len(read("anchor_cable")) == 297
        and a0["total"] == len(read("all_cable")) == 4133
    )
    assert n0["all20"]["best"][0] == "GNG101" and n1["all20"]["best"][8] == "GNG101"
    assert all(
        a0["tests"]["trogon"][str(i)]["cells"][0]["body"] == 19055 for i in [4, 8, 12]
    )
    assert female["n"] == 3314 and female["withOvi"] == 165
    assert n["pC1Count"] == 156
    c = groups["labels"]["GNG101"]
    inputs = c["inputs"]["pooled"]
    table = []
    for item in c["above"][:8]:
        t = item["top"][:2]
        table.append(
            row(
                item["type"],
                item["count"],
                *item["toPair"],
                item["sensory"],
                item["all"],
                "、".join(n + " " + str(m) for n, m in t),
            )
        )
    m = proximity["groups"]["GNG101"]
    assert m["cohort"]["count"] == 803 and m["bilateral"]["count"] == 236
    publish(
        "README.md",
        f"""
# 雄蝇缺水时，哪条神经通路会改变同伴追踪

[实验顺序](../../../unified/thirst-plan.md) · [逐个体活动](ACTIVITY.md) · [观察室](https://megagimen.github.io/Cyber-Fruitfly/?scene=thirst) · [复算](REPRODUCE.md)

**目前只能确定候选连接。** 含同伴的果园在复眼版里有 1/4 次喝到水，同位置独处为 3/4。[真实摄入](../radial/LIVING.md)是结果。没有程序根据“遇到异性”压低水源价值。这里查的是成年雄蝇的传入能否解释这种差异。缺水并没有被直接注入任何新候选。

## 谁可能是 Janu-AstA

[Landayan 等](https://doi.org/10.7554/elife.66286)区分寻水和摄水。TRIC 的缺水相关增强出现在 Janu-GABA1，不能把同一个增强直接指定给 Janu-AstA。[Wang 的学位论文](https://escholarship.org/content/qt2pr415gs/qt2pr415gs.pdf)描述了雄性 NPF-M 与 AstA-R2 相关实验、Janu-AstA 的上升神经输入和卵相关回路。[后续预印本](https://doi.org/10.64898/2026.10.08.757749)尚未同行评议，这里只用其摘要作补充。三类独立检验留下了不一致的地方。

1. [FlyWire 3.2.0 注释](https://github.com/flyconnectome/flywire_annotations/tree/v3.2.0)的两条 CB0060 记录将已知递质列为 allatostatin-a，引用 Landayan 的免疫染色。原始根号为 720575940627426835 和 720575940614109586。[雄性同型](https://reiserlab.org/celltype-explorer-drosophila-male-cns/types/GNG101_R.html)是 GNG101，编号 14134、524224。雄性标本中这两颗的快速递质共识均不明确，不能以免疫染色决定快速电流的符号。
2. 依论文图注复核 [FAFB v783 的双侧连接](female.json)。逐颗上游和下游各以至少 5 个突触为界。参照为 17 个上游且多数上升，58 个下游含 52 个中央脑、6 个下行。在 {female['n']:,} 对左右各一颗的已命名中央脑类型中，{female['withOvi']} 对向 oviIN 合计至少 5 个接触。在这 165 对中，按三种左右合并方法，CB0060 与参照的数量差异都最小。单颗去重时它不排第一。不能精确复原原作者的人工配对或标本版本。
3. [Sterne 等](https://doi.org/10.7554/elife.71679)标记资料与 [19 份 SS45730 成像](stacks.json)有交叉。SS45730 还包含其它神经元。在 15 个 20× 原始样本中，1 个雄性、14 个雌性。其余 4 张是 63× 重复。按亮区覆盖，GNG101 在[最初 297 颗](anchors_rank.json)居首，在[扩至 4,133 颗](region_rank.json)后居第九，单张雄性排第十三。SS46912 提取的 trogon [独立单体骨架](isolated.json)在 4、8、12 μm 三个距离尺度都与 SMP745 的 19055 最接近。其 FlyWire 对应类是 CB0066，连接构成与参照相差大。不能把一种驱动线标注下的所有细胞视为同一个靶点。

| 雌性类型 | 合并方式 | 上游 | 下游 | 上升 | 感觉上升 | 中央脑输出 | 下行输出 | 到 oviIN 接触 |
|---|---|---:|---:|---:|---:|---:|---:|---:|
{section(fw)}

## 雄性 NPF-M 的四组候选

[Liu 等](https://doi.org/10.7554/elife.49574)和上述研究提供了 P1、雄性相关 NPF、触角叶附近胞体、SMP 分支和 CRE 末端等线索。这里保留 1,160 个雄性特有或可能特有的中枢细胞，另有 6 颗参照。按[同侧 CRE 输出和双侧 SMP 输入比例](ranks.json)初筛。以 [PAM 末端](reference_lobes.json)定义局部轴，将 CRE 接触投影到 [12 个角区](ring_groups.json)。表内两个交界的分数是各细胞覆盖角区数的中位数。[胞体距触角叶](lobes.json)近似为到抽样 ORN 末端的最近距离。pC1 总数 156，包含 8 颗 pC1x。不能将全部视为一条特定的 P1 驱动线。

| 类型 | 颗数 | 递质共识 | 胞体距触角叶 μm | γ3/4 | γ4/5 | 来自 pC1 接触 | 到 oviIN 接触 |
|---|---:|---|---:|---:|---:|---:|---:|
{section(values)}

没有单一候选满足全部独立证据。SMP712m 有接近的胞体与环形末端，数目和递质仍存疑。SMP714m 有六颗，胞体距离偏远。现有的 NPFL1-I 不能据此改名成 NPF-M。

## 从躯体到候选的上升信号

GNG101 在已追踪的边内合计 {inputs["total"]:,} 个输入接触，上升神经占 {inputs["all"]["ascending_neuron"]:,} 个。表中只统计确实到达这两颗目标的每一颗中继，另列其所有感觉输入。AN09B018 共有八颗，其中七颗确实到达该对。不得隐含第八颗也能传到目标。触翅、腹部及腿部输入混合，解剖名称不足以证明编码血淋巴渗透浓度。[逐根感觉神经](afferents.json) · [逐对连接](convergence.json)

| 上升类型 | 到达者 | 到左 | 到右 | 感觉输入接触 | 全输入 | 感觉来源前两项 |
|---|---:|---:|---:|---:|---:|---|
{section(table)}

## 无突触的几何邻近和有突触的路径

每一对的正向和反向接触列覆盖全脑。中继数要求从起点到同一颗中继、再到目标有两段独立实连，两个单对接触分别至少 5，排除起终点。后面三列只看同侧 SMP，其中距离及 5 μm 内比例先去掉直接相接的突触后点。距离是每颗细胞中位数的中位数，比例按全部剩余点数计算。

| 起点 | 目标 | 正向 | 反向 | 中继数 | SMP 正向 | 距离 μm | 5 μm 内 |
|---|---|---:|---:|---:|---:|---:|---:|
{section(comparisons)}

以 GNG101 两侧的突触前坐标作几何标尺，803 个有 SMP 点的雄性候选的中位距离为 {m["cohort"]["quartiles"][1]:.2f} μm，两侧各至少 20 个点的 236 个候选为 {m["bilateral"]["quartiles"][1]:.2f} μm。SMP712m 虽较近，对另两组参照的距离更短。[全部点位统计](proximity.csv)没有标明肽在哪释放，也没有测到受体分布。

从 GNG101 到 SMP712m 的五颗中继中包括 12366 与 521150，两颗均标为 pC1x_a。以上是图上的路径。[20 只次的短时记录](ACTIVITY.md)没有看到这两颗发放。不能把这次假设写进动物，替它决定何时放弃同伴去找水。
""",
    )


if __name__ == "__main__":
    main()
