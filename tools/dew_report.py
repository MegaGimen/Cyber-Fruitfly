"""Publish electrode, secondary neuron, and behavioral readouts separately."""
from collections import Counter
import json
from statistics import mean
from exchange_report import row, table, checked, root

d = root / "results/unified/dew"


def get(k):
    return json.loads((d / (k + ".json")).read_text())


def measurements(s):
    ref = get("reference")
    anatomical = get("anatomy")
    a = get("comparison")
    s += [
        "# 从唇瓣水感器到口器运动",
        "",
        "[试验约定](../../../dew/PLAN.md) · [文献检索和原文入口](../../../dew/EVIDENCE.md) · [水感器原始读数](reference.json) · [成像及伸吻计数](comparison.json) · [雄性细胞标注](anatomy.json)",
        "",
        "这里区分感觉毛电极的放电、神经末梢钙信号、口器运动神经脉冲、伸吻行为和进水量。相同条件下这些量也不能互换。",
        "",
        "## 输入由两篇电生理论文分别给出",
        "",
        "两篇都在单根长型感毛上用含 1 mM KCl 的水测量。第一篇有文字报告，第二篇从图 3D 的柱高读取，纵轴两像素约 0.30 Hz。删除组仍有小幅放电，可能来自同根感毛中的其他细胞。主比较取正常或救援减去删除的组均值，另外保留未扣除的对照频率。差值作为 LB3a 的放电请求，仍需检验末梢的实际放电。各列单位均为 Hz。",
        "",
        *table("实验与窗口", "对照", "删除 ppk28", "救援", "扣背景后对照", "扣背景后救援"),
    ]
    for key, title in [
        ("cameron", "[Cameron 等](https://doi.org/10.1038/nature09011)，0–1 s"),
        ("chen", "[Chen 等](https://doi.org/10.1523/jneurosci.0627-10.2010)，0.5–2 s"),
    ]:
        x = ref[key]["spikesHz"]
        if key == "chen":
            x = x["meanSem"]
        s.append(
            row(
                title,
                *[f"{m:.2f} ± {err:.2f}" for m, err in x],
                *[f"{x[i][0]-x[1][0]:.2f}" for i in (0, 2)],
            )
        )
    times = ref["cameron"]["timeSeconds"]
    s += [
        "",
        f"活体行为另计。Cameron 等的饮水时间依次为 {'、'.join(f'{x:.1f} ± {e:.1f}' for x,e in times)} 秒，删除组仍然饮水。Chen 等的部分或延迟伸吻计 0.5 分。不能将该分数当成伸吻次数，更不能直接填给口器控制器。",
        "",
        "## 真实成像的味质选择性",
        "",
        "[Shiu 等 2022](https://doi.org/10.7554/eLife.79887)图 3 和补图的工作簿提供逐只记录。这里对每一列取标记刺激期间的 20–25 帧均值减前十帧均值，再跨个体平均。原采样间隔 1.2 秒。表中 ΔF/F 为重新汇总的差值，缺失单元按列跳过。这个指标和原文报告的面积统计有区别。",
        "",
        *table("细胞与条件", "刺激", "可用列数", "均值", "中位数", "均值差为正的列数"),
    ]
    titles = ["Usnea，缺食", "Phantom，缺食", "ppk28，实测干燥", "ppk28，改变渗透压", "Usnea，模拟缺水"]
    for (key, v), title in zip(a["calcium"].items(), titles, strict=True):
        assert v["on"] == list(range(20, 26))
        for condition, y in v["summary"].items():
            task = {
                "sugar": "糖",
                "bitter": "苦",
                "water": "水",
                "dry": "干燥后给水",
                "fed": ("低渗后给水" if key.endswith("_P") else "对照给水"),
                "osmotic": "高渗后给水",
            }[condition]
            s.append(
                row(
                    title,
                    task,
                    y["n"],
                    f"{y['mean']:.4f}",
                    f"{y['median']:.4f}",
                    y["above"],
                )
            )
    s += [
        "",
        "食物剥夺和高渗处理下，Usnea 都主要响应水。Phantom 在食物剥夺时对水和糖都有反应。ppk28 的实际干燥与人工高渗处理结果差别很大，不能以一个缺水变量同时乘给这两组数据。",
        "",
        "## 伸吻需要性单独计数",
        "",
        "[Shiu 等 2024](https://doi.org/10.1038/s41586-024-07763-9)补充表 9B 的双对照条件。每一格显示关灯、开灯时伸吻数和总数。核对的对象是同一实验的全部 11 行操作，不能由这些汇总数推断每只个体的配对反应。",
        "",
        *table("实验组", "空驱动", "驱动对照", "抑制操作"),
    ]
    for t in a["behavior"]:
        cells = []
        for p in t["pairs"]:
            u, k, v, l = p["counts"]
            cells.append(f"{u}/{k} → {v}/{l}")
        s.append(row(t["line"], *cells))
    s += [
        "",
        "抑制 Usnea 后伸吻数从 31/40 降到 4/40。论文还有 Amontillado 干预所支持的神经肽加工假说。这些信息不足以确定某个受体、释放时间曲线和靶细胞的组合。",
        "",
        "## 再查标本的细胞和快速递质",
        "",
        "从[原标注和递质表](anatomy.json)连接到同名细胞，结合[雌性工作簿和编号](comparison.json)比对同型细胞。数字是模型的递质预测置信分，不能当成抑制强度、受体效应或在体确认概率。",
        "",
        *table("标注", "类型", "雄性 body ID", "预测", "单颗置信分", "类型置信分", "实测标记"),
    ]
    key = {
        "GNG175": "Usnea",
        "GNG229": "Phantom",
        "GNG087": "Scapula",
        "GNG108": "Roundup",
        "GNG089": "口器前运动候选",
        "GNG054": "口器前运动候选",
    }
    for q in anatomical["neurons"]:
        if q["type"] in key:
            s.append(
                row(
                    key[q["type"]],
                    q["type"],
                    q["body"],
                    q["predicted_nt"],
                    f"{q['predicted_nt_confidence']:.3f}",
                    f"{q['celltype_predicted_nt_confidence']:.3f}",
                    q["ground_truth"] or "—",
                )
            )
    m = anatomical["selectedLocalContacts"]
    s += [
        "",
        f"17 颗雄性 LB3a 向两颗 Usnea 送出 {m['LB3a']['GNG175']} 个接触，反向 {m['GNG175']['LB3a']} 个。到 Phantom 是 {m['LB3a']['GNG229']} 个，反向只有 {m['GNG229']['LB3a']} 个。论文给出的另一种解释是两级抑制。Phantom 到 Scapula 有 {m['GNG229']['GNG087']} 个接触，Scapula 到 Roundup 有 {m['GNG087']['GNG108']} 个。后者标记谷氨酸，功能仍取决于受体。在中继无放电时无法通过减弱它的放电来解除抑制。",
    ]


def relay(s):
    fixed = get("fixed")
    r = get("relay")
    trials = r["records"]
    assert len(fixed) == 300 and len(trials) == 140 and len(r["cells"]) == 117
    assert sum(z[-1] for z in r["cells"]) == 71
    assert all(not q["log"]["MN9"]["n"] for q in fixed)
    s += [
        "",
        "## 局部图的水味为何没到运动端",
        "",
        f"[300 个固定暴露及对照](fixed.json)包含空刺激、单侧、双侧和单感器条件，{sum(t['log']['LB3a']['n']>0 for t in fixed)} 个出现水感器放电，MN9 放电条件为零。未向任何中继加基线。其余 [140 个条件](relay.json)按原刺激复核，并加入 100 mM 糖、投射断路和复接。足部不接收溶液。双侧时对同一侧所有相应受器施加输入，是覆盖较广的试验条件。",
        "",
        "以下计数为每次试验中的总脉冲数再跨初相平均，LB3a 一栏只取各自计数窗并折合到单颗每秒。不同实验的暴露时长不同，糖对照也分别为 1 或 2 秒。连续方式用恒定外电流。事件方式用四种不同初始相位，均经膜电位积分。",
        "",
        *table(
            "计时窗口",
            "输入",
            "刺激",
            "次数",
            "单颗 LB3a Hz",
            "Usnea",
            "Phantom",
            "Scapula",
            "MN7",
            "MN9",
            "放电的两跳中继数",
        ),
    ]
    for paper in ["Cameron", "Chen"]:
        for mode, name in [("current", "连续"), ("events", "事件")]:
            for sol, title in [("water", "水"), ("sucrose", "糖")]:
                for arm, change in [
                    ("intact", "完整"),
                    ("UsneaToWater", "撤去到水感器的反馈"),
                    ("Usnea", "撤去 Usnea 输出"),
                    ("Phantom", "撤去 Phantom 输出"),
                ]:
                    if sol == "sucrose" and arm not in ("intact", "Usnea"):
                        continue
                    t = [
                        v
                        for v in trials
                        if all(
                            v["spec"][k] == target
                            for k, target in [
                                ("paper", paper),
                                ("solution", sol),
                                ("mode", mode),
                                ("arm", arm),
                            ]
                        )
                    ]
                    assert len(t) == (1 if mode == "current" else 4)
                    h = 17 * (1 if paper == "Cameron" else 1.5)
                    meanN = mean(q["rate"] / h for q in t)
                    s.append(
                        row(
                            paper,
                            name,
                            title + "，" + change,
                            len(t),
                            f"{meanN:.2f}",
                            *[
                                f"{mean(u['group'][g]for u in t):.1f}"
                                for g in ("GNG175", "GNG229", "GNG087", "MN7", "MN9")
                            ],
                            f"{mean(len(u['via']) for u in t):.1f}",
                        )
                    )
    intake = [v for v in trials if v["spec"]["solution"] == "water"]
    off = [
        v
        for v in trials
        if v["spec"]["solution"] == "sucrose" and v["spec"]["arm"] == "intact"
    ]
    assert not any(u["group"]["GNG087"] for u in intake)
    assert all(u["group"]["GNG175"] for u in off)
    s += [
        "",
        f"71 颗两跳中继中，有发放的水试验共 {sum(bool(v['via']) for v in intake)}/{len(intake)}。Usnea 和 Phantom 虽能响应，却不属于这 71 颗。Scapula 在水试验中未放电。各初相的完整糖刺激有 {len(off)}/{len(off)} 使 Usnea 放电，这与活体成像中的水偏好不符。电极频率并非指令能保证的脑内频率，改变仅返回感器的突触就可改变实际频率。",
        "",
        "在 24.83 Hz 的连续输入里，撤去 Usnea 到 LB3a 的 824 个反馈接触后，17 颗水感器在计数窗内的总发放从 541 升到 762，MN9 仍为零。这里同时检验受器、局部中继和运动端。只观察入口有活动不能说明口器已经工作。",
    ]


def main():
    s = []
    measurements(s)
    relay(s)
    s += [
        "",
        "## 复查",
        "",
        "先执行 `python3 tools/dew_data.py --check`、`python3 tools/dew_taste.py --check` 和 `python3 tools/dew_markers.py --check`。再用 `node dew/electrode.mjs --check` 和 `node dew/relay.mjs --check` 重算。最终执行 `python3 tools/dew_report.py --check`。",
    ]
    checked(d / "README.md", "\n".join(s) + "\n")
    print("electrode and relay controls", len(s))


if __name__ == "__main__":
    main()
