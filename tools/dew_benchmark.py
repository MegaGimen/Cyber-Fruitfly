"""Contrast measured behavior with simulated motor-neuron output, in different units."""
from statistics import mean, pstdev
from collections import Counter
from exchange_report import row, table, checked
from dew_report import d, get
import json, math


def panel(rows, label):
    seen = set()
    groups = {}
    for a in rows:
        q = a["config"]
        f = a["f"]
        i = q["seed"], q["target"], q["hz"], q["arm"]
        assert i not in seen
        seen.add(i)
        groups.setdefault((q["target"], q["hz"], q["arm"]), []).append(a)
        if q["hz"] == 0:
            assert f["total"] == 0
        if q["arm"] == "restored":
            other = next(
                r
                for r in groups[q["target"], q["hz"], "unchanged"]
                if r["config"]["seed"] == q["seed"]
            )
            assert other["f"] == f
    assert len(seen) == 480
    assert all(len(v) == label for v in groups.values())
    return groups


def measure(group, a):
    return [q["f"]["stats"][a]["events"] for q in group]


def paper(x, h, k):
    return x["curves"][k]["hz"][x["doses"].index(h)]


def replicate(s, x):
    results = panel(get("reference630"), 30)
    s += [
        "# 把已发表的水味计算与行为分开验证",
        "",
        "[实验和版本](../../../dew/PLAN.md) · [论文代码](https://github.com/philshiu/Drosophila_brain_model/tree/91bdd1e7dcf193f3e7ca5a8933497fcef63b7960) · [原始记录摘取](comparison.json) · [480 次计算](reference630.json) · [真实成像与行为](README.md)",
        "",
        "[Shiu 等](https://doi.org/10.1038/s41586-024-07763-9)的 FlyWire v630 是雌蝇标本。这里读取原脚本的 18 个水感器和 MN9 的原编号。原笔记本写有右侧水刺激和左侧 MN9，补表可见相反的侧别后缀。用十进制原 ID 识别，正负号和感觉细胞名单按原版处理，不点名替换会改变输出的一颗细胞。",
        "",
        "## 编号追溯",
        "",
        *table("来源", "原数", "新版仍有标注", "最新标注的类型与侧别"),
    ]
    for group in ("water", "sugar", "MN9", "usnea", "phantom"):
        lab = Counter(
            "/".join(x["aliases"][k][:2]) for k in x["ids"][group] if k in x["aliases"]
        )
        s.append(
            row(
                group,
                len(x["ids"][group]),
                sum(lab.values()),
                "、".join(k + " × " + str(v) for k, v in sorted(lab.items())),
            )
        )
    s += [
        "",
        "旧版糖和水刺激名单直接交集为空。两组都含有今天标记的 LB3c 细胞。新版标注、不同标本与旧版刺激名单的分歧需要单独报告。不能把旧版标签当成新标本的受体表达实验证据。",
        "",
        "## 计算刺激能否复算",
        "",
        "每颗感器一秒随机事件，30 组种子。输入沿用作者高幅度事件与复位顺序，[求解器核对](../palate/REFERENCE.md)。参考值来自表 6A。数值为一秒的脉冲数，成对中继在两颗之间取平均。标为电极的两行只借用了每秒频率，仍是计算刺激，不能当作原位电极实验的复现。",
        "",
        *table(
            "每颗输入 Hz",
            "论文 MN9",
            "重算 MN9 均值 ± 标准差",
            "有响应 / 30",
            "论文 Usnea",
            "重算 Usnea",
            "论文 Phantom",
            "重算 Phantom",
        ),
    ]
    delta = {k: [] for k in ("MN9", "usnea", "phantom")}
    for group, h, arm in sorted(results):
        t = results[group, h, arm]
        assert group == "water" and arm == "unchanged"
        fields = [str(h) + ("（电极）" if h in (11.2, 24.8276) else "")]
        for k in delta:
            est = [
                mean(u)
                for u in zip(*(measure(t, k + str(j)) for j in range(len(x["ids"][k]))))
            ]
            model = mean(est)
            reference = (
                None
                if h not in x["doses"]
                else mean(paper(x, h, v) for v in x["ids"][k])
            )
            if reference is not None:
                delta[k].append(abs(model - reference))
            fields.append("—" if reference is None else f"{reference:.2f}")
            if k == "MN9":
                fields.extend(
                    [f"{model:.2f} ± {pstdev(est):.2f}", sum(v > 0 for v in est)]
                )
            else:
                fields.append(f"{model:.2f}")
        s.append(row(*fields))
    s += [
        "",
        "在原始 13 档上，逐档绝对误差再平均为 "
        + "、".join(f"{k} {mean(z):.3f} Hz" for k, z in delta.items())
        + "。刺激相位与论文不同，不能要求逐事件相同。表中空白对照和电极条件不进入此误差。",
        "",
        "11.2 和 24.8276 Hz 均无 MN9 放电。原文用来判定必要性的 160 Hz 比这两档高得多。可以在原版上复现强刺激下的活动，并不表明当前身体碰到水后也能达到相同工作区间。",
    ]


def controls(s, x):
    q = panel(get("hypotheses"), 12)
    order = [
        "unchanged",
        "noUsnea",
        "returnWater",
        "returnSweet",
        "noPhantom",
        "noG2N",
        "noRattle",
        "noRoundup",
        "reverse",
        "restored",
    ]
    names = [
        "完整",
        "去掉 Usnea 输出",
        "只撤 Usnea 到水感器",
        "只撤 Usnea 到糖感器",
        "去掉 Phantom 输出",
        "去掉 G2N-1 输出",
        "去掉 Rattle 输出",
        "去掉 Roundup 输出",
        "假定 Usnea 快速输出为正",
        "复接",
    ]
    s += [
        "",
        "## 使用独立的 12 套刺激相位",
        "",
        "[全部 480 次同刺激干预](hypotheses.json)。移除输出保留细胞自身的输入和发放，复接时完整复算。每格为 MN9 一秒的平均放电数。Usnea 反转符号只在隔离的反事实对照出现。",
        "",
        *table(
            "操作",
            "撤去接触数",
            "水 11.2 Hz",
            "水 24.83 Hz",
            "水 160 Hz",
            "糖 100 Hz",
            "水 160 Hz 成对差",
        ),
    ]
    for name, title in zip(order, names, strict=True):
        t = q["water", 160, name]
        f = q["water", 160, "unchanged"]
        diff = [
            i - j for i, j in zip(measure(t, "MN90"), measure(f, "MN90"), strict=True)
        ]
        fields = [title, sum(t[0]["removed"])]
        for target, h in [
            ("water", 11.2),
            ("water", 24.8276),
            ("water", 160),
            ("sugar", 100),
        ]:
            a = q[target, h, name]
            control = q[target, h, "unchanged"]
            assert [v["f"]["hash"] for v in a] == [v["f"]["hash"] for v in control]
            fields.append(f"{mean(measure(a,'MN90')):.2f}")
        s.append(row(*fields, f"{mean(diff):+.2f}"))
    a = mean(measure(q["water", 160, "unchanged"], "MN90"))
    b = mean(measure(q["water", 160, "noUsnea"], "MN90"))
    extra = mean(measure(q["water", 160, "reverse"], "MN90"))
    s += [
        "",
        f"移除 Usnea 输出时，强刺激条件的 MN9 平均发放从 {a:.2f} 变为 {b:.2f}。原始行为中，抑制 Usnea 的伸吻计数却从 31/40 降到 4/40。两者的量纲不同。不能用一次放电对应一次伸吻，但这两个效应方向需要解释。",
        "",
        f"[Fugsukjit 预印本的元数据与摘要](https://doi.org/10.5281/zenodo.23025559)提出快速递质可能标错。用 v630 将两颗 Usnea 假设为兴奋性时，强刺激下的平均值变成 {extra:.2f}。这只是在另一份图上检验假说，预印本使用 v783。改变符号还会改变基线，观察到强刺激的数字上升不能鉴定突触递质。没有切换实时观察室的符号。",
    ]


def main():
    s = []
    x = get("comparison")
    replicate(s, x)
    if (d / "hypotheses.json").is_file():
        controls(s, x)
    s += [
        "",
        "## 复查",
        "",
        "用 `python3 tools/palate_reference.py` 在工作缓存内重建原始图，`python3 tools/dew_taste.py --check` 核对原文计数及刺激编号。然后执行 `node dew/flywire.mjs --check --all` 和 `node dew/flywire.mjs --controls --check --all`，以 `python3 tools/dew_benchmark.py --check` 重建表格。",
    ]
    checked(d / "BENCHMARK.md", "\n".join(s) + "\n")
    print("water reference", len(s))


if __name__ == "__main__":
    main()
