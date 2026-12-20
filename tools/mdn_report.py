"""Cross-specimen and gap-junction bench. No kinetic label enters simulation."""
from pathlib import Path
from collections import Counter
from itertools import product
from math import isclose, isfinite
import sys, json

root = Path(__file__).resolve().parents[1]
p = root / "results/life"


def load(f):
    return json.loads(f.read_bytes())


def fmt(x):
    return f"{x:.3f}"


def main():
    g = load(root / "motion/mdn-matches.json")
    n = load(root / "motion/retreat.json")
    trial = load(p / "electrical.json")
    ids = {q["bodyId"]: q for q in g["mcns"]}
    old = {q["bodyId"]: q for q in g["manc"]}
    assert len(ids) == len(old) == 8
    assert len(g["pairs"]) == 16
    assert set(old) == {v["mancBodyid"] for v in ids.values()}
    m = {n["cells"][str(k)][0]: i for i, k in enumerate(n["groups"]["mdn"])}
    r = {n["cells"][str(k)][0]: i for i, k in enumerate(n["groups"]["relay"])}
    assert len(m) == 4
    edges = n["edges"]["mdn>relay"]
    weight = {
        (i, j): q for j, i, q in zip(edges[0::3], edges[1::3], edges[2::3], strict=True)
    }
    rows = []
    sums = Counter()
    for q in g["pairs"]:
        a, b = q["source"], q["target"]
        assert (
            ids[a]["mancBodyid"] == q["sourceMANC"]
            and ids[b]["mancBodyid"] == q["targetMANC"]
        )
        assert q["contacts"] == weight.get((m[a], r[b]), 0)
        v, w = old[q["sourceMANC"]], old[q["targetMANC"]]
        sums["new"] += q["contacts"]
        sums["old"] += q["mancContacts"]
        sums["binary"] += int(bool(q["contacts"]) == bool(q["mancContacts"]))
        sums["yes"] += int(q["contacts"] > 0 and q["mancContacts"] > 0)
        sums["same"] += int(
            bool(q["contacts"]) and ids[a]["somaSide"] == ids[b]["somaSide"]
        )
        sums["other"] += int(
            bool(q["contacts"]) and ids[a]["somaSide"] != ids[b]["somaSide"]
        )
        assert v["rootSide"][0] != ids[a]["somaSide"] and v["somaSide"] is None
        assert w["somaSide"][0] == ids[b]["somaSide"]
        rows.append(
            f"| {a} {ids[a]['somaSide']} | {b} {ids[b]['type']} {ids[b]['somaSide']} | {q['contacts']} | {q['sourceMANC']} {v['rootSide'][0]} | {q['targetMANC']} {w['type']} {w['somaSide'][0]} | {q['mancContacts']} |"
        )
    intro = [
        "# 倒退时的左右信号和后腿伸肌",
        "",
        "[MANC 编号对照](../../motion/mdn-matches.json) · [重建脚本](../../motion/compare_mdn.py) · [电耦合假设](../../motion/mdn.mjs) · [完整读数](electrical.json) · [两侧独立刺激](laterality.md)",
        "",
        "## 两套连接组的 16 个逐对比较",
        "",
        "按 MaleCNS 的 mancBodyid 对应表，取四个 MDN、两枚后胸 LBL40 和两枚后胸 IN12B003。使用 [MANC v1.0 原始数据](../../reproduction/README.md)。MDN 的侧别在 MaleCNS 按脑内胞体，在这份 MANC 表中只有根部标注。四枚的这两个标注方向相反。其余两类都按胞体，MANC 的旧类型名与现行命名不同。核对表中保留两种名称。",
        "",
        f"16 对中 {sums['yes']} 对在两个图中都有化学接触，{sums['binary']-sums['yes']} 对都没有，{16-sums['binary']} 对不一致。接触总数分别为 {sums['new']} 和 {sums['old']}。两个版本按对应关系检查，没有相加或择大使用。接触数差异既可能来自标本也可能来自重建和版本。",
        "",
        "| MDN 胞体 | 后胸中继胞体 | MaleCNS 接触 | MDN 根部 | 对应后胸胞体 | MANC 接触 |",
        "|---|---|---:|---|---|---:|",
        *rows,
        "",
        "在相同胞体标注下，模型中的 MDN 在另一侧联系 LBL40，在同侧联系后胸 IN12B003。不能把论文示意图的“右侧”直接当作两个数据库里所有细胞的同一个侧别。受体作用与肌肉中哪边发力仍需分开测量。",
        "",
        "## 四枚下游共同对象有多少",
        "",
        "对整张已追踪有向图逐条计数。阈值指每一条投射所需的最少接触，横跨两个标本仅作对照。MaleCNS 包含脑，MANC 是腹神经索，覆盖范围也不同。",
        "",
        "| 每条最少接触 | MANC 下游数 | 四枚都到达 | 占比 | MaleCNS 下游数 | 四枚都到达 | 占比 |",
        "|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for a, b in zip(g["allMANC"], g["allMaleCNS"], strict=True):
        assert a["threshold"] == b["threshold"]
        for z in (a, b):
            assert sum(z["receiving"]) == z["total"] and isclose(
                z["fraction"], z["receiving"][3] / z["total"]
            )
        intro.append(
            f"| {a['threshold']} | {a['total']} | {a['receiving'][3]} | {a['fraction']:.2%} | {b['total']} | {b['receiving'][3]} | {b['fraction']:.2%} |"
        )
    intro += [
        "",
        "[Lee 等的图 4H](https://doi.org/10.1073/pnas.2618114123)给出约 3.6% 即 15 枚共同下游。当前 MANC 数据在每条至少 5 个接触时也得到 15 枚，但分母为 301，不等于论文的百分比。这里只能复核“四枚共同下游所占比例小”的方向，不能声称逐数相符。",
        "",
        "## 电耦合和化学抑制可以分开检验",
        "",
        "先在各 MDN 的前一帧活动上做对称扩散，保留平均值，再加入本帧传入。扩散强度引用原 MDN 低通更新单步系数 0.27。后续输入和非线性饱和会改变总量。这是一种群体活动近似，没有按电镜推断缝隙连接电导，也没有再现动作电位同步。两枚后胸 IN12B003 先经 MDN 的实际接触投射，再按递质估计抑制腿运动池。比较同一运动神经元在原膜输入和附加抑制下的响应差。",
        "",
        "所有试验 2.5 秒，前 0.5 秒无刺激，随后输入同一强度，表中为刺激后最初 0.7 秒的平均量。左右差取 MDN 两侧均值之差的绝对值，伸肌下降为两条后腿胫节伸肌读数在该步的响应减少量之和。这里没有用真实关节或测偏航。",
        "",
        "| 输入 | 侧别 | 处理 | MDN 平均 | 左右差 | 伸肌下降 | 两后腿退行信号差 |",
        "|---|---|---|---:|---:|---:|---:|",
    ]
    tags = {
        "prior": "原输入",
        "both": "两项接入",
        "noGap": "去电耦合",
        "noInhibitor": "去新增抑制",
        "disconnected": "都关闭",
        "half": "半量耦合",
        "double": "双量耦合",
        "unit": "单位活动",
        "extensor": "仅通伸肌",
    }
    assert len(trial["rows"]) == 54
    for kind, side in product(["MDN", "LC16"], [1, 2, 0]):
        group = {
            q["mode"]: q
            for q in trial["rows"]
            if q["kind"] == kind and q["side"] == side
        }
        assert set(group) == set(tags)
        assert group["prior"]["trace"] == group["disconnected"]["trace"]
        assert group["noInhibitor"]["decrement"] == 0
        for k, v in group.items():
            assert len(v["trace"]) == 50 and [z[0] for z in v["trace"]] == list(
                range(50, 2501, 50)
            )
            assert all(
                len(z) == len(trial["schema"]) and all(map(isfinite, z))
                for z in v["trace"]
            )
            assert v["decrement"] >= 0
            if k in ("disconnected", "unit", "extensor"):
                continue
            desc = {1: "左", 2: "右", 0: "双"}[side]
            intro.append(
                f"| {kind} | {desc} | {tags[k]} | {v['activity']:.3f} | {v['bias']:.3f} | {v['decrement']:.4f} | {v['difference']:.3f} |"
            )
    intro += [
        "",
        "所有输入下，同时切断两项附加通路后，采样序列与旧版逐值相同。强度、化学投射的饱和分母和 35 的中继活动尺度沿用模型已有的运动前级量级。结果只证明这些假设可改变模型的局部电流。独立的接触实验仍须报告触边、是否承重以及位置变化。",
        "",
        "复核用 `node motion/mdn-bench.mjs --check` 和 `python3 tools/mdn_report.py --check`。",
    ]
    target = p / "mdn.md"
    text = "\n".join(intro) + "\n"
    if "--check" in sys.argv:
        assert target.read_text() == text
    else:
        target.write_text(text)
    print("Verified", dict(sums), "and", len(trial["rows"]), "isolated stimuli")


if __name__ == "__main__":
    main()
