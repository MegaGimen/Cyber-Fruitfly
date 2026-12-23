"""Tabulate conditions separately. No behavioral target enters the model."""
import math, statistics as st, json, sys
from mb11_source import root, out
from exchange_report import row, table, checked


def read(k):
    return json.loads((out / (k + ".json")).read_text())


def main():
    e = read("electrical")
    f = read("heldout")
    control = read("controls")
    path = read("native")
    odor = read("vinegar")
    d = e["iv"]
    lines = [
        "# 食物、记忆和雄性攻击的共同神经元",
        "",
        "[Wang 等 2026](https://doi.org/10.1038/s41467-026-76608-y) · [电流与解剖参考](electrical.json) · [生理与行为对照](controls.json) · [实验约定](../../../mushroom/PLAN.md)",
        "",
        "## 样本身份及两段抑制",
        "",
        "从[项目的气味记忆](../../../learning/mushroom.json)读取前两颗 MBON 和前两颗 DAN 的身体编号，逐个核对到同一只雄蝇的原始表。MBON11 为 10704、11402，PPL101 为 11327、11900。两段抑制来自 MBON11 和 CRE021 的推测 GABA 递质。图上直接箭头不说明其突触的净强度及受体效应。",
        "",
        "补图 3b 左栏和右栏来自不同个体。工作簿 Figs3b 记录左栏的 FlyWire 结果。右栏的雄蝇数值需读补图本身。不能把其他标本的数据填进本地神经元。",
        "",
        *table(
            "个体或数据表", "PPL101 到 MBON11", "反向", "MBON11 到 CRE021", "CRE021 到 Tk-FruM"
        ),
    ]
    for k, h in [("hemibrain", "半脑，图 3b"), ("flywire", "FlyWire，补图 3b 左侧")]:
        lookup = {(a, b): v for a, b, v in e["anatomy"][k]}
        lines.append(
            row(h, lookup["PPL101", "MBON11"], lookup["MBON11", "PPL101"], "—", "—")
        )
    m = path["matrix"]
    lines.append(
        row(
            "本项目 MaleCNS",
            m["PPL101"]["MBON11"],
            m["MBON11"]["PPL101"],
            m["MBON11"]["CRE021"],
            m["CRE021"]["AVLP727m"],
        )
    )
    lines += [
        "",
        "同样得到 71 个接触的终点类型还有 CRE081 和 DNa02。按原始标本的同义名和性别标记独立选择 AVLP727m，以下使用全部五颗。这里只比较接触数。",
        "",
        *table("Tk-FruM 编号", "来自 10635", "来自 10916", "返回 CRE021", "可经两段到达的 MBON11 数"),
    ]
    ids = {v["index"]: v["body"] for v in path["cells"]}
    for target in path["by"]["AVLP727m"]:
        src = path["by"]["CRE021"]
        value = lambda a, b: sum(n for x, y, n in path["entries"] if x in a and y in b)
        lines.append(
            row(
                ids[target],
                *[value([i], [target]) for i in src],
                value([target], src),
                len({i for i, _, j, _, _ in path["paths"] if j == target}),
            )
        )
    assert len(path["paths"]) == 14 and len(set(q[2] for q in path["paths"])) == 4
    lines += [
        "",
        "这 14 条有向两段路径只到达四颗不同的细胞。第五颗 50960 也向 CRE021 输出。该组反向共有 383 个接触，均保留在[逐颗连接清单](native.json)中。本项目没有把这五颗直接等同于 CAP 或 MAP。",
        "",
        "## 电生理原始读数",
        "",
        "记录中 300 ms 去极化电流每档相差 5 pA。下表的放电率包括零响应，首次延迟只对报告过的时刻求平均。饱食 4 排，饥饿 8 排。跨图不凭行号配对。",
        "",
        *table("pA", "饱食 Hz", "饥饿 Hz", "饱食延迟 ms（n）", "饥饿延迟 ms（n）"),
    ]
    order = ["fed", "hungry"]
    for j, c in enumerate(d["pA"]):
        rate = [st.mean(v[j] for v in d[k]["rate"]) for k in order]
        times = [f["latency"][k][j] for k in order]
        lines.append(
            row(
                c,
                *[f"{x:.2f}" for x in rate],
                *[f"{q['ms']:.1f}（{q['n']}）" for q in times],
            )
        )
    lines += [
        "",
        f"[分开留出](heldout.json)时，饱食和饥饿平均曲线在相同 15、20、25、30 Hz 的所需电流比中位数为 {f['ratio']:.3f}。用它做单一膜灵敏度假设，在 {f['nShared']} 个两端都有测量支持的留出电流上，平均绝对误差为 {f['overlap']['gain']:.2f} Hz。只用饱食曲线为 {f['overlap']['fed']:.2f} Hz，直接在饥饿均值上插值为 {f['overlap']['direct']:.2f} Hz。按动物留出整条曲线，分组均值误差为 {f['mae']['state']:.2f} Hz，合并均值为 {f['mae']['pooled']:.2f} Hz。个体间变异超过了许多组间差值。这个比例只能作为敏感性检验。",
        "",
        "## 只用于对照的实蝇数据",
        "",
        "用普通雄蝇不同营养条件下的扑击及基因对照核对作用方向。单位和统计窗口按原图。不同图的实验设计和传感器不相同。每个条件分别报告源表的非空数值个数。重复刺激的行数不表示独立动物数量。",
        "",
        *table("来源", "条件", "非空数", "均值"),
    ]
    for name, labels in [
        ("Fig1d", ["饱食", "饥饿"]),
        ("Fig1e", ["糖饲养，酵母测试", "酵母饲养，酵母测试", "糖饲养，糖测试", "酵母饲养，糖测试"]),
        ("Fig7c", ["饥饿，PPL101 多巴胺响应面积", "饱食，PPL101 多巴胺响应面积"]),
        (
            "Fig7o",
            [
                "MBON11 驱动系对照",
                "Dop1R1 对照",
                "Dop1R2 对照",
                "MBON11 中降低 Dop1R1",
                "MBON11 中降低 Dop1R2",
            ],
        ),
        ("Fig8c", ["苹果醋", "苹果醋伴多巴胺增加", "苹果醋伴多巴胺下降"]),
    ]:
        for title, q in zip(labels, control[name], strict=True):
            assert q["n"] == len(q["raw"])
            lines.append(row(name, title, q["n"], f"{q['mean']:.4f}"))
    lines += [
        "",
        "图 1d、1e 和 7o 读出扑击，图 7c 读出 PPL101 的多巴胺报告量，图 8c 读出 MBON11 对苹果醋的钙反应。原文支持多巴胺上升与下降时两类受体有不同作用。把多巴胺影响全部折成快速兴奋性突触不能解释慢性调制。也不能把这张表变成一次“遇雄必扑”的动作逻辑。",
        "",
        "## 只从触角投递苹果醋刺激",
        "",
        "[六组感受器数据](vinegar.json)读自[独立单感器论文的图 2C](https://doi.org/10.1371/journal.pone.0056361)。读取雄性虚线中 5%、50% 两档的净增量。比例指制备滤纸时的液体稀释度，不能换作场景里某一点的绝对气相浓度。与上面的成像实验也非相同条件。",
        "",
        *table("感器", "受体", "嗅小球", "细胞数", "低浓度 Hz", "高浓度 Hz"),
    ]
    for q in odor["rows"]:
        lines.append(
            row(
                q["name"],
                q["gen"],
                q["glom"],
                len(q["ids"]),
                *[f"{v:.2f}" for v in q["rates"]],
            )
        )
    if (out / "input.json").exists():
        a = read("input")
        assert len(a) == 112
        lines += [
            "",
            "[完整图读数](input.json)在 500 ms 刺激期间及随后 300 ms 统计所有发放。下表为 8 份输入的平均次数，最后两列为峰值膜电位相对静息的最大偏移。",
            "",
            *table(
                "处理",
                "PN",
                "KC",
                "MBON11",
                "PPL101",
                "CRE021",
                "Tk-FruM",
                "CRE021 峰 mV",
                "Tk-FruM 峰 mV",
            ),
        ]
        for k in range(14):
            parts = a[k::14]
            assert len(parts) == 8
            cols = ["pn", "kc", "MBON11", "PPL101", "CRE021", "AVLP727m"]
            lines.append(
                row(
                    parts[0]["spec"]["arm"],
                    *[f"{st.mean(v['tally'][j]['n']for v in parts):.2f}" for j in cols],
                    *[
                        f"{max(v['tally'][j]['max'] for v in parts):.3f}"
                        for j in cols[-2:]
                    ],
                )
            )
        lines += ["", "各条件在同一时钟复接并复核。表里的数值是发放和电位，不能据此断言果蝇已经有完整攻击动作。"]
    if (out / "gain.json").exists():
        interventions = read("gain")
        assert len(interventions) == 112
        labels = dict(
            asRecorded="原图",
            withoutFast="去掉 PPL101 到 MBON11 快输出",
            sensitive="仅变 MBON11 兴奋性",
            sensitiveIsolated="两项同时应用",
            releaseCRE="撤去 MBON11 到 CRE021",
            releaseTk="撤去 CRE021 到 Tk-FruM",
            restore="复接",
        )
        lines += [
            "",
            "## 兴奋性和快速输出分开",
            "",
            "[112 次干预](gain.json)使用另八组感器相位。每个初相在两档刺激下分别做七组。仅改变兴奋性的组，把此前按电流测量推算的比例乘给 MBON11 的有效传入。它并没有把饥饿、攻击或多巴胺分泌量写入输出。移除一段快速投射也不能等价为移除某种多巴胺受体。",
            "",
            *table(
                "处理",
                "初相和剂量组合",
                "MBON11 平均脉冲",
                "PPL101 平均脉冲",
                "CRE021 平均峰值 mV",
                "Tk-FruM 平均峰值 mV",
                "有 CRE021 发放",
                "有 Tk-FruM 发放",
            ),
        ]
        for i in range(0, 112, 7):
            items = interventions[i : i + 7]
            assert len(set(q["input"] for q in items)) == 1
            assert len(set(q["spec"]["seed"] for q in items)) == 1
            assert [q["spec"]["arm"] for q in items] == list(labels)
            assert dict(items[-1], spec=items[0]["spec"]) == items[0]
        for key, title in labels.items():
            trials = [v for v in interventions if v["spec"]["arm"] == key]
            assert len(trials) == 16
            lines.append(
                row(
                    title,
                    len(trials),
                    *[
                        f"{st.mean(r['tally'][k]['n']for r in trials):.2f}"
                        for k in ["MBON11", "PPL101"]
                    ],
                    *[
                        f"{st.mean(r['tally'][k]['max'] for r in trials):.4f}"
                        for k in ["CRE021", "AVLP727m"]
                    ],
                    *[
                        sum(r["tally"][k]["n"] > 0 for r in trials)
                        for k in ["CRE021", "AVLP727m"]
                    ],
                )
            )
        lines += [
            "",
            "加强 MBON11 的兴奋性改变了它的放电，也改变了抑制目标 CRE021 的电位。单独切断 MBON11 到 CRE021 能使后者的平均峰值增大，仍不足以令它产生脉冲。没有假定 CRE021 静息时必须放电，也未在看到苹果醋时给 Tk-FruM 添加电流。这一条件中仅有气味，没有真实同伴接触。不能据此推断在有对手时也必然沉默。",
        ]
    lines += [
        "",
        "## 复核",
        "",
        "先用 `python3 tools/mb11_source.py --check`、`python3 tools/mb11_odor.py --check` 和 `python3 tools/mb11_path.py --check` 回查原始工作簿、图形和连接。再用 `python3 tools/mb11_calibrate.py --check` 复算留出结果。全图用 `node mushroom/odor.mjs --check --all` 和 `node mushroom/facilitation.mjs --check --all`，报告用 `python3 tools/mb11_report.py --check`。",
    ]
    checked(out / "README.md", "\n".join(lines) + "\n")
    print(
        "native contacts",
        m["MBON11"]["CRE021"],
        m["CRE021"]["AVLP727m"],
        "four connected endpoints",
    )


if __name__ == "__main__":
    main()
