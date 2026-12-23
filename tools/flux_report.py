"""Flight water budget and independent reference tables. No predictions of rescue."""
from pathlib import Path
import json, sys, math

base = Path(__file__).resolve().parents[1]
d = base / "results/unified/flux"


def row(*xs):
    return "| " + " | ".join(map(str, xs)) + " |"


def main():
    dat = json.loads((d / "measurements.json").read_text())
    calc = json.loads((d / "cost.json").read_text())
    sample = calc["diagnostic"]
    source = json.loads(
        (base / "results/survival3" / f"{sample['id']}.json").read_text()
    )
    assert (
        source["signature"] == sample["signature"]
        and source["final"]["flies"][0]["death"] == "water"
    )
    assert (
        abs(
            sample["initialNL"]
            + sample["absorbedNL"]
            - sample["overflowNL"]
            - sample["lossNL"]
            - sample["finalNL"]
        )
        < 1e-5
    )
    rest, *flight = dat["gas"]
    assert rest["waterN"] == 10 and all(v["waterN"] == 25 for v in flight)
    lines = [
        "# 失水与代谢产水不能重复记账",
        "",
        "[预定分析](../../../flux/PLAN.md) · [取数程序](../../../tools/flux_reference.py) · [测量值](measurements.json) · [同功率比较](cost.json) · [交叉检查](../../../flux/cost.mjs)",
        "",
        "## 先核对单位和实验对象",
        "",
        "当前模型依据[体水与蒸发实验图 4A](https://pmc.ncbi.nlm.nih.gov/articles/PMC11634026/)估计 30 °C 干燥条件下的水分减少。图 4A 以体水减少量除以达到一半死亡的时间，包含个体自身氧化产水的净影响。图 4B 则是气体分析仪的浓度读数，不能把图上的数值直接解释成每小时多少纳升。两种量也不能相加。",
        "",
        "独立参照是[Lehmann 等](https://pubmed.ncbi.nlm.nih.gov/10769223/)的[原文表 2、3](https://authors.library.caltech.edu/13628/1/LEHjeb00.pdf)。表 2 静息失水按质量变化估计，黑腹果蝇 10 只雌蝇为 30.1 ± 9.3 nL/h，环境 21–24 °C。表 3 是 25 只雌蝇系留测得的飞行额外排量，环境 23–25 °C，实验气流已干燥，扣除了飞行前的记录。这里只用黑腹果蝇一行，不混入另外三个物种的平均数。",
        "",
        "按原文的糖原氧化估算，每毫升 CO₂ 对应 1.19 mg 糖原，氧化每毫克糖原约产生 0.56 mg 水。用 1 µg 水近似 1 nL。功率采用每毫升 CO₂ 对应 21.4 J。表中的代谢产水从均值推算。没有原始协方差，未给净差附加虚假的误差线。",
        "",
        "| 飞行条件 | 额外 CO₂ µL/h | 额外功率 µW | 额外排水 nL/h | 代谢产水 nL/h | 额外净失水 nL/h |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for t, v in zip(["低出力", "悬停", "高出力"], flight, strict=True):
        pm = lambda xs: f"{xs[0]:.1f} ± {xs[1]:.1f}"
        lines.append(
            row(
                t,
                pm(v["co2ULh"]),
                f"{v['powerUW']:.2f}",
                pm(v["waterNLh"]),
                f"{v['glycogenEquivalentNLh']:.2f}",
                f"{v['netIncrementNLh']:.2f}",
            )
        )
    lines += [
        "",
        "## 同一额外功率下的对照",
        "",
        "保持 218 Hz，无平移或额外风速，按原身体的功率公式反求对应振幅。先固定体温和环境温度相同，取第一个时间步与无拍翅条件的差。没有模拟升温后的长期平衡。原公式以水汽压差、相对风速和翼幅修正静息基线。另试把实测额外排水按功率分段线性插值，然后扣去估计产水。每次预测都留出该档飞行数据，用另两档和零点，超过最大参考值时保持上界。",
        "",
        "| 环境 °C | 原静息净失水 nL/h | 低出力增量 | 悬停增量 | 高出力增量 | 原公式平均绝对误差 | 留一插值平均绝对误差 |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for s in calc["tests"]:
        x = s["data"]
        for a, b in zip(x, flight, strict=True):
            assert a["netTarget"] == b["netIncrementNLh"]
        vals = [
            s["restHypothesis"],
            *[g["modelExtra"] for g in x],
            s["oldMAE"],
            s["candidateMAE"],
        ]
        lines.append(row(s["t"], *[f"{v:.2f}" for v in vals]))
    lines += [
        "",
        "以上流量和误差均为 nL/h。三档增量的绝对误差都没有支持改用插值。静息基线在 24 °C 仍比另一实验的均值高约 11.24 nL/h。龄期、体重、温度、是否持续活动及测量方法均可能造成差异。无法从这三档雌蝇数据辨认雄蝇短促拍翅的水分开销，也不能凭一次静息差异改变第三批数值。",
        "",
        "## 缺食对照实际发生了什么",
        "",
        f"[第一场地 01 号](../../survival3/1-01-noFood.json)的起始体水为 {sample['initialNL']:.3f} nL，实际吸收 {sample['absorbedNL']:.3f} nL，原公式计入的净损失 {sample['lossNL']:.3f} nL，溢出 {sample['overflowNL']:.3f} nL，终点 {sample['finalNL']:.3f} nL。体水达到模型阈值时仍有 {sample['remainingJ']:.3f} J 储能。",
        "",
        f"该个体振翅支出 {sample['strokeJ']:.3f} J。若全按系留论文的糖原当量估计，对应 {sample['assumedGlycogenWaterNL']:.2f} nL 水。这个量不是丢失的补给。模型本来就在计算净损失，且同一只果蝇总能量里有 {sample['lipidJ']:.3f} J 来自脂质。不能断言这些翼肌实际消耗了多少糖原。这里没有更改体水或死亡时间。",
        "",
        "## 水汽方向实验的独立参考",
        "",
        "[Limbania 等](https://pmc.ncbi.nlm.nih.gov/articles/PMC10005904/)让雌蝇在系留装置自由偏航。读取图 2、4、5 的黑色中位线，取 25 秒试验最后 20 秒内朝向喷口 ±20° 的比例。每组 10 只，每只先对 2–3 次取均值。下表为图中组中位数，不能视作单个轨迹。原始 Figshare 下载在本环境返回 403，未恢复逐只统计量。",
        "",
        "| 图 | 处理 | 刺激 | 饱食饱水 | 缺食缺水 | 只缺食 |",
        "|---|---|---|---:|---:|---:|",
    ]
    for name, axes in dat["plume"].items():
        groups = {}
        for q in axes:
            for item in q["bars"]:
                k = (item["group"], item["stimulus"])
                assert item["nutrition"] not in groups.setdefault(k, {})
                groups[k][item["nutrition"]] = item["median"]
        for (group, src), values in groups.items():
            lines.append(
                row(
                    name[-1],
                    group,
                    "水汽" if src == "water" else "苹果醋",
                    *[
                        f"{values[k]*100:.1f}%" if k in values else "—"
                        for k in ["FH", "SD", "SH"]
                    ],
                )
            )
    lines += [
        "",
        "图 4 的 Orco filter 条件按原图使用滤纸苹果醋对照。图 5 比较 IR68a 神经元抑制及相应遗传对照。轴与黑线位置保留在测量文件中。数值仅作为后续盲测的定量参照，不给神经输入目标朝向。",
        "",
        "复查使用 `python3 tools/flux_reference.py --check`、`node flux/cost.mjs --check` 和 `python3 tools/flux_report.py --check`。",
    ]
    dest = d / "README.md"
    text = "\n".join(lines) + "\n"
    if "--check" in sys.argv:
        assert dest.read_text() == text
    else:
        dest.write_text(text)
    print("checked", len(lines))


if __name__ == "__main__":
    main()
