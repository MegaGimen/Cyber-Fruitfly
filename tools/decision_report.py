"""Rebuild the resource competition tables from the paired experiment records."""
from pathlib import Path
import json, argparse
from statistics import median

base = Path(__file__).resolve().parents[1] / "results/world"


def read(path):
    return json.loads((base / (path + ".json")).read_text())["rows"]


def times(group, key):
    success = [x[key] for x in group if x[key] is not None]
    return f"{len(success)}/{len(group)}" + (
        f"，{median(success)*10:g} ms" if success else "，无事件"
    )


def report():
    vinegar = read("vinegar-study")
    causal = read("causal")
    table = []
    for held in [False, True]:
        for cond, cut, label in [
            ("thirsty", "intact", "缺水"),
            ("thirsty", "DM5", "缺水，切断 DM5"),
            ("hungry", "intact", "饥饿"),
            ("hungry", "DTKR", "饥饿，切断 DTKR"),
        ]:
            group = [
                x
                for x in vinegar
                if (x["heldOut"], x["condition"], x["cut"]) == (held, cond, cut)
            ]
            assert len(group) == 6
            table.append(
                f"| {'另三种子' if held else '原三种子'} | {label} | {times(group,'firstWater')} | {times(group,'firstFood')} |"
            )
    strip = []
    for key, title in [
        ("intact", "完整"),
        ("cordOut", "切断全图输出"),
        ("local", "切断局部 DM5 读出"),
        ("both", "两者都切断"),
        ("afferentOnly", "全图仅接受感觉输入"),
        ("silencePN", "静默全图 DM5 投射神经元"),
        ("restored", "恢复完整配置"),
    ]:
        g = [x for x in causal if x["id"] == 24 and x["variant"] == key]
        assert len(g) == 4
        strip.append(
            f"| {title} | {times(g,'firstWater')} | "
            + "、".join(f"{r['waterNL']:.3f}" for r in g)
            + " |"
        )
    ref = [x for x in causal if x["variant"] == "intact"]
    silent = [k for k in ref[0]["count"] if all(r["count"][k] == 0 for r in ref)]
    return (
        """# 口渴、饥饿和两种湿源

[论文与建模假设](../../essay.md#913-两处都潮湿时额外气味怎样影响选择) · [普通水果和单水源](water.md) · [清单](../../SURVIVAL.md)

## 多一个气味通道，选择会变吗？

[缺水初态](https://megagimen.github.io/Cyber-Fruitfly/?scene=vinegar&mode=body&energy=85&hydration=64&vision=static&seed=58963) · [饥饿初态](https://megagimen.github.io/Cyber-Fruitfly/?scene=vinegar&mode=body&energy=32&hydration=94&vision=static&seed=58963) · [全部 48 场](vinegar-study.json)

从 (−12, 0) mm 出发，两处半径 5.8 mm 的资源分别在 (−2, ±6) mm。两边都产生水汽，果实另有含 DM5 有效成分的气味。首批 11003、37491、88637 来自之前失败的普通水果双选。另用 58963、93751、49877 复测。每个种子交换两处资源的位置。缺水时储备 85%、体水 64%，饥饿时储备 32%、体水 94%。各组 2.2 秒，局部回路、正常足部反馈、TDT 和关节力学。表中为实际吞入的场数和成功场的首次吞入中位时间。未发生的事件在观察期结束时截尾。

| 批次 | 处理 | 喝纯水 | 摄入果实 |
|---|---|---|---|
"""
        + "\n".join(table)
        + """

未加这种气味的普通水果场景保留。它的 11003、37491、88637 三个种子，缺水时 0/6 吞水。两处资源都释放水汽，仅凭湿度很难区分。这里证明特定混合物下的一条候选回避通路能改变行为，不能推广到所有水果。DTKR 干预后仍能摄食，当前参数没有稳定复现实验里该受体被敲低后的寻食下降。重复种子和左右换位是配对控制，不能用于估计真实群体的发生率。

## 全图与局部分开断路

[全部 35 场和中间读数](causal.json)包含 165,122 个细胞的全图和局部通路。使用前视适应，因而与上表的局部设置有区别。近水源用种子 495 单测 1 秒。醋香双选用 58963 和独立的 18443 分别交换左右各测 2.2 秒。各组从相同初态重建，恢复后关节姿态摘要逐位相等。只切断全图输出时，感觉输入、放电和局部驱动仍保留。

| 组别 | 醋香双选喝水 | 每场吞入 nL，按种子及水在负 y、正 y 侧排列 |
|---|---|---|
"""
        + "\n".join(strip)
        + f"""

近水源完整组吞入 {causal[0]['waterNL']:.3f} nL，切断全图输出仍吞入 {causal[1]['waterNL']:.3f} nL。只切断局部唇瓣水味中继或同时断开两路，均为零。全图会改变关节轨迹，局部通路承担了关键的口器启动作用。全图 DM5 投射神经元静默和局部 DM5 读出切断是两个不同的操作。不要把相同的神经元名称当成两处模拟状态已连通的证据。

五个完整组中，全图未记录到放电的监测群体为 {", ".join(silent) or "无"}。尤其 ISN 与 BiT 的调制主要在局部模型中计算，全图中的同名细胞没有自动获得等效的内分泌输入。这限制了对全图独立决策的解释。原始记录包含每 100 ms 的触角输入、两侧转向、ISN、BiT、MN9、开口和咽泵、腿功率代理、姿态与累计摄入。另导出 MuJoCo 左右各 21 个腿关节执行器力绝对值之和，以及吻基、吸管和两侧唇瓣执行器的瞬时力。单位沿用求解器的克、厘米、秒制，执行器力不等同于单根肌纤维的活体张力。

运行 `node observe/world/resource-study.mjs --vinegar` 和 `node observe/world/causal-study.mjs` 复查。
"""
    )


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--check", action="store_true")
    dest = base / "decision.md"
    if cli.parse_args().check:
        assert dest.read_text() == report()
    else:
        dest.write_text(report())
