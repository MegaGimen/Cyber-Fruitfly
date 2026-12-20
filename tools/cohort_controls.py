"""Separate fluid, calorie supply and expenditure for all nine paired controls."""
from pathlib import Path
import sys, json

root = Path(__file__).resolve().parents[1] / "results/cohort"
cases = {r["id"]: r for r in json.loads((root / "frozen.json").read_text())["cases"]}
out = [
    "# 去掉食物、热量或独立水源会怎样",
    "",
    "每个场地用同一个第 1 号初态。以下九场没有正常供给组，不能用于计算正常组的成功率。食物中的水也会被吸收。无热量甜液仍带水，摄入液体并不保证摄入能量。",
    "",
    "| 场次 | 起始能量 | 实际时长 h | 飞行占时 | 基础 / 步行 / 振翅支出 J | 经糖液补水 nL | 独立饮水 nL | 蒸发 nL | 溢出 nL | 结果 |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---|",
]
totals = []
for layout in range(1, 4):
    for mode in ("noFood", "sweetOnly", "noWater"):
        key = f"{layout}-01-{mode}"
        a = json.loads((root / (key + ".json")).read_text())
        cfg = a["cfg"]
        assert a["status"] == "finished" and cfg == cases[key]["cfg"]
        v = cfg["flies"][0]
        assert v == cases[f"{layout}-01-normal"]["cfg"]["flies"][0]
        (f,) = a["state"]["flies"]
        b = f["budget"]
        x = f["fluid"]
        t = a["state"]["ms"] / 3600000
        costs = [b[k] for k in ("basal", "walking", "stroke")]
        assert abs(sum(costs) - x["spentEnergy"]) < 1e-6 and b["eggs"] == 0
        w = x["swallowed"] - x["pure"]
        assert (
            abs(x["pure"] - f["waterNL"]) < 1e-6
            and abs(w - f["foodNL"] * 0.787774) < 1e-5
        )
        assert abs(x["swallowed"] - x["gut"] - x["absorbed"]) < 1e-5
        assert (
            abs(
                x["absorbed"]
                - x["evaporated"]
                - x["overflow"]
                - 650 * (f["water"] - v["water"])
            )
            < 1e-5
        )
        if mode == "noWater":
            assert (
                f["waterNL"] == f["drinks"] == x["pure"] == 0
                and x["ingestedEnergy"] > 0
            )
        else:
            assert x["ingestedEnergy"] == 0 and f["death"] == "energy"
            assert abs(v["energy"] - sum(costs)) < 1e-6
            totals.append(costs[2] / sum(costs))
        cause = {
            "energy": "能量耗尽",
            "water": "失水",
            "dehydration": "失水",
            None: "存活至 48 h",
        }.get(f["death"], f["death"])
        bill = " / ".join(f"{value*4.1:.3f}" for value in costs)
        out.append(
            f"| [{key}]({key}.json) | {v['energy']:.1%} | {t:.2f} | {f['timeAir']/(3600*t):.1%} | {bill} | {w:.1f} | {f['waterNL']:.1f} | {x['evaporated']:.1f} | {x['overflow']:.1f} | {cause} |"
        )
out += [
    "",
    "## 如何解释",
    "",
    f"六只无法获得热量的个体在 6.54 至 7.00 小时耗尽储备，振翅占总能量支出的 {min(totals):.1%} 至 {max(totals):.1%}。三只无热量甜味组都吞完了 2,580 nL 甜液。吸收的水有 1,941 至 1,950 nL 超出储水上限。溢出是模型的守恒项，尚未实现实蝇的全部排泄动力学。这里用[身体能量方程](../../endocrine/reserves.mjs)的 4.1 J 满量程换算，属于模型估计。",
    "",
    "无独立水源组只有第一场在 21.59 小时失水死亡。它从第一个食源吃到 330 nL 溶液，第二个为零。另两只个体都吃到了第二处，分别从糖液中得到 934.3 和 963.6 nL 的水，撑满 48 小时，独立饮水均为零。左栏的溶液带水量与右栏纯水量均按咽下的量计算，包括等待吸收的部分。",
    "",
    "[活体 AKH 饥饿研究](https://doi.org/10.1534/genetics.115.178897)在有湿琼脂的条件下追踪了约 24 小时的糖原消耗。模拟中的初始储备偏低、飞行负荷高、可自由飞行的箱体和液滴与实验条件有差异。六只都在 7 小时内死亡说明这套试验需要外部热量。该结果不能视为已经校准了活体的耐饥时间，也不能据此把耗竭时间硬改成 24 小时。",
    "",
    "数值核对用 `python3 tools/cohort_controls.py --check`。另见[整批结果](README.md)、[预先登记的判据](../../habitat/PROTOCOL.md)和[时间轴](https://megagimen.github.io/Cyber-Fruitfly/life.html)。",
]
report = root / "controls.md"
value = "\n".join(out) + "\n"
if "--check" in sys.argv:
    assert report.read_text() == value
else:
    report.write_text(value)
print("Verified 9 matched controls and separated liquid and caloric budgets.")
