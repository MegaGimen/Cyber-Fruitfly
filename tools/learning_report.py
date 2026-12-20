"""Rebuild the evidence for the paired continuous-life navigation tests."""

import json
import math
import statistics
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "results/habitat"
mean = statistics.mean


def read(name):
    return json.loads((BASE / (name + ".json")).read_text())


def learning():
    result = read("conditioning")
    rows = result["rows"]
    assert len(rows) == 96
    conditions = {
        "intact": "完整",
        "frozen": "冻结可塑性",
        "naive": "无糖",
        "random": "随机配对",
        "read": "切断记忆读出",
        "omission": "关闭预期反馈",
    }
    lines = [
        "| 处理 | 初测 | 获得 | 反转 | 消退 | 获得后向原侧 | 反转后向新侧 |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    theta = {}
    for arm, label in conditions.items():
        subset = [x for x in rows if x["arm"] == arm]
        assert len(subset) == 16
        assert {(x["seed"], x["first"]) for x in subset} == {
            (s, a) for s in result["seeds"] for a in (0, 1)
        }
        for row in subset:
            assert row["maxError"] < 1e-5 and row["steps"] == 5002
            assert all((v > 0) == (arm != "naive") for v in row["phases"])
            if arm in ("frozen", "naive"):
                assert not any(e["n"] for e in row["change"])
            for phase in row["tests"]:
                assert {p["left"] for p in phase["pair"]} == {0, 1}
                assert (
                    abs(
                        phase["turn"]
                        - mean(
                            p["raw"] * (1 if p["left"] == row["first"] else -1)
                            for p in phase["pair"]
                        )
                    )
                    < 1e-9
                )
        angles = [[x["tests"][i]["turn"] for x in subset] for i in range(4)]
        theta[arm] = m = list(map(mean, angles))
        acq, rev = sum(x > 0 for x in angles[1]), sum(x < 0 for x in angles[2])
        if arm == "intact":
            assert min(acq, rev) >= 12 and m[1] > 0 > m[2]
            assert abs(m[3]) < abs(m[2]) * 0.5
            assert all(
                x["tests"][1]["delta"] > 0 > x["tests"][2]["delta"] for x in subset
            )
        lines.append(
            "| "
            + label
            + " | "
            + " | ".join(f"{v:+.3f}" for v in m)
            + f" | {acq}/16 | {rev}/16 |"
        )
    for arm in ("naive", "frozen", "random", "read"):
        for i in (1, 2):
            assert abs(theta["intact"][i]) > abs(theta[arm][i])
    assert abs(theta["omission"][3]) > abs(theta["intact"][3])
    return "\n".join(lines)


def navigation():
    result = read("search")
    seeds = result["seeds"]
    assert len(seeds) == 12 and len(result["rows"]) == 132
    groups = {t: [x for x in result["rows"] if x["kind"] == t] for t in result["kinds"]}
    lines = [
        "| 处理 | 离开 | 回原位 | 平均重访次数 | 距原点 14 mm 内平均秒数 |",
        "|---|---:|---:|---:|---:|",
    ]
    labels = [
        "取走",
        "无积分",
        "无 PFNd",
        "无 hΔB",
        "无 PFL3",
        "无视觉校正",
        "转地标",
        "转地标且无校正",
        "原位保留",
        "有气味并移位",
        "自然耗尽",
    ]
    present = {}
    for k, label in zip(result["kinds"], labels, strict=True):
        rows = groups[k]
        assert [x["seed"] for x in rows] == seeds
        for x in rows:
            assert x["initial"] > 0 and x["error"] < 1e-5
            assert x["crossings"] == len(x["visits"])
            if x["return"] is not None:
                assert x["departure"] < x["return"] <= 30
                assert math.hypot(*x["visits"][0][1:3]) < 3.2
            if k == "deplete":
                assert x["stock"] < 1e-9
        dep = sum(bool(x["departure"]) for x in rows)
        hit = sum(bool(x["return"]) for x in rows)
        count = mean(x["crossings"] for x in rows)
        near = mean(x["near"] for x in rows)
        present[k] = (hit, count, near)
        lines.append(f"| {label} | {dep}/12 | {hit}/12 | {count:.2f} | {near:.2f} |")
    for k in ("intact", "compassVision"):
        assert present[k][0] > 6
    for k in ("integrator", "hDeltaB"):
        assert all(i > v for i, v in zip(present["intact"], present[k]))
    assert sum(bool(x.get("refed")) for x in groups["shift"]) >= 8
    assert all(
        a["series"] == b["series"]
        for a, b in zip(groups["rotateBlind"], groups["compassVision"])
    )
    assert all(
        a["series"] != b["series"] for a, b in zip(groups["rotate"], groups["intact"])
    )
    return "\n".join(lines)


def report():
    return f"""# 日常学习与短程导航

[清单](../../SURVIVAL.md) · [实验判据](../../habitat/TESTS.md) · [回路与引用](../../essay.md#917-同一只成虫能学会和更新什么)

## D3　单只连续生活中的气味学习

[96 场原始记录](conditioning.json) · [先行试验](conditioning-pilot.json) · [实验程序](../../habitat/conditioning.mjs)

每场 50.02 秒，成虫起始能量 32%、体水 94%。同一只成虫从初测连续活动到消退。两侧触角接收乙酸异戊酯和 1-己醇的受体信号，有限糖液薄层在预先指定的时段覆盖地面。接触、伸吻和咽泵自行发生。糖进入前肠后才有正强化。未把配对答案、试次顺序或正确方向交给蘑菇体。两种气味各有机会先配糖，每次探测左右交换，写入始终开放，冻结组除外。

每行 8 个种子 × 2 种奖赏顺序。表中数值是气味换侧校正后的平均身体偏航，单位 rad。正值朝向最初配糖的气味，负值朝向另一种。末两列按配对探测的实际偏航方向计数。两个顺序共享种子，不能当成独立的动物。

{learning()}

完整组两段训练均发生摄入，分段总量 14.33–22.93 nL。反转后种子 84062、乙酸异戊酯先配糖的那一场，蘑菇体效价已经换向，身体偏航仍指向原气味。消退看的是整组偏好减弱。关闭读出时，突触可以改变但偏航接近无糖对照。这里测了短期选择和更新，尚未验证跨天保持、自由场双目标逆转或长期记忆巩固。

## C3　离开后是否会回到食源附近

[132 场原始记录](search.json) · [开发记录](search-pilot.json) · [试验程序](../../habitat/search.mjs) · [原始接触表](../../motor/vector.json)

12 个独立朝向和随机初态在 11 种处理中配对。每场 30 秒。最初允许饮用 2 秒，随后直接移走整个无味液滴，既无气味也无湿度线索。离开原中心 7 mm 后再进入 3.2 mm 才算返回，留在原点的个体不计。完整组中 85990、63819、84415 未返回。自然耗尽使用 7.5 nL 小滴，种子 63819 未返回。

{navigation()}

地标在 3.6 秒旋转 90°。去掉视觉校正后，旋转与不旋转的逐个轨迹采样完全相同。保留原位时 12 场都没离开，说明持续取食无法证明重访。有气味的液滴在 2 秒时移到另侧，12/12 在新位置再次吞咽。此项包含重新闻到食源的作用。原点记忆由无气味的移除与耗尽试验证明。

两组使用[长时求解器](../../habitat/PROTOCOL.md)，能量与水分仍按真实时长积分。身体在空间中受力移动，腿部来自稳态步态采样，飞行使用预先积分的胸部响应表。没有全身关节、逐个肌肉伸缩或整图脉冲回放。分项成功只适用于上述输入和观察时长。

复查可运行 `node habitat/conditioning.mjs`、`node habitat/search.mjs`，再执行 `python3 tools/learning_report.py --check`。原始轨迹中每行依次为时间、三个坐标、局部搜索痕迹、积分幅度、回转支路、摄入和总转向。只在实验观察器中计算到原点的距离。
"""


if __name__ == "__main__":
    text = report()
    path = BASE / "memory.md"
    if "--check" in sys.argv:
        assert text == path.read_text(), path
    else:
        path.write_text(text)
    print("Verified all 96 olfactory and 132 spatial assays.")
