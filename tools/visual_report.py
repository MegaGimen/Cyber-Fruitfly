"""Verify steering inputs, polarity controls, and the visual pulse preparation."""
from pathlib import Path
from collections import Counter
from math import isfinite, isclose, expm1, atanh
import json, sys

root = Path(__file__).resolve().parents[1]
out = root / "results/life"


def read(p):
    return json.loads(p.read_bytes())


def save(p, txt):
    if "--check" in sys.argv:
        assert p.read_text() == txt, p
    else:
        p.write_text(txt)


def anatomy():
    d = read(root / "steering/inputs.json")
    c = d["cells"]
    groups = d["groups"]
    qualifying = {
        k
        for row in d["candidates"].values()
        for k, v in row.items()
        if 10 * v >= sum(row.values())
    }
    assert qualifying == {"LLPC1", "LC33", "LT51"}
    assert len(c) == len({j for g in groups.values() for j in g})
    ids = {k: [c[str(i)] for i in v] for k, v in groups.items()}
    actual = Counter((n[1], n[3], n[4]) for n in ids["projection"])
    assert actual == {("LLPC1", 1, 1): 285, ("LC33", -1, 3): 32, ("LT51", -1, 3): 22}
    assert all(n[3:5] == [1, 1] for name in ["steer", "relay"] for n in ids[name])
    assert sorted((n[1], n[2]) for name in ["steer", "relay"] for n in ids[name]) == [
        (k, s) for k in sorted(d["candidates"]) for s in [1, 2]
    ]
    assert all(
        len(t) == 8
        and t[2] in (1, 2)
        and t[7] in (0, 1)
        and abs(t[5]) <= 220
        and abs(t[6]) <= 115
        for t in ids["columns"]
    )
    compass = read(root / "motor/compass.json")
    for i in compass["groups"]["dn"]:
        assert c[str(i)][0] == compass["cells"][str(i)][0]
        assert c[str(i)][2] == compass["cells"][str(i)][2]
    m = Counter()
    represented = set()
    for k, t in d["edges"].items():
        a, b = k.split(">")
        assert len(t) % 3 == 0
        for j in range(0, len(t), 3):
            x, y, w = t[j : j + 3]
            assert min(x, y) >= 0 and w > 0
            pre, post = ids[a][y], ids[b][x]
            m[k, pre[1], post[1]] += w
            if a == "columns":
                represented.add(x)
                if post[1] == "LLPC1":
                    assert pre[1] in ("T4a", "T5a")
    assert len(represented) == len(groups["projection"])
    for k in ["projection>steer", "projection>relay"]:
        for kind in qualifying:
            for target in d["candidates"]:
                assert m[k, kind, target] == (
                    d["candidates"][target].get(kind, 0)
                    if target in {r[1] for r in ids[k.split(">")[1]]}
                    else 0
                )
    lines = [
        "# 从暗轮廓到左右转向下行",
        "",
        "[事先说明](../../steering/PROTOCOL.md) · [解剖接触表](../../steering/inputs.json) · [全部视觉输入与神经活动](visual-steer.json) · [开关实现](../../steering/transfer.mjs)",
        "",
        "这次只替换长时模式的墙面转向。原公式把左右差、前方占据和探索偏置混在一起，直接减小其余转向信号。新模型先算 LT51、LC33、LLPC1 和中继的电流，再把 DNa01、DNa02 左右差与原有感觉和探索信号相加。现有视觉着陆和触觉仍工作。正式生存试验保留原模型。",
        "",
        "## 雄性重建图",
        "",
        "| 来源 | 同类细胞 | 进入感受野定位的接触 | 直接到 DNa01 | 直接到 DNa02 | 到 DNa03 | 到 LAL010 |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for source in sorted(qualifying):
        values = [
            sum(v[1] == source for v in ids["projection"]),
            sum(
                w
                for (k, a, b), w in m.items()
                if k == "columns>projection" and b == source
            ),
        ]
        values += [
            m[k, source, t]
            for k in ["projection>steer", "projection>relay"]
            for t in (
                ("DNa01", "DNa02") if k.endswith("steer") else ("DNa03", "LAL010")
            )
        ]
        lines.append(
            "| " + source + " | " + " | ".join(f"{v:,}" for v in values) + " |"
        )
    lines += [
        "",
        f"DNa03 和 LAL010 向 DNa02 分别有 {m['relay>steer','DNa03','DNa02']} 和 {m['relay>steer','LAL010','DNa02']} 个接触。前级空间校准用了 {len(ids['columns']):,} 枚细胞，其中 {sum(t[7] for t in ids['columns']):,} 枚有直接的视柱标注，其余依据已标注的上游位置估算。LT51 和 LC33 共识递质为谷氨酸，基准近似按抑制输入处理。LLPC1 及后级均为乙酰胆碱。递质标签无法证明后级的受体类型。",
    ]
    return lines


def stimulus():
    d = read(out / "visual-steer.json")
    labels = {
        "full": "完整",
        "noLT": "关闭 LT51",
        "noLC": "关闭 LC33",
        "noMotion": "关闭 LLPC1",
        "noFast": "关闭 DNa02",
        "noSlow": "关闭 DNa01",
        "noDirect": "仅中继",
        "noRelay": "仅直达",
        "reversed": "谷氨酸改为兴奋性",
        "signed": "前级也使用传出符号",
        "feedback": "加入反馈投射",
        "disconnected": "断开新增输出",
    }
    scenes = {
        "blank": "空白",
        "left": "左侧",
        "right": "右侧",
        "both": "全场",
        "front": "中央",
        "outwardL": "左前往后",
        "outwardR": "右前往后",
        "inwardL": "左后往前",
        "inwardR": "右后往前",
    }
    assert list(d["modes"]) == list(labels) and d["angles"] == [
        0.78,
        -0.78,
        0,
        0.34,
        -0.34,
        1.31,
        -1.31,
    ]
    q = {(v["name"], v["scene"]): v["trace"] for v in d["rows"]}
    assert len(q) == len(d["rows"]) == 108
    for (k, cond), z in q.items():
        assert len(z) == 86
        slow = 0
        for i, row in enumerate(z):
            assert row[0] == 10 * i and len(row) == 14 and all(map(isfinite, row))
            t, lo, hi, delta, raw, signal, *v = row
            slow += -expm1(-0.01 / 0.15) * (hi - slow)
            assert abs(hi - slow - delta) < 2e-8
            assert abs(raw - hi - delta - 0.5 * lo) < 2e-8
            assert abs(signal - 1.55 * max(-1, min(1, raw / d["reference"]))) < 1e-7
            if not i or cond == "blank":
                assert not any(row[1:])
            if k == "disconnected":
                assert not any(row[1:10])
    # The receptor comparison reverses LT51 and LC33, not cholinergic
    # LLPC1. Invert the sampled low-pass and tanh to separate the two
    # inputs at all four DNs before applying the sum test.
    graph = read(root / "steering/inputs.json")
    kinds = [graph["cells"][str(v)][1] for v in graph["groups"]["steer"]]
    for s in scenes:
        a, b, c = [q[k, s] for k in ("full", "reversed", "noMotion")]
        differences = []
        for j in range(1, len(a)):
            for i, kind in enumerate(kinds, 6):
                k = -expm1(-0.01 / (0.1 if kind == "DNa01" else 0.025))
                x, y, z = [
                    atanh(row[j - 1][i] + (row[j][i] - row[j - 1][i]) / k)
                    for row in (a, b, c)
                ]
                assert abs((x - y) * 0.5 - z) < 5e-7
                differences.append(abs(x - z))
            assert all(abs(x + y) < 1e-7 for x, y in zip(a[j][10:], b[j][10:]))
            if s in ("blank", "left", "right", "both", "front"):
                assert a[j] == c[j]
                assert all(abs(x + y) < 1e-7 for x, y in zip(a[j][1:], b[j][1:]))
        if s not in ("blank", "left", "right", "both", "front"):
            assert max(differences) > 1e-5
    for k in ["full", "noLT", "noLC", "noMotion", "signed", "feedback"]:
        for j in [15, 45]:
            assert q[k, "left"][j][5] < 0 < q[k, "right"][j][5]
    scale = sum(abs(q["full", s][15][4]) for s in ["left", "right"]) / 2
    assert isclose(scale, d["reference"], abs_tol=1e-8)
    lines = [
        "",
        "## 左右半场分别变暗",
        "",
        "在初始空白 400 ms 后改变视野。表中为两个时刻的转向群附加量。正方向向左，负方向向右。只有台架输入，没有动物或墙面。首次单侧刺激在 150 ms 的两侧原始量级平均为 %.6f。这一尺度在全部处理中相同。身体试验还需乘以足部负荷。"
        % scale,
        "",
        "| 条件 | 左 150 ms | 右 150 ms | 左 450 ms | 右 450 ms | 全场 150 ms | 中央 150 ms |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for k, label in labels.items():
        vals = [
            q[k, s][j][5]
            for j, s in [
                (15, "left"),
                (15, "right"),
                (45, "left"),
                (45, "right"),
                (15, "both"),
                (15, "front"),
            ]
        ]
        lines += ["| " + label + " | " + " | ".join(f"{v:+.3f}" for v in vals) + " |"]
    lines += [
        "",
        "保留谷氨酸抑制的假设时，单侧投影引起反向转向输入。假设谷氨酸兴奋，方向就反过来。单独关闭 LT51 或 LC33 能减弱单侧输入。固定半场遮光没有产生有序平移，关闭 LLPC1 不改变该项。全场同时遮光的输出仍有侧偏，不能假设两半完全对称。",
        "",
        "## 暗条运动",
        "",
        "| 暗条 | 完整 150 ms | 关 LLPC1 | 完整 450 ms | 关 LLPC1 |",
        "|---|---:|---:|---:|---:|",
    ]
    for s in list(scenes)[-4:]:
        lines += [
            "| "
            + scenes[s]
            + " | "
            + " | ".join(
                f"{q[k,s][j][5]:+.4f}" for j in [15, 45] for k in ["full", "noMotion"]
            )
            + " |"
        ]
    lines += [
        "",
        "三类共 339 枚视觉投射神经元的空间响应和增益未经逐细胞生理标定。七个方向不足以重建真实复眼。能在这样的台架产生方向性，不能代替自由活动时的触墙、绕行与吞咽对照。",
        "",
        "复核使用 `node steering/bench.mjs --check` 和 `python3 tools/visual_report.py --check`。",
    ]
    return lines


if __name__ == "__main__":
    lines = anatomy() + stimulus()
    save(out / "visual-steer.md", "\n".join(lines) + "\n")
    print(
        "Checked 339 projection neurons, four bilateral pairs and 108 input histories"
    )
