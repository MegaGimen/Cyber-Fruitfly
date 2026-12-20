"""Independent summaries of the source data, anatomy, and unassisted departures."""
from collections import Counter, defaultdict
from statistics import fmean, median
from pathlib import Path
import json, math, sys, hashlib

base = Path(__file__).resolve().parents[1]
p = base / "results/night"
read = lambda f: json.loads(f.read_bytes())


def save(f, s):
    if "--check" in sys.argv:
        assert f.read_text() == s, f
    else:
        f.write_text(s)


def close(a, b, tol=2e-8):
    assert abs(a - b) < tol, (a, b)


def measurements():
    a = read(p / "measurement-motion.json")
    b = read(p / "measurement-removal.json")
    assert a["dataset"] == b["dataset"] == "10.22002/j5ncb-76c22"
    assert (a["pre"], a["stim"], a["late"]) == (6, 39, 13)
    assert sum(v["rows"] for v in a["files"].values()) == 383654
    assert b["files"]["ablation"]["rows"] == 1119221
    assert b["files"]["ablation"]["ignored"] == {"upRT": 193747}
    assert all(y["recordings"] == 60 for y in a["files"].values())
    stats = Counter()
    for x in a["events"]:
        assert (not any(x["excluded"].values())) == ("calcium" in x) == ("stroke" in x)
        stats.update(x["excluded"])
    used = sum(q["kept"] for q in a["table"])
    total = sum(q["total"] for q in a["table"])
    assert (total, used) == (len(a["events"]), 716)
    text = [
        "# DNa10 的实蝇测量与模型约束",
        "",
        "[论文](https://doi.org/10.1016/j.cub.2026.10.049) · [CC0 原始数据](https://data.caltech.edu/records/j5ncb-76c22) · [作者分析设置](https://github.com/annieerickson/fly-altitude-circuit/tree/3a7bf128ee1b736455a156fa9461cf32b241fc67) · [复算程序](../../sustained/measurements.py) · [试验定义](../../sustained/TETHER.md)",
        "",
        "## 图 4B 的翼幅",
        "",
        "从原始 1,119,221 行里按作者设置分离出向下移动的视动刺激。先排除不同实验类型 upRT 的 193,747 行，再根据原始飞行标志判断能否计算每一次刺激。有效阈值与时间窗见[复算代码](../../sustained/measurements.py)。原始表内 flying_bool 为真表示停飞。各条件先对单只取均值再取组均值，不能把刺激数当独立个体数。每次纳入或排除的呈现均在[明细](measurement-removal.json)。",
        "",
        "| 读数 | 组别 | 有效个体 | 采用呈现数 / 检出数 | 双侧翼幅之和或改变量 ° |",
        "|---|---|---:|---:|---:|",
    ]
    results = []
    for y in b["analysis"]:
        k = y["method"]
        title = "刺激前 2 秒" if k == "baseline" else "刺激 3 秒减去前 0.5 秒"
        for g, name in [("S000", "对照"), ("S442", "去除 DNa10")]:
            q = y["arms"][g]
            e = [t for t in b["events"] if t["group"] == g]
            t = [v for v in e if k in v]
            assert q["total"] == len(e) and q["kept"] == len(t)
            assert q["n"] == len({z["fly"] for z in t}) == len(q["flies"])
            for z in q["flies"]:
                values = [v[k] for v in t if v["fly"] == z["fly"]]
                assert len(values) == z["count"]
                close(fmean(values), z["value"])
            close(fmean(z["value"] for z in q["flies"]), q["value"])
            text.append(
                f"| {title} | {name} | {q['n']} | {q['kept']} / {q['total']} | {q['value']:.3f} |"
            )
        r = y["arms"]["S442"]["value"] / y["arms"]["S000"]["value"] - 1
        close(r, y["relative"])
        results.append(r * 100)
    assert [round(r) for r in results] == [18, -52]
    text += [
        "",
        f"以此重算，基线翼幅增加 {results[0]:.2f}%，向下视动的减幅响应小了 {abs(results[1]):.2f}%。论文取整为 18% 和 52%。发育期干预可能影响其他生理功能，不能把切断模型电流与活体发育期消融视为相同实验。",
        "",
        "## 图 3K 的速度响应",
        "",
        f"两张 CSV 各有 191,827 行，含 60 份记录。按图中的符号，上移为正、下移为负。不以钙指示剂读数代替放电率。使用原分析的半秒基线及刺激末约一秒，先按单只动物平均。在 {total:,} 次特定电压呈现里采用 {used} 次。基线不足 {stats['short']} 次，停飞信号 {stats['stopped']} 次，气流脉冲 {stats['puff']} 次，标记可以重叠。参见[全部刺激和逐个体均值](measurement-motion.json)。",
        "",
        "| 竖直视动 °/s | 个体数 | 采用呈现数 / 检出数 | ΔF/F 改变 | 双侧翼幅改变 ° |",
        "|---:|---:|---:|---:|---:|",
    ]
    assert [q["speed"] for q in a["table"]] == [
        112.5,
        75,
        37.5,
        25,
        12.5,
        0,
        -12.5,
        -25,
        -37.5,
        -75,
        -112.5,
    ]
    for q in a["table"]:
        e = [r for r in a["events"] if r["code"] == q["code"]]
        t = [v for v in e if "calcium" in v]
        assert (
            len(e) == q["total"]
            and len(t) == q["kept"]
            and len(q["flies"]) == q["n"] == len({x["fly"] for x in t})
        )
        assert all(x["speed"] == q["speed"] for x in e)
        for key in ["calcium", "stroke"]:
            for f in q["flies"]:
                x = [v[key] for v in t if v["fly"] == f["fly"]]
                assert len(x) == f["count"]
                close(f[key], fmean(x))
            close(q[key], fmean(c[key] for c in q["flies"]))
        text.append(
            f"| {q['speed']:+g} | {q['n']} | {q['kept']} / {q['total']} | {q['calcium']:+.3f} | {q['stroke']:+.3f} |"
        )
    text += [
        "",
        "上下两端的神经反应很不对称。向下运动激发较强、向上运动抑制较弱。这里按作者发布的脚本取样复算均值。没有另算论文置信区间。各速度的入组个体数不同，不能把曲线看成同一只果蝇的精确响应。",
    ]
    return text


def anatomy():
    b = read(p / "altitude-inputs.json")
    g = read(base / "sustained/coupling.json")
    assert b["dataset"] == "10.22002/j5ncb-76c22"
    ids = lambda key: [g["cells"][str(i)] for i in g["groups"][key]]
    assert sorted(x[0] for x in ids("plp")) == [38342, 562992]
    assert all(t[3:] == [-1, 2] for t in ids("plp"))
    assert all(t[1] == "DNa10" and t[3:] == [1, 1] for t in ids("vertical"))
    obs = Counter()
    for k, w in g["edges"].items():
        a, c = k.split(">")
        left = ids(a)
        right = ids(c)
        assert len(w) % 3 == 0
        for j, i, n in zip(w[::3], w[1::3], w[2::3], strict=True):
            assert i >= 0 and j >= 0 and n > 0
            obs[left[i][1], right[j][1]] += n
    plp = b["official"]["FAFB"]
    assert all(
        t["pre_NT"] == "gaba" for t in plp["examples"] if t["pre_cell_type"] == "PLP213"
    )
    female = sum(
        int(t["weight"]) for t in plp["examples"] if t["pre_cell_type"] == "PLP213"
    )
    assert female == 807 and obs["PLP213", "DNa10"] == 1043
    assert obs["LPLC4", "PLP213"] == 1989
    assert len(ids("middle")) == 230
    v = Counter()
    for t in b["official"]["MANC"]["examples"]:
        v[t["type_post"]] += int(t["weight"])
    text = [
        "",
        "## 解剖核对",
        "",
        "[作者的 FAFB 与 MANC 数据](altitude-inputs.json)及[雄性全中枢提取表](../../sustained/coupling.json)分别列出。脑和腹神经索来自不同标本，这些连接不相加。",
        "",
        "| 投射 | 论文数据中的触点数 | 本地雄性重建 |",
        "|---|---:|---:|",
        f"| PLP213 至 DNa10 | {female} | {obs['PLP213','DNa10']} |",
    ]
    for k in ["b3 MN", "i1 MN", "i2 MN"]:
        assert v[k] and obs["DNa10", k]
        text.append(f"| DNa10 至 {k} | {v[k]} | {obs['DNa10',k]} |")
    e = g["edges"]
    text += [
        "",
        f"两枚雄性 PLP213 的共识递质均为 GABA。LPLC4 直接到它们有 {obs['LPLC4','PLP213']:,} 个接触。所测 22 枚候选启动下行到它们直接接触为 {sum(e['takeoff>plp'][2::3])}。已有升力群和 DNp31 的直接接触各为 {sum(e['lift>plp'][2::3])}、{sum(e['boost>plp'][2::3])}。",
        "",
        f"把现有启动、升力、DNp31 与抬翼四组放在一起，允许经过一个脑内中继时，得到 {len(ids('middle'))} 枚中继，到 PLP213 的接触合计 {sum(e['middle>plp'][2::3]):,}。这些中继保留正负两种连接。论文讨论把 PLP213 列为抑制 DNa10 的候选。标本的连接和递质支持做干预，无法单独证明起飞时存在这条功能指令。",
    ]
    return text


if __name__ == "__main__":
    doc = measurements() + anatomy()
    save(p / "measured.md", "\n".join(doc) + "\n")
    print(
        "Verified all fly means, original ablation contrasts, FAFB and MANC projections"
    )
