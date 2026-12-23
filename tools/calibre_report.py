"""Summarize transfer uncertainty without selecting a winner by how much it drinks."""
import json, statistics as st
from exchange_report import row, table, checked, root
from calibre_source import select

d = root / "results/unified/calibre"


def main():
    fit = json.loads((d / "geometry.json").read_text())
    scales = json.loads((root / "calibre/surface.json").read_text())
    ref = json.loads((root / "sap/slice.json").read_text())["cells"]
    markers = select()
    assert len(ref) == len(markers) == len(fit["rows"]) == len(scales) == 549
    for i, (a, b) in enumerate(zip(scales, fit["rows"])):
        assert a[0] == b[0] == i
        assert a[1:3] == ref[i][:2] and a[2] == b[2] and b[1] == ref[i][2]
        assert markers[i][3] == bool(b[4])
        for j, c in enumerate(a[4]):
            if b[3][0]:
                area = b[3][0] / (fit["fit"]["medians"][0] if j else 1)
                assert (
                    abs(0.275 * fit["fit"]["peak"] * c * area - fit["fit"]["beta"])
                    < 0.0001
                )
    f = fit["fit"]
    s = [
        "# 细胞大小能否解释水味回路的断点",
        "",
        "[事前比较](../../../calibre/PLAN.md) · [逐细胞骨架测量](geometry.json) · [各突触的接收端修正](../../../calibre/surface.json) · [260 个刺激条件](fixed.json)",
        "",
        "## 不使用果蝇的吞咽成绩校准",
        "",
        f"[Liu 等](https://doi.org/10.1016/j.cub.2021.11.056)给出了有配对电生理的嗅觉投射和接收细胞。沿用[之前对 135 对记录的重算](../contact/calibration.json)，过原点斜率 {f['beta']:.3f} mV·µm²。原模型中一次单接触的电位贡献峰约 {.275*f['peak']:.5f} mV。两者相除再除以估计表面积，得到相对输入幅度。它描述从另一种细胞体系借来的灵敏度假说，没有测到本组细胞的真实单位突触电位。",
        "",
        f"以同一标本的两套独立骨架分辨率复查 {f['nPairs']} 颗细胞。按此前 8 个参考类型的修正，粗细两套相对差的中位绝对值从 {f['relativeErrors'][0]:.2%} 降到 {f['relativeErrors'][1]:.2%}，修正后的面积比中位数为 {f['ratios'][1]:.3f}。两套骨架并非独立个体。校正减少分辨率的影响，不能消除标本差异。",
        "",
        *table("原始类别", "细胞", "直用粗骨架时在范围内", "校正粗骨架时在范围内", "另有细骨架", "进入修正"),
    ]
    for k in sorted(set(q[5] for q in ref)):
        ids = [j for j, r in enumerate(ref) if r[5] == k]
        s.append(
            row(
                k,
                len(ids),
                *[sum(scales[i][5][j] for i in ids) for j in range(2)],
                sum(bool(fit["rows"][i][4]) for i in ids),
                "否" if "sensory" in k else "可选",
            )
        )
    s += [
        "",
        f"原参考类型平均面积的范围为 {f['range'][0]:.1f}–{f['range'][1]:.1f} µm²。感受器本身的脉冲转换不作面积修正。280 颗非感觉细胞中，按粗骨架直接计算只有 13 颗落入原参考范围，按另一批同型细胞的中位比值修正后为 49 颗。其余如果也应用公式，就需要外推。",
        "",
        *table("类型", "body ID", "粗 µm²", "细 µm²", "粗倍率", "按比例修正后", "在参考范围"),
    ]
    for (i, name, num, coarse, fine), record in zip(fit["rows"], scales):
        if name not in (
            "GNG175",
            "GNG229",
            "GNG087",
            "GNG108",
            "GNG089",
            "GNG054",
            "MN7",
            "MN9",
            "GNG232",
            "GNG588",
        ):
            continue
        s.append(
            row(
                name,
                num,
                f"{coarse[0]:.1f}",
                f"{fine[0]:.1f}" if fine else "—",
                *[f"{v:.4f}" for v in record[4]],
                "/".join("是" if i else "否" for i in record[5]),
            )
        )
    x = json.loads((d / "fixed.json").read_text())
    assert len(x) == 260 and all(
        q["total"] == 0 for q in x if q["spec"]["fluid"] == "dry"
    )
    labels = {"unchanged": "原幅度", "input": "按总传入衰减"}
    for span, cells in [("bounded", "范围内"), ("transfer", "全部外推")]:
        for geo, scale in [("coarse", "粗"), ("relative", "校正")]:
            for nt, name in [("ACh", "仅胆碱"), ("all", "全递质")]:
                labels[span + "-" + geo + "-" + nt] = " / ".join([cells, scale, name])
    s += [
        "",
        "## 神经输出按条件完整报告",
        "",
        "每格有 6 个试验。一组连续电流，五组不同相位的事件电流。水使用 [Lau 等](https://doi.org/10.1038/s41598-017-16849-6)记录的时间曲线，扣除 ppk28 缺失背景。40 mM 蔗糖单独采用同一研究的对照曲线。比较仅乙酰胆碱投射和保持所有递质原符号的修正。短时耗竭仍是模型参数。以下为有至少一次脉冲的试验数，均只在 549 颗细胞内传播。另有 20 个空刺激，均无发放。",
        "",
        *table(
            "方式",
            "耗竭",
            "接收细胞",
            "水 Usnea",
            "水 GNG089",
            "水 MN9",
            "水 MN7",
            "糖 Usnea",
            "糖 MN9",
            "糖 MN7",
            "末 100 ms 有发放",
        ),
    ]
    for k, title in labels.items():
        for dep in (False, True):
            v = [
                q
                for q in x
                if q["spec"]["method"] == k
                and q["spec"]["dep"] == dep
                and q["spec"]["fluid"] != "dry"
            ]
            w = [q for q in v if q["spec"]["fluid"] == "corrected"]
            juice = [q for q in v if q["spec"]["fluid"] == "sugar40"]
            assert len(w) == len(juice) == 6
            assert len({a["dimensions"]["assigned"] for a in v}) == 1

            def many(data, names):
                return [sum(t["totals"][j] > 0 for t in data) for j in names]

            count = 280 if k == "input" else v[0]["dimensions"]["assigned"]
            s.append(
                row(
                    title,
                    "是" if dep else "否",
                    count if k != "input" else "本组 549 颗",
                    *many(w, ["GNG175", "GNG089", "MN9", "MN7"]),
                    *many(juice, ["GNG175", "MN9", "MN7"]),
                    sum(t["late"] > 0 for t in v),
                )
            )
    for k in ("corrected", "sugar40"):
        v = [t for t in x if t["spec"]["fluid"] == k]
        assert len(v) == 120
        for phase in set(q["spec"]["phase"] for q in v):
            assert (
                len(set(q["stimulus"] for q in v if q["spec"]["phase"] == phase)) == 1
            )
        n = lambda name: sum(q["totals"][name] > 0 for q in v)
        s += [
            "",
            ("水" if k == "corrected" else "糖")
            + f"的 120 个条件中，Usnea 响应 {n('GNG175')}，Phantom 响应 {n('GNG229')}，Scapula 响应 {n('GNG087')}，GNG089 响应 {n('GNG089')}，MN9 响应 {n('MN9')}，MN7 响应 {n('MN7')}。",
        ]
    s += [
        "",
        "同一感器波形可以传到不同数量的中继。调整表面积没有让水味稳定传到口器，也没有消除 Usnea 对糖的错误响应。不能选出最能吃的一组充作真实生理参数。",
        "",
        "## 复查",
        "",
        "`python3 tools/calibre_source.py` 下载原始骨架，`python3 tools/calibre_measure.py --check` 逐颗核对表面积和摘要。再用 `node calibre/prepare.mjs --check --all` 和 `python3 tools/calibre_report.py --check`。",
    ]
    checked(d / "README.md", "\n".join(s) + "\n")
    print("panels", len(s))


if __name__ == "__main__":
    main()
