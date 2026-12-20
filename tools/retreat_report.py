"""Verify the motor pool audit and paired walking contrasts."""
from pathlib import Path
from itertools import product
from collections import Counter
from math import isfinite, atan2, sin, cos
import sys, json

here = Path(__file__).resolve().parents[1]
dst = here / "results/life"
load = lambda f: json.loads(f.read_bytes())


def save(name, text):
    target = dst / name
    if "--check" in sys.argv:
        assert target.read_text() == text, name
    else:
        target.write_text(text)


def audit():
    g = load(here / "motion/retreat.json")
    m = load(dst / "retreat-motor.json")
    c = m["anatomy"]
    assert [len(g["groups"][k]) for k in ("mdn", "relay", "legMN")] == [4, 519, 381]
    assert c["uncertain"] + c["excitatory"] + c["inhibitory"] == c["relay"]
    for k, v in [
        ("input", "mdn>relay"),
        ("output", "relay>legMN"),
        ("direct", "mdn>legMN"),
    ]:
        assert c[k] == {
            "edges": len(g["edges"][v]) // 3,
            "count": sum(g["edges"][v][2::3]),
        }
    assert len(m["rows"]) == 126
    variants = [
        "all",
        "previousTypes",
        "noLBL40",
        "no07B",
        "additional",
        "noUncertain",
        "direct",
    ]
    assert set(
        (v["mode"], v["side"], v["level"], v["scale"]) for v in m["rows"]
    ) == set(product(variants, [1, 2, 0], [0.5, 1], [82.5, 165, 330]))
    muscle = m["muscles"].index("Ti flexor MN")

    def values(k, side, level=1, scale=165):
        return next(
            v["values"][muscle][4:]
            for v in m["rows"]
            if (v["mode"], v["side"], v["level"], v["scale"]) == (k, side, level, scale)
        )

    out = [
        "# 后退通路能传到哪些运动神经元",
        "",
        "[重建程序](../../motion/retreat_map.py) · [接触表](../../motion/retreat.json) · [隔离投射](../../motion/retreat-bench.mjs) · [全部 126 个读数](retreat-motor.json) · [方法](../../motion/GROUND.md)",
        "",
        f"从同一份雄性连接组取出四个 MDN 及原有 {c['motors']} 个腿部运动神经元。MDN 左侧胞体编号为 11288 和 12348，右侧为 10763 和 11332。保留所有直接边及只经一个腹神经索内部神经元的边。共有 {c['relay']} 个候选中继。原有 LBL40、IN07B010 各两枚，全部仍在表中。这里的候选没有按运动方向或试验结果筛选。",
        "",
        "| 路径 | 有连接的有向细胞对 | 化学突触接触数 |",
        "|---|---:|---:|",
    ]
    for key, label in [
        ("direct", "MDN 至腿运动池"),
        ("input", "MDN 至全部中继"),
        ("knownInput", "其中至原两类中继"),
        ("output", "全部中继至腿运动池"),
        ("knownOutput", "其中原两类至腿运动池"),
    ]:
        out.append(f"| {label} | {c[key]['edges']:,} | {c[key]['count']:,} |")
    out += [
        "",
        f"在 {c['relay']} 枚中继里，原始传出权重乘以 +1 的有 {c['excitatory']} 枚，乘以 −1 的有 {c['inhibitory']} 枚，另有 {c['uncertain']} 枚带中间系数。系数为递质估计。接触表不含真实膜电导，路径数也不能相乘当作突触数。",
        "",
        "## 左右后腿胫节屈肌的隔离输入",
        "",
        "按胞体侧别单独或同时输入恒定活动，直接投射与一级中继投射相加。每个中继对输入接触加权后使用双曲正切饱和。表中输入取 1，中继分母 165。另测输入 0.5 和两倍、半倍分母的组合。去掉某一类时不为其他细胞重新分配增益。只用有符号电流近似，不提供空间位置、规定偏航或运动目标。每格为左、右后腿读数。",
        "",
        "| 中继处理 | 左 MDN | 右 MDN | 双侧 | 同侧较强的单侧条件 |",
        "|---|---:|---:|---:|---:|",
    ]
    for k, desc in zip(
        variants,
        ("保留全部", "仅原两类", "去 LBL40", "去 IN07B010", "仅新增候选", "去不确定系数", "无中继"),
        strict=True,
    ):
        table = [" / ".join(f"{x:.2f}" for x in values(k, side)) for side in (1, 2, 0)]
        n = sum(
            values(k, side, level, scale)[side - 1]
            > values(k, side, level, scale)[2 - side]
            for side, level, scale in product([1, 2], [0.5, 1], [82.5, 165, 330])
        )
        out.append("| " + desc + " | " + " | ".join(table) + f" | {n}/12 |")
    out += [
        "",
        "完整投射在表中两种单侧输入下均为同侧屈肌电流较强。去掉 LBL40 后，两种输入的偏差方向都发生反转。不能由此推断切断 LBL40 能改善行为。[活体研究](https://doi.org/10.1038/s41467-020-19936-x)显示后腿支撑发力和摆动开始分别依赖不同环节。这里既未确认 LUL130 与本表中某个编号的对应关系，也没有把这 519 个候选的静态电流当作已复现的转弯。关节运动还依赖步相、足部着力、转向驱动以及腰胸姿态。",
        "",
        "原自由运动模型仍使用原两类中继及直接路径。新提取的表用于机制核查。复现用 `node motion/retreat-bench.mjs --check` 与 `python3 tools/retreat_report.py --check`。",
    ]
    save("retreat-motor.md", "\n".join(out) + "\n")
    print(
        "Rechecked 519 candidate relays, 381 motor neurons and 126 current measurements"
    )


def walking():
    a = load(dst / "motion-unilateral.json")
    b = load(dst / "motion-ground.json")
    assert a["steps"] == b["steps"] == 250 and a["columns"] == b["columns"]
    assert a["options"] == b["options"] and b["cut"] == dict(flight=True)
    groups = [
        ("不限制飞行 · 原初态", a["rows"], [13691, 46337]),
        ("抑制飞行 · 相同初态", b["rows"][:14], [13691, 46337]),
        ("抑制飞行 · 新初态", b["rows"][14:], [29371, 72617]),
    ]
    out = [
        "# 后退刺激时是否真的由腿部承重",
        "",
        "[设计与判据](../../motion/GROUND.md) · [自由个体](motion-unilateral.json) · [飞行断路](motion-ground.json) · [后腿神经元](retreat-motor.md)",
        "",
        "无食物无障碍，0.5 秒后持续刺激两秒。LC16 和 MDN 的单侧、双侧输入分别计算。未直接设定偏航或步态。前 700 ms 和完整两秒的运动从同一时刻起算。角度为弧度，位移为 mm，绝对前进距离沿每步开始时的朝向投影。正偏航向左。偏航与前进差值都以同一初态、同一飞行条件下的未刺激组为参照。支持读数按每个 10 ms 步的实际接触计算。",
    ]
    for label, rows, seeds in groups:
        assert len(rows) == 14
        out += [
            "",
            "## " + label,
            "",
            "| 初态 | 输入 | 窗口 s | 承重 s | 首次触边 s | 超过八成承重且未触边 | 偏航差 | 前进差 | 有符号前进 | 承重退行 s | 方向符合 |",
            "|---|---|---:|---:|---:|---|---:|---:|---:|---:|---|",
        ]
        refs = {x["seed"]: x for x in rows if x["arm"] == "baseline"}
        trials = {}
        for x, (seed, (arm, side)) in zip(
            rows,
            product(
                seeds, [("baseline", 0)] + list(product(("LC16", "MDN"), (1, -1, 0)))
            ),
            strict=True,
        ):
            assert (x["seed"], x["arm"], x["side"]) == (seed, arm, side)
            h = x["history"]
            assert len(h) == 50 and [t[0] for t in h] == list(range(5, 251, 5))
            assert not x["intake"] and not x["through"] and not x["contacts"]
            assert h[:10] == refs[seed]["history"][:10]
            assert all(len(z) == len(a["columns"]) and all(map(isfinite, z)) for z in h)
            for end, k in [(120, "through120"), (250, "through250")]:
                t = (end - 50) / 100
                v = x[k]
                u = refs[seed][k]
                assert 0 <= v["support"] <= t + 0.000001
                assert v["retreat"] + v["toward"] <= v["support"] + 0.000001
                touch = x["rim"]
                eligible = v["support"] >= 0.8 * t - 1e-6 and (
                    touch == None or touch > end
                )
                dy = v["yaw"] - u["yaw"]
                dx = v["along"] - u["along"]
                ok = dy * side < 0 if side else dx < 0
                trials[seed, arm, side, k] = dict(
                    match=ok, eligible=eligible, backward=v["along"] < 0
                )
                name = arm + (
                    {1: "左", -1: "右", 0: "双"}[side] if arm != "baseline" else ""
                )
                out.append(
                    f"| {seed} | {name} | {t:.1f} | {v['support']:.2f} | {'—'if touch==None else f'{touch/100:.2f}'} | {'是'if eligible else '否'} | {dy:.3f} | {dx:.2f} | {v['along']:.2f} | {v['retreat']:.2f} | {'—' if arm=='baseline' else '是' if ok else '否'} |"
                )
        for t, k in [(0.7, "through120"), (2, "through250")]:
            for arm in ("LC16", "MDN"):
                signs = sum(
                    all(trials[s, arm, side, k]["match"] for side in (-1, 1))
                    for s in seeds
                )
                clear = sum(
                    all(trials[s, arm, side, k]["eligible"] for side in (-1, 1))
                    and trials[s, "baseline", 0, k]["eligible"]
                    for s in seeds
                )
                straight = sum(trials[s, arm, 0, k]["match"] for s in seeds)
                retreat = sum(trials[s, arm, 0, k]["backward"] for s in seeds)
                out += [
                    "",
                    f"{arm} 的 {t:.1f} 秒窗口里，两侧相对对照都出现预期偏航 {signs}/2，双侧刺激使前进减少 {straight}/2，双侧刺激产生净后退 {retreat}/2。对照和两个单侧组均有足够支撑且未触边的初态 {clear}/2。",
                ]
    out += [
        "",
        "方向符合指相对同条件对照出现预期符号。双侧刺激使个体前进得更少，不保证净后退或走直线。以上全部记录都保留。有明显飞行或边缘碰撞时，偏航不能单独归因于步行控制。生存和自由避障试验不施加这些细胞刺激。",
        "",
        "复核使用 `python3 tools/retreat_report.py --ground --check`。",
    ]
    save("ground.md", "\n".join(out) + "\n")
    print("Paired controls and both time windows rechecked")


if __name__ == "__main__":
    audit()
    if "--ground" in sys.argv or (dst / "ground.md").exists():
        walking()
