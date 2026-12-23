"""Compare the held-out time series, the induced networks and receptor modulation."""
import hashlib, json, sys
from pathlib import Path
from statistics import mean

root = Path(__file__).resolve().parents[1]
folder = root / "results/unified/sap"


def read(k):
    return json.loads((folder / (k + ".json")).read_text())


def row(*xs):
    return "| " + " | ".join(map(str, xs)) + " |"


def columns(*names):
    return [row(*names), row(*["---"] * len(names))]


def save(k, lines):
    w = 0
    for x in lines:
        if x.startswith("|"):
            if w:
                assert w == x.count("|")
            w = x.count("|")
        else:
            w = 0
    path = folder / (k + ".md")
    text = "\n".join(lines) + "\n"
    if "--check" in sys.argv:
        assert text == path.read_text()
    else:
        path.write_text(text)


def graphs():
    names = read("names")
    info = read("extent")
    assert (
        hashlib.sha256((root / "sap/slice.json").read_bytes()).hexdigest()
        == info["sha"]
    )
    direct = read("replay")
    old = read("numpy")
    assert len(direct) == len(old) == 264
    assert all(
        x["stats"] == y["stats"] and x["params"] == y["params"]
        for x, y in zip(direct, old)
    )
    diff = sum(x["digest"] != y["digest"] for x, y in zip(direct, old))
    lines = [
        "# 同一细胞、同一输入，局部能否代表完整网络",
        "",
        "[处理方案](../../../sap/PLAN.md) · [形态比较](../palate/PATH.md) · [编号与同型](names.json) · [保留联系](extent.json) · [原始文件顺序](numpy.json) · [观察室顺序](replay.json)",
        "",
        "## 独立核对细胞身份",
        "",
        f"[Shiu 等的细胞表]({names['source']})里 {names['labels']} 个名字、{names['roots']} 项根编号，其中 {names['found']} 项在 [FlyWire 3.2.0 注释表](https://github.com/flyconnectome/flywire_annotations/tree/v3.2.0)仍有同一编号。以下按雌性表中类型，再经雄性表的 flywireType 对应。不同个体的一致性有限，没有将两套神经元或突触连在一起。",
        "",
        *columns("原标记", "雌性表", "雄性表"),
    ]
    for t, r in names["byName"].items():
        lines.append(
            row(
                t,
                "、".join(r["mapped"]),
                "、".join(m for names in r["mapped"].values() for m in names),
            )
        )
    lines += [
        "",
        "形态排名和作者编号对 G2N-1 给出两种候选。编号对应的 GNG232 在三个形态容差下都排名第二，第一为 GNG241。Fdg 和 Roundup 对应 [前足最大电位贡献链](../palate/ancestry.json)中的 GNG588 和 GNG108。",
        "",
        "## 局部干预",
        "",
        f"初始集合包括 {info['n']} 颗细胞、{info['edges']:,} 对连接和 {info['total']:,} 个内部联系。完整标本对这些细胞的所有传入为 {info['whole']:,} 个接触，内部仅覆盖 {100*info['total']/info['whole']:.2f}%。把外部数据重新排成浏览器的终点编号顺序后，264 个条件中有 {diff} 个全体发放顺序的散列变化。全部目标细胞组的首发时刻、刺激期、撤除后及末段次数逐项相同。不能由计数相同推论每个脉冲时刻都一致。",
        "",
        "上行为只刺激前足 LgAG2，合并为加上 LgLG4，各 500 ms。唇瓣为右侧 17 颗 LB3b/c 的 100 Hz 随机事件，1 秒。只给感受器强脉冲触发，沿用 0.275 参数，无额外负荷和耗竭。这一表是神经元隔离试验，每格为同一批 8 份输入的发放总次数，只统计刺激期。",
        "",
        *columns(
            "处理",
            "上行 MN9",
            "合并 MN9",
            "唇瓣 GNG232",
            "唇瓣 GNG241",
            "唇瓣 MN9",
            "唇瓣 MN4a/b",
            "唇瓣尾窗最大",
        ),
    ]
    labels = [
        "完整",
        "断 GNG232 输出",
        "断 GNG241 输出",
        "两类都断",
        "断 Fdg 输出",
        "断 Fdg 到 GNG143",
        "断 GNG143 到 Roundup",
        "断 Roundup 到 MN9",
        "断 GNG159 输出",
        "断受器返回",
        "复接",
    ]
    for j, name in enumerate(labels):
        a = direct[j * 24 : j * 24 + 24]
        assert all(
            x["params"]["hash"] == y["params"]["hash"] for x, y in zip(a, direct)
        )
        if name == "复接":
            assert all(x["digest"] == y["digest"] for x, y in zip(a, direct))
        total = lambda t, b: sum(x["stats"][t][1] for x in a[b::3])
        lines.append(
            row(
                name,
                total("MN9", 0),
                total("MN9", 1),
                total("GNG232", 2),
                total("GNG241", 2),
                total("MN9", 2),
                total("MN4a", 2) + total("MN4b", 2),
                max(q["last"] for q in a[2::3]),
            )
        )
    lines += [
        "",
        "尾窗是撤刺激 200–300 ms 的全图发放数。受器刺激本身的电流没有经过身体动态产生，MN9 活动不能直接计为进食。局部模型中有 7/8 份单独上行输入让 MN9 放电，MN4a/b 都不放电。关闭 GNG232 的输出明显减小唇瓣刺激产生的反应。GNG241 在这批输入下未发放，阻断输出没有改变读数。",
        "",
    ]
    expanded = read("expanded")
    full = expanded[:48]
    assert len(expanded) == 8 * 48 and len({x["spec"]["seed"] for x in full}) == 24
    count = lambda q: len(q["active"]["MN9"])
    lines += [
        "## 逐档恢复外部投射",
        "",
        "[原始 384 组](expanded.json) · [选取原则](../../../sap/NEIGHBORS.md)。列入与 549 颗细胞双向联系均达到相应接触数的所有神经元。先对真实细胞筛选，再一并纳入它们的局部释放分支。只测前足的上行和合并刺激，24 份时序各两组、每组 350 ms。最后 8 份时序在规定扩图方案后才参与试验。",
        "",
        "有无、次数、时序分别指 MN9 的发放状态、总数和逐脉冲序列与完整图相同的输入数。阳性一致只数完整图中 MN9 确实发放、且时序相同的组。全组一致要求 16 组读出的每颗细胞、时刻、重数全部对应。",
        "",
        *columns(
            "条件",
            "细胞",
            "计算单元",
            "有无 /48",
            "次数 /48",
            "时序 /48",
            "阳性一致 /22",
            "新时序 /16",
            "全组一致 /48",
        ),
    ]
    assert sum(bool(count(t)) for t in full) == 22
    for j in range(0, len(expanded), 48):
        trial = expanded[j : j + 48]
        k = trial[0]["spec"]
        for x, y in zip(trial, full):
            assert x["spec"]["events"] == y["spec"]["events"]
            assert x["spec"]["n"] == k["n"]
        z = list(zip(trial, full))
        exact = lambda a, b: a["active"]["MN9"] == b["active"]["MN9"]
        values = [
            sum(bool(count(x)) == bool(count(y)) for x, y in z),
            sum(count(x) == count(y) for x, y in z),
            sum(exact(x, y) for x, y in z),
            sum(count(y) > 0 and exact(x, y) for x, y in z),
            sum(exact(x, y) for x, y in z[-16:]),
            sum(x["active"] == y["active"] for x, y in z),
        ]
        lines.append(
            row(
                "完整"
                if not j
                else "初始"
                if k["limit"] > 100
                else "每向 ≥ " + str(k["limit"]),
                f"{k['biological']:,}",
                f"{k['n']:,}",
                *values,
            )
        )
    lines += [
        "",
        "只比较“有无”会掩盖发放时间的偏移，甚至两组都沉默也会被计作一致。最宽的静态扩图中，原先 22 个阳性响应只保留了 6 个完全一致的时序。局部子图无法替代完整图。",
        "",
    ]
    if (folder / "packets.json").exists():
        active = read("packets")
        assert len(active) == 64
        for v, p in zip(active, full):
            assert v["digest"] == p["digest"] and v["events"] == p["n"]
        lines += [
            "## 保留全部单元，按事件读取完整投射",
            "",
            f"[计算记录](packets.json)包括上述 48 个条件和另外 16 个新条件。对每颗刚放电的细胞，在其脉冲的 1.8 ms 传递延迟结束前取回全部投射。前后两种计算的全体发放摘要、全部监测细胞的逐脉冲记录和输入完全相同。每次要提供全部细胞的状态，但实际访问过的投射行数为 {min(r['selected']for r in active)} 至 {max(r['selected']for r in active)}，这些行涉及 {min(r['edges']for r in active):,} 至 {max(r['edges']for r in active):,} 对有向连接。底层仍有原始数据库，不宣称同等比例的内存或时间节约。未覆盖的感官与刻画不足的电生理机制也不会因此自动补齐。",
            "",
        ]
    lines += [
        "用 `python3 tools/sap_identity.py --check` 和 `python3 tools/sap_slice.py --check` 检查编号与原始连接。运行 `node sap/matched.mjs --check --all`，另加 `--raw` 复查原始表顺序。`node sap/extend.mjs --check --all` 复核扩图，`node sap/equality.mjs --check` 核对动态取行。`python3 tools/sap_report.py --check` 核对本表。"
    ]
    save("NETWORK", lines)


def endocrine():
    data = read("measures")["series"]
    original = read("relay")
    assert len(original) == 576
    for group in (False, True):
        for seed in range(8):
            r = [
                q
                for q in original
                if q["params"]["seed"] == seed and q["params"]["blockReturn"] == group
            ]
            assert len(r) == 36
            assert len({q["hash"] for q in r if q["params"]["tag"] != "noInput"}) == 1
            if group:
                assert (
                    len(
                        {
                            q["observedHash"]
                            for q in r
                            if q["params"]["tag"] != "noInput"
                        }
                    )
                    == 1
                )
            assert r[2]["digest"] == r[-1]["digest"]
            assert all(q["motor"] == q["post"] == 0 for q in r[:2])
    lines = [
        "# 胰岛素受体与唇瓣甜味",
        "",
        "[Arntsen 等原文及补图](https://pmc.ncbi.nlm.nih.gov/articles/PMC13595129/) · [取数坐标](measures.json) · [试验约定](../../../sap/PLAN.md) · [576 次唇瓣刺激](relay.json)",
        "",
        "图 4 和补图 S6 是饱食或禁食 24 小时的雌蝇，刺激唇瓣，读 Gr64f 细胞末端钙报告量的峰值。柱顶按组均值取数，点覆盖时读误差棒中心。图 2 独立测量伸吻，每浓度刺激三次、至少一次有反应，8 组各 9–14 只。不是每秒的动作概率。补图 S4C 单独刺激足部，8 组各 7–10 只。",
        "",
        "模型中只使用钙响应的相对幅度来调制 FlyWire v630 的右侧 21 颗唇瓣糖受器的输出。激励为原模型中每颗 100 Hz 的独立事件，持续一秒。该激励是阳性刺激，无法表示真实浓度引起的全部动作电位变化。每格为同批普通受体与基因处理组的读数。DN 表示受体功能减弱，CA 表示受体持续激活。读数保留一位小数是为了复算，不能据此假定测量精度。",
        "",
        *columns("钙图", "处理", "mM", "峰 ΔF/F %", "MN9 次/秒", "断返回 MN9", "实测伸吻 %"),
    ]
    for key, per in [
        ("4A-F-fed", "2A-F-fed"),
        ("S6B-F-starved", "2A-F-starved"),
        ("S6C-F-fed", "2B-F-fed"),
        ("4B-F-starved", "2B-F-starved"),
    ]:
        a = data[key]
        b = data[per]
        assert a["group"] == b["group"]
        for j, dose in enumerate(a["levels"]):

            def response(block):
                pair = []
                for mutant in (False, True):
                    sub = [
                        q["motor"]
                        for q in original
                        if q["params"].get("panel") == key
                        and q["params"]["dose"] == dose
                        and q["params"]["mutant"] == mutant
                        and q["params"]["blockReturn"] == block
                    ]
                    assert len(sub) == 8
                    pair.append(mean(sub))
                return " / ".join(f"{n:.2f}" for n in pair)

            show = lambda k: " / ".join(f"{k[v][j]:.1f}" for v in ["WT", "treated"])
            lines.append(
                row(
                    key.split("-")[0],
                    ("饱食" if a["condition"] == "fed" else "禁食") + a["group"],
                    dose,
                    show(a),
                    response(False),
                    response(True),
                    show(b),
                )
            )
    lines += [
        "",
        "整体激活有浓度依赖，10 mM 的模型 MN9 全为零，不能重现饱食 DN 组的低浓度差异。在 1 M 条件下，饱食普通受体和 DN 的末端读数相近，但伸吻率不同。饱食状态下，图 2A 的行为差异显著，图 4A 的钙反应整体主效应却不显著。只给感受器一个标量不足以解释这些结果。禁食不能简化为降低一个激素值。足部单独刺激的 DN 效应在原实验中未显著，未将唇瓣钙信号转用到足部。",
        "",
        "第一次阻断返回输入时，同一时刻两个受器在计算队列中的次序不同。现保存原始事件散列和按时间、编号排序后的独立散列。仅在核对时排序，求解器仍用原始队列。返回阻断后，所有 8 份外部输入各自的 35 个非空处理，实际受器的细胞、时刻和次数也一致。末端抑制与真实周边放电仍应分别验证。",
        "",
        "复算使用 `python3 tools/sap_read.py --check`、`node sap/positive.mjs --check --all` 和 `python3 tools/sap_report.py --check`。v630 输入文件准备方法见[阳性对照](../palate/REFERENCE.md)。",
    ]
    save("INSULIN", lines)


if __name__ == "__main__":
    graphs()
    endocrine()
    print(
        "Verified: 264 paired networks, 384 extent conditions, 576 terminal conditions"
    )
