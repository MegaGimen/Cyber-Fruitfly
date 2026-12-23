"""Check independent mass losses from fig. 1,2. Do not fit lifespan."""
from pathlib import Path
from PIL import Image
import json, sys, subprocess, statistics
from exchange_data import local, out, save, read_sources
from exchange_report import checked, row

hours = [0, 12, 24, 36]
panels = {
    "M": dict(
        page=5,
        box=[195, 299, 520, 335],
        axis=[267, 48, 80],
        timeX=[133, 242, 350, 457],
        rows=[[181, 208, 241, 238], [138, 170, 198, 218], [122, 144, 142, 155]],
    ),
    "F": dict(
        page=4,
        box=[1290, 300, 520, 340],
        axis=[279, 60, 120],
        timeX=[138, 244, 350, 456],
        rows=[[218, 234, 245, 256], [151, 182, 227, 239], [136, 156, 157, 166]],
    ),
}


def main():
    sources = read_sources()
    data = json.loads((out / "measurements.json").read_text())
    pwr = {
        r["sex"]: r["mean"]["power"]
        for r in data["cross"]["estimates"]
        if r["condition"] == "starved"
    }
    results = {}
    text = [
        "# 能量储备的独立复核",
        "",
        "[文献坐标与读数](stores.json) · [耗氧比较](README.md) · [质量图和两张表的原文](https://pubmed.ncbi.nlm.nih.gov/12770001/)",
        "",
        "Marron 等的图 1 和图 2 分别给出 24 °C 下 5 日龄处女雌蝇和未交配雄蝇在持续供水、断食时的生化测量。只读对应 D. melanogaster 的左上小图。记录每个均值点的中心，横轴为小时。每个标记有覆盖和读图误差，不重建未公布的个体值。",
        "",
        row("性别", "时刻 h", "碳水化合物 µg", "脂肪 µg", "蛋白质 µg", "较开始减少 J"),
        row(*["---"] * 6),
    ]
    for sex, d in panels.items():
        y0, ymax, maxval = d["axis"]
        x, y, w, h = d["box"]
        image = local / ("calorie" + sex)
        subprocess.run(
            [
                "pdftoppm",
                "-f",
                str(d["page"]),
                "-l",
                str(d["page"]),
                "-r",
                "300",
                "-x",
                str(x),
                "-y",
                str(y),
                "-W",
                str(w),
                "-H",
                str(h),
                "-singlefile",
                "-png",
                str(local / "dry.pdf"),
                str(image),
            ],
            check=True,
        )
        with Image.open(image.with_suffix(".png")) as im:
            for coords in d["rows"]:
                for x, y in zip(d["timeX"], coords):
                    assert (
                        sum(
                            max(im.getpixel((x + i, y + j))) < 100
                            for i in range(-9, 10)
                            for j in range(-9, 10)
                        )
                        >= 20
                    ), (sex, x, y)
        rates = data["independent"][sex]
        coef = rates["energyJPerMg"]
        mass = [[(y0 - y) * maxval / (y0 - ymax) for y in ys] for ys in d["rows"]]
        slopes = []
        for v, c in zip(mass, rates["rateMicrogramPerHour"]):
            slope = -statistics.linear_regression(hours, v).slope
            assert abs(slope - c) < 0.07, (slope, c)
            slopes.append(round(slope, 5))
        energies = [sum(w * v / 1000 for w, v in zip(coef, t)) for t in zip(*mass)]
        delta = [round(energies[0] - x, 6) for x in energies]
        upper = sum(coef[i] * mass[i][0] / 1000 for i in (0, 1))
        protein = coef[2] * (mass[2][0] - mass[2][-1]) / 1000
        heat = pwr[sex] * 2**-0.1
        candidate = upper + protein
        results[sex] = dict(
            raw=d,
            mass=[[round(v, 5) for v in a] for a in mass],
            slopes=slopes,
            delta=delta,
            carbAndFat=round(upper, 5),
            proteinLoss=round(protein, 5),
            power24=round(heat, 5),
            powerFromMass=round(delta[-1] / (36 * 0.0036), 5),
            conditionalJ=round(candidate, 5),
            conditionalHours=round(candidate / (heat * 0.0036), 4),
            fixedHours=round(4.1 / (heat * 0.0036), 4),
        )
        print(
            sex, slopes, results[sex]["conditionalJ"], results[sex]["conditionalHours"]
        )
        for i, h in enumerate(hours):
            text.append(
                row(
                    "雄" if sex == "M" else "雌",
                    h,
                    *[f"{v[i]:.2f}" for v in mass],
                    f"{delta[i]:.3f}",
                )
            )
    text += [
        "",
        "以表 3 中每毫克 17.6、39.3 和 17.8 J 计算三类物质随时间减少的热值。前 36 小时的减少量由两个端点直接相减。另用全部四个时刻重新估计直线斜率，与表 2 对照。图中不是同一只果蝇的多次测量，实验也没有报告每只的初始储量与最终死因之间的对应。",
        "",
        row(
            "性别",
            "质量差折算 µW",
            "独立耗氧折算 µW",
            "初始碳水与脂肪 J",
            "已动用蛋白质 J",
            "条件总量 J",
            "换算 h",
            "旧满量程 h",
        ),
        row(*["---"] * 8),
    ]
    for k, v in results.items():
        text.append(
            row(
                "雄" if k == "M" else "雌",
                *[
                    f"{v[t]:.2f}"
                    for t in (
                        "powerFromMass",
                        "power24",
                        "carbAndFat",
                        "proteinLoss",
                        "conditionalJ",
                        "conditionalHours",
                        "fixedHours",
                    )
                ],
            )
        )
    text += [
        "",
        "条件总量假设能动用全部起始碳水和脂肪，加上前 36 小时观察到减少的蛋白质。脂类萃取含不能随意消耗的成分，测得的蛋白变化也不代表全部蛋白储备。换算小时仅等于这个总量除以固定的断食功率，不含后续功率变化和水分限制。数据来自不同实验室和种群。",
        "",
        "该估计缩小了统一 4.1 J 上限带来的性别差异，但不能据此说明真实存活时间已吻合。保留 4.1 J 为原有模型能量单位，不能把蛋白质总量全部换成能量，也不能按期望存活时间反推储量。",
        "",
        "复核使用 `python3 tools/exchange_stores.py --check`。",
    ]
    save(out / "stores.json", dict(source=sources["dry.pdf"], sex=results))
    checked(out / "STORES.md", "\n".join(text) + "\n")


if __name__ == "__main__":
    main()
