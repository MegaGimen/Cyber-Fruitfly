"""Trace first disagreements, locate contacts and distinguish changed control baselines."""
from pathlib import Path
from statistics import median
import json, math, sys
from collections import Counter

root = Path(__file__).resolve().parents[1]
folder = root / "results/unified/perception"


def read(k):
    return json.loads((folder / (k + ".json")).read_text())


def table(cells):
    return "| " + " | ".join(map(str, cells)) + " |"


def region(label):
    return label.replace(">", " → ")


def publish(path, lines):
    s = "\n".join(lines) + "\n"
    w = 0
    for t in lines:
        if not t.startswith("|"):
            w = 0
            continue
        if w:
            assert t.count("|") == w, t
        w = t.count("|")
    dest = folder / path
    if "--check" in sys.argv:
        assert dest.read_text() == s
    else:
        dest.write_text(s)


def short():
    t = read("timing")
    cols = read("links")
    site = read("sites")
    cable = read("cable")
    q = {v["id"]: v for v in cols}
    assert t["mismatch"] == t["unresolved"] == []
    assert len(cols) == len(q) == 24
    assert t["stop"] == 1220 and all(v["ms"] == t["stop"] for v in cols)
    assert {**q["restore"], "id": "intact"} == q["intact"]
    changes = {v["idx"]: v for v in t["changes"]}
    byBody = Counter(r["body"] for r in changes.values())
    assert len(byBody) == 341
    assert {k: n for k, n in byBody.items() if n > 1} == {10473: 2, 523591: 2}
    assert all(
        r["type"] == "il3LN6" and r["idx"] >= 165122
        for r in changes.values()
        if byBody[r["body"]] > 1
    )
    assert len(changes) == len(t["changes"]) and all(r["fromIr"] for r in t["changes"])
    labels = ["off", "cover", "full"]
    for a in cols:
        assert a["local"]["va"] is None
        assert a["off"]["digest"] == a["cover"]["digest"]
        if a["whole"]["va"] is None:
            assert a["off"]["digest"] == a["full"]["digest"]
    pre = q["intact"]
    assert all(s["motor"] == pre[s["condition"]]["before"] for s in t["summary"])
    n = pre["off"]["count"]["VA1v_adPN"]
    assert (n, pre["full"]["count"]["VA1v_adPN"]) == (58, 56)
    g = "WG1>AN05B102d"
    assert q[g]["off"]["digest"] == pre["off"]["digest"]
    assert q[g]["full"]["digest"] == pre["off"]["digest"]
    count = q[g]["cut"]
    rows = [z for z in t["changes"] if not z["receptor"]]
    assert len(rows) + 106 == len(changes) and all(a["naturalSign"] for a in rows)
    lines = [
        "# 翅缘刺激之后，哪些脉冲先变",
        "",
        "[干预方案](../../../perception/TRACE.md) · [两次全图时序](timing.json) · [72 次断路和恢复](links.json) · [接触位置](sites.json) · [电缆近似](cable.json) · [相遇条件](../central/CONTACT.md)",
        "",
        "接触 C 中三只果蝇都可以运动。仅第一只雄蝇接受指定突触阻断。三档输入为关闭新增受器、按实际覆盖面积采样，以及接触部位全部受器接受刺激。后两者满覆盖的参考值都是 60 Hz。整部位刺激是上界，不是一般相遇时的实测强度。所有处理使用同一个初始位置和朝向，不能把它们当作 72 个独立起点。",
        "",
        "## 时间顺序",
        "",
        f"前 1.22 秒，关闭与整部位条件的雄蝇分别发出 {t['summary'][0]['all']:,} 和 {t['summary'][1]['all']:,} 个脉冲。{len(changes)} 个出现时序差异的计算单元对应 {len(byBody)} 颗神经元。两颗 il3LN6 各有左右两个独立积分的分支。按计算单元计，包含 {len(changes)-len(rows)} 个感受器与 {len(rows)} 个其它单元。后者的第一次差异均有及时到达且方向一致的上游变化。这只能说明在所用模型内传递顺序可行。",
        "",
        "以三颗最早出现时间变化的 VA1v_adPN 为终点，列出逐次选择最大电位差的路线。每行以同一颗中继实际接收和发出的连接为准。时间刻度是 0.1 ms。传入数是这对细胞间的解剖接触数。相同的上游会出现在多行。",
        "",
        "| 终点 | 网络类型及细胞编号 | 首个差异 ms | 上一颗的接触数 | 关闭时总发放 | 整部位总发放 |",
        "|---:|---|---:|---:|---:|---:|",
    ]
    pairindex = {(r["pre"], r["post"]): r for r in site["contact"]}
    for v in t["ways"]:
        path = v["major"]
        for j, a in enumerate(path):
            who = changes[a["index"]]
            assert who["body"] == a["body"]
            assert who["first"] == a["tick"] and who["type"] == a["type"]
            num = "—"
            if j:
                src = path[j - 1]["body"]
                key = f"{src}>{a['body']}"
                num = a["contact"]["n"]
                assert a["tick"] >= path[j - 1]["tick"] + 18
                assert q[key]["cut"] == [[src, a["body"], num]]
                assert pairindex[src, a["body"]]["n"] == num
            lines.append(
                table(
                    [
                        path[-1]["body"],
                        str(a["type"]) + " " + str(a["body"]),
                        f"{a['tick']/10:.1f}",
                        num,
                        who["off"],
                        who["full"],
                    ]
                )
            )
    firstDiff = pre["whole"]["result"][0]
    lines += [
        "",
        f"最初的脉冲时间差不会立即改变 10 ms 计数。到 {pre['whole']['va'][0]} ms 才观察到 VA1v_adPN 的向量不同。化学输入差 {firstDiff['chem']:.5f}，两次运行的位置仅差 {firstDiff['distance']:.3g} mm，不能解释为可见运动。头 1.21 秒两次的体态和局部化学状态摘要完全一致。",
        "",
        "## 要同时切断对照组",
        "",
        f"阻断 {len(count)} 对 WG1 至 AN05B102d 的传递（{sum(row[2]for row in count):,} 个接触）后，三档所记录的运动和局部信号逐帧一致，且与原关闭组一致。只阻断 816117 到 16466 这一对的 29 个接触仍保留差异。其它一些断路即使令读数重合，也同时改变了关闭组。因此不把所有令差异消失的投射都叫作刺激的必要路径。",
        "",
        "| 断路 | 细胞对 | 接触数 | VA1v 总发放，关闭 / 面积 / 整部位 | 关闭组相对原来的读出 | 整部位首次计数差 ms |",
        "|---|---:|---:|---:|---|---:|",
    ]
    for t0, v in q.items():
        text = {
            "intact": "未干预",
            "restore": "复接",
            "ascendingPair": "两项上行输出",
            "lastThree": "三项末端输入",
        }.get(t0, region(t0))
        comp = "相同" if v["off"]["digest"] == pre["off"]["digest"] else "改变"
        lines.append(
            table(
                [
                    text,
                    len(v["cut"]),
                    sum(r[2] for r in v["cut"]),
                    " / ".join(str(v[k]["count"]["VA1v_adPN"]) for k in labels),
                    comp,
                    v["whole"]["va"][0] if v["whole"]["va"] else "—",
                ]
            )
        )
    lines += [
        "",
        "关闭组比较使用每步的身体位置、朝向、速度、化学和 P1 局部读出、鸣唱活动和两翼运动的完整摘要。总计数相同不保证时序相同。两项上行输出涵盖 AN05B102d 到 DA1_vPN 和 LHAV4a4。三项末端输入涵盖 DA1_vPN、AL-AST1 和 v2LN36 到 VA1v_adPN。",
        "",
        "## 一个细胞不能只看一个电位",
        "",
    ]
    p = pairindex[54258, 12122]
    assert p["n"] == 33 and p["where"] == {"LH(R)": 33}
    path = p["paths"]["orn"]
    assert path[0] == p["n"]
    (target,) = [a for a in cable["neurons"] if a["body"] == 12122]
    (edge,) = [
        a
        for a in target["rows"]
        if a[0] == next(i for i, r in changes.items() if r["body"] == 54258)
    ]
    assert edge[1:3] == [33, 33]
    f = cable["parameters"]
    assert len(cable["neurons"]) == len(site["projections"]) == 23
    original = [z for z in cable["neurons"] if z["type"] == "DA1_lPN"]
    assert len(original) == 13
    traces = [v for z in cable["neurons"] for v in z["rows"]]
    assert all(
        len(v) == 13 and all(d > 0 and math.isfinite(d) for d in v[4:]) for v in traces
    )
    lines += [
        f"LHAV4a4 的 54258 号到 DA1_lPN 的 12122 号共有 {p['n']} 个接触，全部在右侧角。到同一颗投射神经元的最近嗅感输入，沿骨架的中位距离为 {path[1][2]:.2f} µm，直线中位距离为 {path[2][2]:.2f} µm。不能假定它与触角叶的感觉传入具有相同作用。",
        "",
        f"按[投射神经元电缆研究](https://doi.org/10.1523/JNEUROSCI.0764-09.2009)和[投射分区解剖](https://doi.org/10.1016/j.cub.2020.06.042)设置三个测量位置。以每个目标自己的直接嗅感输入作为分母。对 23 颗细胞的 {len(traces):,} 个上游输入对、{sum(v[1] for v in traces):,} 个已纳入全图的接触分别估计传递幅度。下表是估计分支交会点的相对幅度。群体值先在各自侧角区按接触取均值，再对 13 颗目标取中位数。",
        "",
        "| 半径比例 | 频率 Hz | 54258 至 12122 | 13 颗 DA1_lPN 侧角输入 |",
        "|---:|---:|---:|---:|",
    ]
    for k, t0 in enumerate(target["probes"]):
        val = median(z["probes"][k]["regions"]["LH"]["mean"][0] for z in original)
        lines.append(table([t0["radius"], t0["hz"], f"{edge[k+4]:.4f}", f"{val:.4f}"]))
    lines += [
        "",
        "这是无源线性电缆的灵敏度对照。没有得到单颗细胞发放起点的位置、活体树突半径和受体分布。阻抗幅值不能直接当作真实突触权重，也不能由结构上的接触就宣布动作由此产生。",
        "",
        "复算使用 `node perception/signal.mjs --check`、`node perception/links.mjs --check --all`、`python3 tools/perception_sites.py --check` 和 `python3 tools/perception_cable.py --check`。最后用 `python3 tools/perception_trace.py --check` 对表。",
    ]
    publish("TRACE.md", lines)
    print(len(changes), len(pairindex), len(traces), len(cols))


if __name__ == "__main__":
    short()
