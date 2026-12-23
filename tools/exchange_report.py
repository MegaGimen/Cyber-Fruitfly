"""Read the calibration and distinguish individual holds, measurement bands and external survival."""
import json, sys
from statistics import mean
from pathlib import Path

root = Path(__file__).resolve().parents[1]
folder = root / "results/unified/exchange"


def row(*v):
    return "| " + " | ".join(map(str, v)) + " |"


def table(*cols):
    return [row(*cols), row(*["---"] * len(cols))]


def checked(dest, data):
    if "--check" in sys.argv:
        assert data == dest.read_text()
    else:
        dest.write_text(data)


def main():
    read = json.loads((folder / "measurements.json").read_text())
    power = json.loads((root / "exchange/power.json").read_text())
    measured = read["oxygen"]
    samples = measured["samples"]
    fit = read["cross"]
    assert len(samples) == len(fit["predictions"]) == 80
    extra = {}
    for k in fit["models"]:
        extra[k] = []
    for v, pred in zip(samples, fit["predictions"]):
        assert v["id"] == pred["id"] and v["batch"] == pred["day"]
        assert abs(v["o2"] * 20.1 / 3.6 - v["power"]) < 1e-6
        same = [
            q
            for q in samples
            if q["batch"] != v["batch"]
            and v["sex"] == q["sex"]
            and v["condition"] == q["condition"]
        ]
        assert pred["n"] == len(same)
        assert abs(mean(q["power"] for q in same) - pred["estimate"][4]) < 1e-6
        assert (
            abs(
                mean(q["power"] / q["mg"] for q in same) * v["mg"] - pred["estimate"][5]
            )
            < 1e-6
        )
        for k, h in zip(fit["models"], pred["estimate"]):
            extra[k].append(abs(v["power"] - h))
    assert all(abs(mean(values) - fit["mae"][k]) < 1e-7 for k, values in extra.items())
    text = [
        "# 维持机体和驱动翅膀分别耗多少能量",
        "",
        "[原始数据与校验值](measurements.json) · [事先说明的比较](../../../exchange/PLAN.md) · [氧耗换算](../../../tools/exchange_data.py) · [热收支](../../../exchange/budget.mjs)",
        "",
        f"[Wat 等](https://doi.org/10.1371/journal.pbio.3000595)测量羽化后 5 日龄的未交配 Oregon-R，25 °C，单只置于 5 mL 容器，食物或 0.7% 琼脂糖。S2 数据有 {measured['n']:,} 条读数，{len(samples)} 只，{measured['batches']} 个测量日。每只独立计算第 2 至 22 小时的平均耗氧，再将每组 20 只等权平均。按 [20.1 J/mL 氧](https://doi.org/10.1242/bio.023994)折算。该换算近似忽略不同氧化底物之间的差别。原始呼吸商和二氧化碳未用于替换耗氧或筛除离群记录。",
        "",
        "## 氧气换算的平均日常功率",
        "",
        "功率单位为 µW。主列是组均值 ± 均值标准误。另将六段按各自时长加权，或包含每只动物的全部 22 次测量。各列共用动物。末列假设能量正好有 4.1 J，并按该组功率连续消耗，忽略其他死亡原因、活动和补给。它只说明量纲关系。",
        "",
        *table("组别", "初始湿重 mg", "耗氧 µL/h", "主列", "时长加权", "全部", "满量程 h"),
    ]
    for r in fit["estimates"]:
        u = r["sex"]
        s = r["condition"]
        m = r["mean"]
        p = power[u][s]
        assert p == m["power"]
        g = ("雌" if u == "F" else "雄") + ("有食物" if s == "fed" else "无食物")
        text.append(
            row(
                g,
                f"{m['mg']:.3f}",
                f"{m['o2']:.3f}",
                f"{p:.2f} ± {r['sem']:.2f}",
                f"{m['byHour']:.2f}",
                f"{m['all']:.2f}",
                f"{4.1/(p*.0036):.1f}",
            )
        )
    text += [
        "",
        "## 按实验日期留出",
        "",
        "同一日期的所有动物一起移出训练统计。在剩余日期重新计算均值，用该值预测当天动物。已有四组汇总先于这个比较出现，所以这里属于交叉复算。充分使用性别与处理后，再提供真实个体湿重能进一步减小误差。目前三维机体惯性仍使用同一解剖模板，观察室采用性别与营养两项的估计，没有把个体实测湿重当成已知值。",
        "",
        *table("估计", "绝对误差均值 µW", "绝对误差小于旧值的个体数"),
    ]
    for k, label in zip(
        fit["models"],
        ["原常数 38", "总均值", "只有营养条件", "只有性别", "性别和营养条件", "同组单位质量的均值 × 实测体重"],
    ):
        text.append(
            row(
                label,
                f"{fit['mae'][k]:.3f}",
                sum(e < v for e, v in zip(extra[k], extra["prior"]))
                if k != "prior"
                else "—",
            )
        )
    text += [
        "",
        "## 对照另一篇不用气体换算的研究",
        "",
        "[Marron 等](https://pubmed.ncbi.nlm.nih.gov/12770001/)的断食组在 24 °C、0.5% 琼脂、五只同性一管的条件下测量了碳水化合物、脂肪和蛋白质的减少速率。用表 3 的三类热值乘以表 2 的质量斜率。另保留印刷的合计功率。右栏将 25 °C 无食物的耗氧估计用原模型的 Q10=2 换到 24 °C。",
        "",
        *table("性别", "原常数在 24 °C", "表 2 重算", "表 3 印刷值", "耗氧推算，µW"),
    ]
    for sex, label in [("M", "雄"), ("F", "雌")]:
        t = read["independent"][sex]
        text.append(
            row(
                label,
                f"{38*2**-.1:.2f}",
                f"{t['computedUW']:.2f}",
                f"{t['printedUW']:.2f}",
                f"{power[sex]['starved']*2**-.1:.2f}",
            )
        )
    text += [
        "",
        "雌性脂肪一项的印刷数字不能完全互相还原。表 2 为每小时减少 1.441 µg，按 39.3 J/mg 得到 0.05663 J/h。表 3 写作 0.0667 J/h。现有信息不能决定哪一项有误，两个版本都没有用于拟合本次修正。这里只比较断食，干燥失水组不可混入。",
        "",
        "## 另批持续有水的断食存活",
        "",
        "Wat 等 S4 的原始记录，未交配、羽化后 5 至 7 天，0.7% 琼脂，每 12 小时计数一次。表内是记录到死亡的观察时刻，中位数对应一个 12 小时观察区间。原表这三张工作表的事件列均为 1。",
        "",
        *table("品系", "雄蝇 n", "雄蝇中位 h", "雌蝇 n", "雌蝇中位 h"),
    ]
    total = 0
    for strain in ["Canton-S", "w^1118", "Oregon-R"]:
        vals = []
        for sex in "MF":
            q = read["history"][strain + " " + sex]
            assert sum(v for _, v in q["deaths"]) == q["n"]
            vals.extend([q["n"], int(q["median"])])
            total += q["n"]
        text.append(row(strain, *vals))
    assert total == 979
    text += [
        "",
        "另见 [Arntsen 等补图 S4A](https://doi.org/10.1016/j.isci.2026.117524)，交配后、2 日龄、1% 琼脂，普通受体组跨过半数存活的区间约为雄 36–48 小时、雌 60–72 小时。两个研究的日龄、营养背景、品系和分组不同。不把这两批死亡记录叠加，也不使用它们决定果蝇何时死亡。",
        "",
        "## 模型边界",
        "",
        "原模型 38 µW、25 °C 若恒定，满储备最多支持约 30.0 小时的纯基础消耗。新模型将之前的基础项换成两端的个体均值，现有归一化胰岛素信号只作为营养代理。生理状态在两组之间的线性插值没有快时程的直接标定。保留飞行的绝对附加功率、步行相对开销、温度系数和蒸发。活动测量已含笼中活动，额外计算足部耗能可能部分重复。另有日常总量固定的比较。",
        "",
        "4.1 J 仍是参考能量尺度。已测得的相对体脂、葡萄糖和糖原与组织释放的全部可用能量不等价。按固定能量尺度和本次功率计算，雌蝇的满量程时间仍短于雄蝇，与实测的性别次序相反。续算需另查储备大小和可动用比例。三场地的原始长程试验不受这一候选身体影响。",
        "",
        "复核用 `python3 tools/exchange_data.py --check`、`python3 tools/exchange_report.py --check` 和 `node exchange/check.mjs`。热收支检查覆盖 7,200 个不同的温度、湿度、足部负荷、振翅强度、营养和性别组合，分别核对一次蒸发、胸部温度和非零拍翅的额外功率。",
    ]
    checked(folder / "README.md", "\n".join(text) + "\n")
    print(len(samples), total, fit["mae"])


if __name__ == "__main__":
    main()
