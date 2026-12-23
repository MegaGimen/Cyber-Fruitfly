"""Read current replay, voltage decomposition, and matched interventions separately."""
from exchange_report import root, table, row, checked
from collections import Counter
import json

d = root / "results/unified/meniscus"


def get(k):
    return json.loads((d / (k + ".json")).read_text())


def graph(s):
    x = get("recurrent")
    early = get("recruitment")
    assert early["diff"] == x["diff"] == 320
    assert len(early["primary"]["nodes"]) == len(early["outside"]["nodes"]) == 280
    assert len(early["changes"]) == 126
    s += [
        "# 差异来自感觉还是神经网络",
        "",
        "[方法与条件](../../../meniscus/GATES.md) · [时变输入重放](recurrent.json) · [前 550 ms 的电位和脉冲](recruitment.json) · [自由身体干预](gates.json)",
        "",
        "起点固定在 0.5 µL 糖滴前三毫米。这里记录的是早期的混合口器模型，肌肉端仍把 MN6、MN7 和 MN8 汇合。各感受器在身体实际接触后收到电流。先在局部图和完整图各自由运行 4.5 秒，记录电流、突触调制与每个时间步的全局输出。再按 0.1 ms 复算，用全部时间步的放电摘要核对。两边都使用 0.275 的基础增益，没有按总传入衰减或追加短时耗竭。图中真实触点的数量不直接给出净电导。",
        "",
        f"最先出现不同感器电流的时间步从 {x['diff']} ms 开始。只比较 280 颗非感觉细胞，前 550 ms 内有 {len(early['changes'])} 颗的发放序列不同。以下用积分时钟，不把 10 ms 日志的步末当成精确时点。",
        "",
        *table("细胞", "ID", "首次不同的局部放电 ms", "首次不同的全图放电 ms", "先前相同脉冲数"),
    ]

    def tick(t):
        return "—" if t is None else f"{t/10:.1f}"

    for q in early["changes"][:10]:
        s.append(
            row(
                q["target"][3],
                q["target"][1],
                tick(q["local"]),
                tick(q["whole"]),
                q["common"],
            )
        )
    s += [
        "",
        "## 让另一张图接收相同的输入",
        "",
        "只在前 550 ms 交叉比较。重放不影响身体。以下是最先响应的两颗 MN7 在此窗口内的首次发放时刻，及首次发放前或无发放时的最大去极化。该积分器在 7 mV 处判断是否超过放电阈值。",
        "",
        *table("感器记录来自", "接收网络", "16134 首次 ms", "发放前峰 mV", "16892 首次 ms", "发放前峰 mV"),
    ]
    for k, source, network in [
        ("primary", "局部", "局部"),
        ("fixedLocal", "局部", "全图"),
        ("outside", "全图", "全图"),
        ("fixedFull", "全图", "局部"),
    ]:
        a = x[k]["nodes"][:2]
        assert [v["target"][1] for v in a] == [16134, 16892]
        s.append(
            row(
                source,
                network,
                *[c for z in a for c in (tick(z["first"]), f"{z['peak']:.4f}")],
            )
        )
    s += [
        "",
        "同一批感器电流在两张图里的输出不同。反过来交换两套电流，最先那轮 MN7 的有无仍跟随网络。",
        "",
        "## 哪些信号最早到达",
        "",
        "从上次复位到首次越阈，或到无放电时的最高电位，重新计算每个已到达脉冲的贡献。每一行对应不同时间，不把不同时间的电位差直接加减。表中列出绝对贡献最大的三项，全部项及传递时刻在记录文件内。",
        "",
        *table("网络", "受体细胞", "ID", "时刻 ms", "越阈", "合计 mV", "前三项 mV"),
    ]
    for ident in [13961, 521230, 512730, 16134, 16892]:
        for label, k in [("局部", "primary"), ("全图", "outside")]:
            t = next(r for r in early[k]["nodes"] if r["target"][1] == ident)
            q = t["detail"]
            assert abs(sum(r["delta"] for r in q["list"]) - q["total"]) < 1e-4
            top = "、".join(
                f"{a['src'][3]} {a['src'][1]} {a['delta']:+.2f}" for a in q["list"][:3]
            )
            s.append(
                row(
                    label,
                    t["target"][3],
                    ident,
                    tick(q["time"]),
                    "是" if t["first"] is not None else "否",
                    f"{q['total']:.3f}",
                    top,
                )
            )
    s += [
        "",
        "局部图中，GNG089 的 512730 为 MN7 的 16134 提供了最强的早期正贡献。在全图中，512730 这时没有越阈。两颗 GNG054 提早放电，其中有来自 ANXXX462a 的正贡献。GNG054 到 MN7 的负作用是按 GABA 预测的快速项，实际受体未在该个体逐突触测量。",
        "",
        "## 持续放电来自哪里",
        "",
    ]
    x0 = x["outside"]
    c = Counter()
    for a in x0["sustained"]:
        c[a["cell"][2]] += a["last500"]
    assert c.total() == x0["late"]
    s += [
        f"完整图末 500 ms 有 {len(x0['sustained']):,} 个计算单元放电，共 {c.total():,} 个脉冲。局部图同窗为 {x['primary']['late']} 个。按原始标本大类统计如下。不能把腹神经索的每个脉冲都解释为口器信号。",
        "",
        *table("解剖类别", "末 500 ms 脉冲", "所占比例"),
    ]
    for name, n in c.most_common():
        s.append(row(name, n, f"{n/c.total():.2%}"))


def effects(s):
    a = get("gates")
    assert len(a) == 23
    names = {
        "intact": "完整",
        "GNG089": "GNG089 到 MN7",
        "GNG120": "GNG120 到 MN7",
        "GNG054": "GNG054 到 MN7",
        "GNG221": "GNG221 到 MN7",
        "inhibitors": "GNG054 和 GNG221 到 MN7",
        "GNG130": "GNG130 到 MN9",
        "DNge051": "DNge051 到 MN9",
        "ascendingA": "ANXXX462a 到 GNG054",
        "ascendingB": "ANXXX462b 到 GNG054",
        "ascendingAB": "两类 ANXXX462 到 GNG054",
        "positiveB": "ANXXX462b 到 GNG089",
        "early": "GNG038 到 GNG132",
        "late": "三类腹神经索细胞",
        "cord": "腹神经索全部内在细胞",
        "restore": "复接",
    }
    s += [
        "",
        "## 真实身体重新释放，800 ms",
        "",
        "每个条件都从相同初态开始，持续接收本场景真实的接触。撤掉投射不改变其他连接，沉默神经元单独计数。复接应恢复整段轨迹和所有脉冲。每行的取液和吞入分别计算，体积为 nL。最后一列用于检验刺激后过强的持续活动。",
        "",
        *table(
            "范围",
            "撤去信号或对照",
            "接触数",
            "沉默数",
            "MN9",
            "MN7",
            "取液",
            "吞入",
            "首次吞咽 ms",
            "末 100 ms 脉冲",
        ),
    ]
    for local in [False, True]:
        group = [r for r in a if r["local"] == local]
        assert group[0]["t"] == group[-1]["t"]
        assert len(set(r["t"]["early"] for r in group)) == 1
        for r in group:
            t = r["t"]
            q = t["q"]
            assert q["ms"] == 800 and q["first"]["contact"] == 300
            assert q["account"]["maxError"] < 1e-5
            s.append(
                row(
                    "局部" if local else "全图",
                    names[r["key"]],
                    sum(v[2] for v in t["edges"]),
                    t["silenced"],
                    q["n"]["MN9"],
                    q["n"]["MN7"],
                    f"{q['account']['subjects'][0]['drawn']:.6f}",
                    f"{q['intake']:.6f}",
                    q["first"].get("swallow", "—"),
                    t["final"],
                )
            )
    assert a[3]["key"] == "GNG054" and a[3]["t"]["q"]["intake"] > 0
    assert a[6]["key"] == "GNG130" and a[6]["t"]["q"]["n"]["MN7"] == 0
    s += [
        "",
        "在全图中撤去 173 个 GNG054 到 MN7 的接触后，MN9 仍发放 9 次，MN7 增加 1 次，首次吞入出现在 540 ms。撤去 ANXXX462a 到 GNG054 的 146 个接触也改变了吞入。撤去 ANXXX462b 到 GNG054 未出现相同变化。",
        "",
        "另一个条件中，撤去 GNG130 到 MN9，MN7 无放电却有吞入。旧版执行端把三组运动输出汇合，不能据此判定活体无需 MN7。沉默腹神经索局部群体也没有稳定地降低全图的总活动。以上干预仅用于定位缺口，所有候选连接在观察室保留。",
    ]


def main():
    s = []
    graph(s)
    effects(s)
    s += [
        "",
        "## 复核",
        "",
        "`node meniscus/full.mjs --check --all` 核查感器记录。若本地没有 whole.json，先执行 `node meniscus/full.mjs` 生成。依次用 `node meniscus/cascade.mjs --check`、`node meniscus/cascade.mjs --chain --check`、`node meniscus/gate.mjs --check --all` 重放与断路。最后用 `python3 tools/meniscus_recruitment.py --check` 重算表格。",
    ]
    checked(d / "RECRUITMENT.md", "\n".join(s) + "\n")
    print("current decomposition and 23 controls", len(s))


if __name__ == "__main__":
    main()
