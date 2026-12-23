"""Check matched adult and newborn flight tests and report the physical distinction."""
from pathlib import Path
from statistics import median
import json, sys, math
from collections import defaultdict

root = Path(__file__).resolve().parents[1]
folder = root / "results/unified/emergence"


def read(name):
    return json.loads((folder / (name + ".json")).read_text())


def line(cells):
    return "| " + " | ".join(str(v) for v in cells) + " |"


def extent(a, k, places=3):
    v = [r[k] for r in a]
    lo, hi = min(v), max(v)
    return f"{lo:.{places}f}" if lo == hi else f"{lo:.{places}f}–{hi:.{places}f}"


def main():
    measurements = read("measured")
    raw = read("loads")
    curves = json.loads((root / "emergence/curves.json").read_text())
    assert len(curves["minutes"]) == 23
    assert len(raw["fan"]) == 3 and all(len(c["bins"]) == 3 * 23 for c in raw["fan"])
    geom = raw["geometry"]
    assert geom["stations"] == 53 * 2 * 40 * 3
    labels = {
        "adult": "四日龄",
        "adultRef": "四日龄原版",
        "small": "新羽化",
        "adultShape": "新羽化，直接给成年翅",
        "fullArea": "新羽化，面积上界",
        "growing": "展开至一半",
        "adultAtWE": "展开末点",
        "heldAtWE": "相同翅龄原版",
    }
    groups = defaultdict(dict)
    for v in raw["rows"]:
        assert v["mode"] in labels and len(v["trace"]) == 11
        assert v["energy"] in [0.49, 0.64]
        key = (v["seed"], v["energy"])
        assert v["mode"] not in groups[key]
        groups[key][v["mode"]] = v
    assert len(groups) == 8 and len(raw["rows"]) == 64
    for key, v in groups.items():
        assert set(v) == set(labels)
        for a, b in [("adult", "adultRef"), ("adultAtWE", "heldAtWE")]:
            assert v[a]["age"] == v[b]["age"]
            assert v[a]["digest"] == v[b]["digest"]
        q = v["small"]
        assert q["age"] == v["adultShape"]["age"] == v["fullArea"]["age"] == 0
        assert q["initial"] == curves["curves"][q["shape"]][0][1]
        for k in ["small", "fullArea", "adultShape"]:
            y = v[k]
            r = y["initial"]
            mass = r ** (2 if k == "fullArea" else 4)
            assert math.isclose(y["peakBefore"] * mass, y["peakFree"], abs_tol=1e-12)
            if q["firstLoad"] is None:
                assert not y["firstLoad"]
                continue
            for col in ["raw", "stroke", "impulses", "ms", "pulses"]:
                assert q["firstLoad"][col] == y["firstLoad"][col]
            assert math.isclose(
                y["firstLoad"]["applied"], mass * q["firstLoad"]["raw"], abs_tol=1e-12
            )
    lines = [
        "# 刚羽化的翅膀能提供多少升力",
        "",
        "[计算方案](../../../emergence/PLAN.md) · [压力和翅脉测量](measured.json) · [64 个配对条件](loads.json) · [运动和受力复核程序](../../../emergence/test.mjs)",
        "",
        "## 翅长与时刻来自不同实验",
        "",
        "从 [Seong 等补图 S4](https://doi.org/10.1016/j.isci.2023.107502)中提取 69 个点。按轴坐标换算后四舍五入至分钟。与整数分钟的最大偏差为 "
        + f"{measurements['axis']['largestDeviationMin']:.3f} 分钟。主实验合并 Canton-S 的雌雄数据，按测点频数抽取，同一分钟可重复。没有用极端值截断分布。",
        "",
        "| 品系 | 雌 | 雄 | 范围 min | 中位数 min | 均值 ± 标准差 min |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for tag, d in measurements["minutes"].items():
        n, lo, md, hi, mu, sd = measurements["summary"][tag]
        assert len(d["M"]) + len(d["F"]) == n
        lines.append(
            line(
                [
                    tag,
                    len(d["F"]),
                    len(d["M"]),
                    str(lo) + "–" + str(hi),
                    md,
                    f"{mu:.2f} ± {sd:.2f}",
                ]
            )
        )
    p = measurements["pressure"]
    lines += [
        "",
        "Canton-S 的均值与[低干扰条件的 32.8 ± 12.8 分钟](https://pmc.ncbi.nlm.nih.gov/articles/PMC2717795/)接近。后者另有环境干扰延长等待时间的结果。本模型未实现按干扰程度改变时刻。",
        "",
        f"[Hadjaje 等图 2b](https://doi.org/10.1038/s41467-024-54527-0)的三条长度曲线分别保留了 "
        + "、".join(str(q["points"]) for q in measurements["wing"])
        + " 个测量时刻。第一时刻翅脉两端的直线距离各为末期的 "
        + "、".join(f"{q['length0']*100:.1f}%" for q in measurements["wing"])
        + f"。图 1d 的另一项压力记录有 {p['n']:,} 个点。按一分钟中位数达到最高一分钟的 90% 划分，连续高压区间为 {(p['end']-p['start'])/60:.0f} 分钟，中位压力 {p['medianPa']/1000:.3f} kPa。这个窗口只作复核，仿真没有给每只果蝇指定该压力曲线。",
        "",
        "研究中的 WE 计时与三条翅长曲线没有共同拍摄同步信号。主条件把 WE 对齐曲线末点，另存取起点和中点的重对齐结果。三种对齐、23 个时刻与 3 种形态共 207 个计算。展开初期的形状用等比缩小近似，未复现折痕或硬化，也未人为决定何时起飞。",
        "",
        "## 先看力，再看离地",
        "",
        "开阔地四个种子各运行两秒。第一种初态的储能 0.49，体水 0.94。第二种使用分养刚羽化时的储能 0.64 和体水 0.86。两个量都改变，不能将组间差别单独归因于饥饿。峰值为同一条件下四个个体各自峰值的范围，垂直合力包含近地气流影响。模型体重约 9.66 µN。翼肌脉冲列统计有功率神经元活动的个体数。",
        "",
        "| 储能 | 身体条件 | 有翼肌脉冲 | 离地 | 翅长比例起点 | 翅力峰值 µN（近地修正前） | 垂直合力峰值 µN | 最高离地 mm |",
        "|---|---|---:|---:|---:|---:|---:|---:|",
    ]
    for energy in [0.49, 0.64]:
        for k, label in labels.items():
            a = [v[k] for (seed, e), v in groups.items() if energy == e]
            assert len(a) == 4
            lines.append(
                line(
                    [
                        energy,
                        label,
                        str(sum(bool(r["pulses"]) for r in a)) + "/4",
                        str(sum(bool(r["flights"]) for r in a)) + "/4",
                        extent(a, "initial"),
                        extent(a, "peakFree"),
                        extent(a, "peakVertical"),
                        extent(a, "peakZ"),
                    ]
                )
            )
    reference = json.loads((folder.parent / "perception/offspring.json").read_text())
    reared = read("offspring")
    assert len(reared) == len(reference) == 25
    wings = []
    curves = json.loads((root / "emergence/curves.json").read_text())
    for r in reared:
        if "child" not in r:
            continue
        w = r["child"].pop("wing")
        wings.append(w)
        assert curves["minutes"][w["record"]] * 60 == w["end"]
        assert math.isclose(
            curves["curves"][w["shape"]][0][1], w["ratio"], abs_tol=1e-9
        )
        assert (
            w["maxForce"]
            == w["maxIsolated"]
            == w["pulses"]
            == w["fullWingEstimate"]
            == 0
        )
    # Check all retained measurements and timestamps rather than just totals.
    assert reared == reference
    young = [p["child"] for p in reared[1:] if "child" in p]
    assert len(wings) == len(young) + 1
    lines += [
        "",
        "四个低储能个体在首次产生非零翼力时，完整脉冲序列、胸部振幅、受力缩放前的力和首次发力时刻在三种新羽化配置下逐一相同。之后身体运动会反过来影响神经，不能假定后续脉冲也相同。该组直接使用成年翅时四只都离地，折叠和面积上界对照均没有离地。原分养储备组在此窗口都未出现翼肌脉冲。数秒表现不能决定首次飞行日龄。",
        "",
        f"四日龄与刚到展开末点的轨迹分别与旧版同龄个体逐步一致。{geom['stations']:,} 个翼缘采样点和 {geom['surfaces']} 次翼面几何复核通过。固定扫掠的 424 个几何对照中，{geom['changes']} 个在缩短翅长后干涉减小，其余相同。这些固定对照只验证几何关系，不计为自主运动。",
        "",
        "第一次测试将未修正的理论力和已受近地气流影响的翅力比较，发现模型还沿用成年扫掠半径。修正半径后又发现停振时残余流场仍在衰减，而当前不再施加修正。现在分别核对实际扫掠半径、近地作用前后的翼力和加在躯干上的支持力。所有受力核对保持绝对容差 10⁻⁹。",
        "",
        "## 在同一枚卵上复核身体发育",
        "",
        f"保留[母体产下的卵和原来的随机数](../perception/NURSERY.md)，重放[原始分养和 24 组其他分养](offspring.json)。其中有 {len(wings)} 次羽化，包括原始分养。前 30 秒相对成年翅长为 {min(w['ratio']for w in wings):.1%}–{max(w['ratio']for w in wings):.1%}。在这批身体和场地中，功率肌脉冲为零，即使换算为成年翅也没有翼力。除新增的翅膀读数外，25 次的阶段、时间、运动采样和摄入与前版的所有保存字段逐项相同。",
        "",
        f"另取的 24 组中，{len(young)} 次羽化，{sum(p['food']>0 for p in young)} 只在前 30 秒有食物摄入，{sum(p['water']>0 for p in young)} 只饮用纯水，{sum(p['flights']>0 for p in young)} 只起飞。每只模拟成虫都从同一枚卵的记录分开续算。这批处理只改了翅膀，当时仍使用双点口器。",
        "",
        "分养复查使用 `node perception/offspring.mjs --growth --check --all`。",
        "",
        "使用 `python3 tools/emergence_data.py --check` 复提论文数值，`node emergence/test.mjs --check` 复算各身体，`python3 tools/emergence_report.py --check` 复核分组、初始脉冲与此表。",
    ]
    width = None
    for item in lines:
        if not item.startswith("|"):
            width = None
            continue
        k = item.count("|")
        if width:
            assert width == k, item
        width = k
    path = folder / "README.md"
    s = "\n".join(lines) + "\n"
    if "--check" in sys.argv:
        assert path.read_text() == s
    else:
        path.write_text(s)
    print(len(raw["rows"]), len(groups), geom)


if __name__ == "__main__":
    main()
