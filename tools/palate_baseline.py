"""Keep the FlyWire v630 positive control independent of leg transfer."""
from pathlib import Path
from statistics import median, mean
import json, sys

folder = Path(__file__).resolve().parents[1] / "results/unified/palate"


def read(k):
    return json.loads((folder / (k + ".json")).read_text())


def line(*vals):
    return "| " + " | ".join(map(str, vals)) + " |"


def report(key, lines):
    w = None
    for row in lines:
        if not row.startswith("|"):
            w = None
            continue
        if w:
            assert w == row.count("|")
        w = row.count("|")
    p = folder / (key + ".md")
    s = "\n".join(lines) + "\n"
    if "--check" in sys.argv:
        assert p.read_text() == s
    else:
        p.write_text(s)


def reference():
    facts = read("ref630")
    u = read("positive")
    b = read("brian")
    assert (
        len(u) == 37
        and b["referenceN"] == facts["n"]
        and b["referenceEdges"] == facts["edges"]
    )
    assert u[0]["digest"] == b["digest"] and u[0]["hash"] == b["inputSHA"]
    assert b["events"] == u[0]["total"]
    assert len(b["mn9Ticks"]) == u[0]["stats"]["MN9"]["events"]
    assert all((k - t) >= 22 for t, k in zip(b["mn9Ticks"], b["mn9Ticks"][1:]))
    assert b["closure"] + b["silentOutside"] == b["referenceN"]
    assert b["mn9Ticks"][0] == u[0]["stats"]["MN9"]["first"]
    roots = u[:30]
    assert [v["spec"]["seed"] for v in roots] == list(range(30))
    assert all(
        v["spec"]["hz"] == 100 and not v["spec"]["dep"] and not v["spec"]["load"]
        for v in roots
    )
    assert len(set(v["hash"] for v in roots)) == 30
    assert u[-1]["total"] == u[-1]["stimuli"] == 0
    counts = [v["stats"]["MN9"]["events"] for v in roots]
    arr = [
        v["stats"]["MN9"]["first"] * 0.1
        for v in roots
        if v["stats"]["MN9"]["first"] is not None
    ]
    lines = [
        "# 唇瓣刺激的阳性对照",
        "",
        "[论文](https://doi.org/10.1038/s41586-024-07763-9) · [作者原始版本](https://github.com/philshiu/Drosophila_brain_model/tree/91bdd1e7dcf193f3e7ca5a8933497fcef63b7960) · [编号](ref630.json) · [完整 37 场](positive.json) · [Brian2 对照](brian.json) · [研究约定](../../../palate/PLAN.md)",
        "",
        f"使用论文图 1 对应的雌性 FlyWire v630，共 {facts['n']:,} 个节点、{facts['edges']:,} 条连接和 {facts['contacts']:,} 个接触。作者脚本列明 21 颗右侧唇瓣糖感受器，终点 MN9 为 {facts['target']['id']}。这次验证使用唇瓣输入，不能替代前足测试。没有把雌蝇编号接到雄蝇图里。",
        "",
        f"全部 30 份独立刺激在一秒内令该 MN9 发放 {min(counts)}–{max(counts)} 次，平均 {mean(counts):.1f} 次，中位数 {median(counts):.0f} 次。首次放电中位时刻 {median(arr):.2f} ms。与论文在 100 Hz 条件下稳定产生 MN9 响应的方向一致。这里没有连接身体。零输入的全图发放为零。",
        "",
        "按原文 0.1 毫秒时间步、20 与 5 毫秒膜和突触衰减、1.8 毫秒延迟、2.2 毫秒不应期、−52 毫伏静息值、−45 毫伏阈值及每接触 0.275 毫伏传入计算。0.275 是原论文的自由参数。每个外部通道的每步输入独立以 0.01 的概率发生，乘以原代码的刺激倍数 250，只有受刺激细胞不设不应期。采用新的随机序列。",
        "",
        "## 保持外部刺激，改变两个传递假设",
        "",
        "将目标的每份突触输入乘以 2000 / (2000 + 输入接触总数)，或让上游传递随近期活动按 0.15 耗竭，恢复时间常数 140 ms。两项为项目额外假设。最早两个种子另做两因素比较，仍然只有两份刺激。",
        "",
        "| 随机序号 | 输入负荷缩放 | 耗竭 | 刺激事件 | 实发受器脉冲 | 全图脉冲 | MN9 脉冲 | 首次 MN9，ms |",
        "|---:|---|---|---:|---:|---:|---:|---:|",
    ]
    feedback = read("feedback")
    assert len(feedback) == 16
    assert [t["extra"] for t in feedback if t["extra"]] == [[[5950, 113421, 1]]]
    assert not any(t["missing"] for t in feedback)
    for seed in range(2):
        a = [v for v in u if v["spec"]["seed"] == seed and v["spec"]["hz"] == 100]
        assert len({(v["spec"]["load"], v["spec"]["dep"]) for v in a}) == 4
        assert len({v["hash"] for v in a}) == 1
        related = [q for q in feedback if q["spec"]["seed"] == seed]
        frozen = [v for v in related if v["blockReturn"]]
        assert len(frozen) == 4 and len({v["sensory"] for v in frozen}) == 1
        assert all(v["input"] == a[0]["hash"] for v in related)
        assert [v["mn"] for v in frozen] == [v["stats"]["MN9"]["events"] for v in a]
        assert [v["count"] for v in related if not v["blockReturn"]] == [
            v["stats"]["sugar"]["events"] for v in a
        ]
        for v in a:
            t = v["stats"]["MN9"]
            on = lambda k: "有" if v["spec"][k] else "无"
            lines.append(
                line(
                    seed,
                    on("load"),
                    on("dep"),
                    v["stimuli"],
                    v["stats"]["sugar"]["events"],
                    v["total"],
                    t["events"],
                    "—" if t["first"] is None else f"{t['first']/10:.1f}",
                )
            )
    lines += [
        "",
        "第二组只加负荷缩放时，第 595.0 毫秒在内部索引 113421 处多一个受器脉冲，发生在相同的外部刺激下。受器本身也接受网络反馈。[额外复验](feedback.json)只阻断 21 个被刺激受器的反馈，未给中继和肌肉输入。这时同一种子四个处理的感受器发放序列逐项相同，MN9 各自的次数与表中完全一致。受器多出的这个脉冲不能解释运动神经差别。",
        "",
        "## 用独立求解器核对时间顺序",
        "",
        f"对首份刺激，先在完整图求解，记录 {u[0]['stimuli']:,} 个外部事件和所有发放。用 Brian2 {b['runtime']} 加载全部 {b['emitters']} 颗发放细胞及其全部直接下游，共 {b['closure']:,} 颗。对所有发放细胞的 {b['checkedOutgoing']:,} 对输出逐个积分。其余 {b['silentOutside']:,} 颗由静息开始，既无外部刺激也没有来自任何发放细胞的输入。若有一颗预期沉默的细胞发放，测试即失败。全部 {b['events']:,} 个脉冲的细胞和时刻一致，包含 63 次 MN9 放电。",
        "",
        "该核对只说明两个求解器在这一组刺激下得到同一结果。要把额外负荷和耗竭全局关掉，还需观察撤去刺激后的活动、异常扩散及其它回路的反例。",
        "",
        "## 复算",
        "",
        "CYBER_SHIU 指向论文仓库，未提供时读取当前项目同级目录或按固定版本校验下载。CYBER_PALATE 为本地缓存目录。",
        "",
        "~~~sh",
        "python3 tools/palate_reference.py --check",
        "node palate/reference.mjs --check --all",
        "node palate/return.mjs --check",
        "python3 tools/palate_brian.py --check",
        "python3 tools/palate_baseline.py --check",
        "~~~",
    ]
    report("REFERENCE", lines)


def sensors():
    w = read("wiring")
    u = read("pulse")
    q = u["measurements"]
    assert len(q) == 236
    label = u["labels"]
    assert len(label) == 28
    assert all(v["count"]["MN9"] == sum(v["motor"][-2:]) for v in q)
    assert w["groups"]["mouth"][-2:] == w["groups"]["MN9"]
    number = sum(v["count"]["AN01B004"] > 0 for v in q)
    assert number == 15 and all(
        v["params"]["mode"] == "peak" or not v["count"]["AN01B004"] for v in q
    )
    assert not any(v["count"]["MN9"] for v in q)
    lines = [
        "# 只刺激前足，第一段传到了哪里",
        "",
        "[输入与处理](../../../palate/PLAN.md) · [雌蝇原始感器读数](rates.json) · [雄蝇逐颗连接](wiring.json) · [236 个处理](pulse.json) · [唇瓣对照](REFERENCE.md)",
        "",
        "这一步沿用观察室的有符号全图、输入负荷和突触耗竭。使用前足的候选感受器细胞，唇瓣和运动神经没有外部电流。该试验无身体、无吞咽。条件间有共用的分配和随机数。",
        "",
        "依据 [Ling 等表 2、3](https://pmc.ncbi.nlm.nih.gov/articles/PMC4028494/)记录 14 个前足感器和 11 个中足感器在 100 mM 蔗糖下的发放率。测量是雌性单感器接触后 200–700 ms 的记录。模型转移到雄性细胞，原浓度以外的液体不在标定范围内。没有把溶剂测试当成水味刺激。",
        "",
        "按照 [Thoma 等图 4–6](https://doi.org/10.1038/ncomms10678)，直达脑部的感受器与最远端 f5v 的对应是候选。对照预期为上行感受器对伸吻重要，局部节段感受器对停步重要。按[电镜与表达对照](https://doi.org/10.1016/j.cell.2026.08.016)，比较 LgAG2、LgLG4 和 LgLG3 的不同候选。主条件每侧 2 颗 LgAG2 使用 f5v 的 91.8 Hz，其余 7 份明确响应施加在不同 LgLG4 细胞上。各设 8 种分配。",
        "",
        "| 分配方式 | 受器更新 ms | 试验数 | 平均 LgAG2 发放 | 平均 LgLG4 发放 | 平均 LgLG3 发放 | AN01B004 有发放 | 最大采样去极化 mV | MN9 有发放 |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    labels = {
        "base": "各感器净值",
        "lg3": "换为 LgLG3",
        "joint": "两类各一半",
        "raw": "不扣溶剂",
        "mean": "局部均分",
        "peak": "整组上界",
    }
    for mode, name in labels.items():
        for dt in [1, 10]:
            trials = [
                v
                for v in q
                if v["params"]["mode"] == mode
                and v["params"]["cut"] == "intact"
                and v["params"]["site"] == "both"
                and v["params"]["step"] == dt
            ]
            assert len(trials) == 8
            vals = [
                mean(v["count"][k] for v in trials) for k in ["LgAG2", "LgLG4", "LgLG3"]
            ]
            lines.append(
                line(
                    name,
                    dt,
                    len(trials),
                    *[f"{x:.2f}" for x in vals],
                    sum(v["count"]["AN01B004"] > 0 for v in trials),
                    f"{max(v['peak'][label.index('AN01B004')]for v in trials):.3f}",
                    sum(v["count"]["MN9"] > 0 for v in trials),
                )
            )
    lines += [
        "",
        f"表内保留双侧输入未断路的 96 场，原始文件另保留左右单独输入、单项撤除和复接。合计 236 场里 {number} 场 AN01B004 发放过一次，全部来自最高强度上界。没有一场令伸吻神经 MN9 发放。膜电位每 10 毫秒采样，跨阈后会复位。表中的采样峰值可以低于发放阈值，发放事件按 0.1 毫秒积分另记。",
        "",
        "把最高响应的一个感器代表所有感受器没有实测支持。该组只用于估计强输入条件，不能拿它来启动活体模拟中的进食。",
        "",
        "用 node palate/pulse.mjs --check --all 逐一复算，使用 python3 tools/palate_baseline.py --check 核对分组和报告。",
    ]
    report("SENSE", lines)


if __name__ == "__main__":
    reference()
    sensors()
    print("verified 37 reference and 236 leg trials")
