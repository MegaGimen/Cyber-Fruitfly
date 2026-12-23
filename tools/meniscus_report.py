"""All volumes, including missed contacts, non-oral intersections and failed transfers."""
from pathlib import Path
import json, math, sys
from collections import Counter
from statistics import mean

root = Path(__file__).resolve().parents[1]
folder = root / "results/unified/meniscus"


def row(*cells):
    return "| " + " | ".join(map(str, cells)) + " |"


def table(*names):
    return [row(*names), row(*["---"] * len(names))]


def read(name):
    return json.loads((folder / (name + ".json")).read_text())


def check(q):
    a = q["account"]["subjects"][0]
    t = q["first"]
    assert q["account"]["maxError"] < 1e-5
    assert abs(q["intake"] - a["swallowed"]) < 1e-7
    assert 0 <= q["intake"] <= a["drawn"] + 1e-7 <= q["params"]["volume"] * 1000 + 1e-6
    assert a["frames"] == 450 and q["ms"] == 4500
    assert a["touch"] == q["n"]["contact"] and a["flow"] == q["n"]["draw"]
    assert a["initial"] == t.get("contact")
    if q["intake"] > 0:
        assert t["contact"] <= t["draw"] <= t["swallow"]
        assert a["first"]["at"] == t["draw"]
        assert abs(a["drawn"] - a["water"] - a["sugar"]) < 1e-6
    if not q["surfaces"]["frames"].get("any"):
        assert abs(q["intake"] - q["surfaces"]["preBody"]) < 1e-6
    return a


def clean(q):
    return not (q["surfaces"]["frames"].get("any", 0) or q["bad"])


def sizes(s):
    r = read("sizes")
    assert len(r) == 18
    s += [
        "# 唇瓣真正接触后，糖和水能否进入消化道",
        "",
        "[模型与验收约定](../../../meniscus/PLAN.md) · [口器神经](../sap/NETWORK.md) · [全体积记录](sizes.json) · [原始释放和计量](../../../meniscus/assay.mjs)",
        "",
        "## 固定位置的体积扫描",
        "",
        "相距 3 mm，头朝液滴，种子 4119，4.5 秒。每种液体内部只改变体积，图中各行共享初态。糖液为 500 mM，水为独立水源，分别保留原先低能量和缺水身体。这里没有增加任何舌头动作。两种液体都不再使用足端水味直接推动运动神经的加项。",
        "",
        "“取”按盘内减少的液量计算。“吞”只计进入消化道的量，两者单位为 nL。重叠列记录非口器实体三角网格进入未变形球体的时间步数，另检查保守的碰撞体。刚毛单独记录。无重叠也不代表已经重建液体润湿和拉力。",
        "",
        *table("体积 µL", "高度 mm", "取糖液", "吞糖液", "糖液重叠", "取水", "吞水", "水滴重叠"),
    ]
    for i in range(9):
        a, b = r[i * 2 : i * 2 + 2]
        assert a["params"]["volume"] == b["params"]["volume"] == (2 + i) / 10
        assert a["h0"] == b["h0"]
        cells = [a["params"]["volume"], f"{a['h0']:.3f}"]
        for k, v in zip(["sugar", "water"], [a, b]):
            assert v["params"]["kind"] == k and v["before"] == [-1, -1]
            assert v["params"]["distance"] == 3 and v["params"]["seed"] == 4119
            z = check(v)
            cells.extend(
                [
                    f"{z['drawn']:.5f}",
                    f"{v['intake']:.5f}",
                    v["surfaces"]["frames"].get("any", 0),
                ]
            )
        s.append(row(*cells))
    a, b, c = r[6], r[7], r[9]
    assert clean(a) and clean(b) and clean(c)
    assert a["intake"] > 0 and c["intake"] > 0 and b["intake"] == 0
    s += [
        "",
        "## 逐步看同一口液体",
        "",
        "时间按毫秒记到该 10 ms 步结束，步内没有分辨先后的两项不能靠时间戳单独断言因果关系。水使用唇瓣 LB3a 的连续活动模型，甜味子图没有放电也能吞水。",
        "",
        *table(
            "液体与体积", "首次触唇", "最后触唇", "首次取入", "首次吞下", "取入步数", "离开后吞下 nL", "最小网格间隙 mm"
        ),
    ]
    for name, q in zip(["0.5 µL 糖", "0.5 µL 水", "0.6 µL 水"], [a, b, c]):
        z = check(q)
        t = q["first"]
        s.append(
            row(
                name,
                t["contact"],
                z["lastContact"],
                t["draw"],
                t.get("swallow", "—"),
                z["flow"],
                f"{z['after']:.5f}",
                f"{min(q['surfaces']['closest'].values()):.4f}",
            )
        )
    s += [
        "",
        f"0.5 µL 糖滴的首个接触前，身体中心离开初始点 {a['initialDistance']:.3f} mm。唇瓣 LB3b/c 在第 {a['first']['LB3b']} ms 首次有脉冲，GNG143、GNG108 和 GNG232 在第 {a['first']['GNG108']} ms，MN9、MN4a/b、MN7 与首次取液都在第 {a['first']['draw']} ms。跟踪的 Fdg 要到第 {a['first']['GNG588']} ms 才第一次有脉冲，足部上行 LgAG2 更晚。这一例不能用来证明前足糖刺激引发了伸吻。",
        "",
        "较小液滴在本次释放下没有触唇。1 µL 糖滴虽有摄入，头部与未变形液面重叠，保留为几何失败。0.5 和 0.6 µL 是从同一次扫描中找出的例子，泛化须看独立初态，不可将例子报作样本成功率。",
    ]


def pump(s):
    d = read("pump")
    s += [
        "",
        "## 咽泵的 0.5 毫秒复算",
        "",
        "[独立记录](pump.json)逐段比对了 0.5 与 0.6 µL 水滴，九千次积分一条记录。沿用现有流体滞回，压缩驱动上穿 0.4 才转为吐出阶段，已有压缩下降到 0.2 以下时退出。这些值是模型假设，尚无证据说明真实泵在相同体积或激活强度切换。",
        "",
        *table("体积 µL", "处理", "口中峰值 nL", "峰值 MN11", "首次压缩 ms", "吞水 nL", "口中残水 nL"),
    ]
    for q in d["entries"]:
        a = q["account"]["subjects"][0]
        assert q["ticks"] == 9000 and q["account"]["maxError"] < 1e-5
        if not q["compressed"]:
            assert a["swallowed"] == 0
        s.append(
            row(
                q["params"]["volume"],
                q["cut"],
                f"{q['peak']['oral']:.5f}",
                f"{q['peak']['mn11']:.6f}",
                q["first"] or "—",
                f"{a['swallowed']:.5f}",
                f"{a['drawn']-a['swallowed']:.5f}",
            )
        )


def halves(s):
    h = read("half")
    assert len(h) == 32
    s += [
        "",
        "## 0.5 微升下的逐项断路",
        "",
        "[完整对照](half.json)。所有条件从同一身体初态重新释放。关掉递质输出仍可记录该细胞本身发放。沉默指禁止指定的甜味子图神经元发放。关掉共同伸吻环节会同时影响糖和水。",
        "",
        *table("处理", "甜味 MN9", "甜味 MN4a/b", "吞糖液 nL", "取水 nL", "吞水 nL"),
    ]
    labels = [
        "原样",
        "断唇瓣糖输出",
        "沉默甜味 MN9",
        "断足糖输出",
        "关 ppk28",
        "沉默甜味 MN4a/b",
        "沉默甜味 MN7",
        "断 Fdg 输出",
        "断 GNG232 输出",
        "断 GNG241 输出",
        "断 Roundup 到 MN9",
        "不加营养增益",
        "平面液盘",
        "离散受器电流",
        "关共同 MN9",
        "复接",
    ]
    for k, label in enumerate(labels):
        a, b = h[k], h[k + len(labels)]
        assert a["arm"] == b["arm"]
        u, v = a["q"], b["q"]
        assert u["params"]["kind"] == "sugar" and v["params"]["kind"] == "water"
        check(u)
        wet = check(v)
        s.append(
            row(
                label,
                u["n"]["MN9"],
                u["n"]["MN4a"] + u["n"]["MN4b"],
                f"{u['intake']:.5f}",
                f"{wet['drawn']:.5f}",
                f"{v['intake']:.5f}",
            )
        )
    assert h[0]["q"] == h[15]["q"] and h[16]["q"] == h[31]["q"]


def general(s, k):
    v = read(k)
    assert len(v) == {"approach": 64, "fresh": 48, "offsets": 48}[k]
    for x in v:
        check(x)
    tag = {
        "approach": "四个原始种子与四个释放距离",
        "fresh": "另外 24 个起点与朝向",
        "offsets": "新的 12 个位置与两个体积",
    }[k]
    s += [
        "",
        "## " + tag,
        "",
        f"[全部记录]({k}.json)。距离不同的同一个体和不同体积共享种子，按条件分别统计。阳性净空要求真实吞入且全程没有非口器实体网格或简化头胸碰撞体与球形液面的重叠。",
        "",
        *table(
            "种类",
            "距滴心 mm",
            "体积 µL",
            "总数",
            "起点触唇",
            "任意触唇",
            "实际抽取",
            "实吞",
            "实吞且净空",
            "平均吞量 nL",
        ),
    ]
    for kind, dist, vol in sorted(
        {
            (q["params"]["kind"], q["params"]["distance"], q["params"]["volume"])
            for q in v
        }
    ):
        sub = [
            a
            for a in v
            if [a["params"][p] for p in ("kind", "distance", "volume")]
            == [kind, dist, vol]
        ]
        s.append(
            row(
                "糖" if kind == "sugar" else "水",
                dist,
                vol,
                len(sub),
                sum(any(t >= 0 for t in z["before"]) for z in sub),
                sum("contact" in z["first"] for z in sub),
                sum("draw" in z["first"] for z in sub),
                sum(z["intake"] > 0 for z in sub),
                sum(z["intake"] > 0 and clean(z) for z in sub),
                f"{mean(z['intake'] for z in sub):.5f}",
            )
        )


def main():
    s = []
    sizes(s)
    if (folder / "pump.json").exists():
        pump(s)
    if (folder / "half.json").exists():
        halves(s)
    for k in ("approach", "fresh", "offsets"):
        if (folder / (k + ".json")).exists():
            general(s, k)
    s += [
        "",
        "使用 `node meniscus/check.mjs`、`node meniscus/trial.mjs --sizes --check --all` 和 `python3 tools/meniscus_report.py --check` 复核体积与数字。",
    ]
    x = "\n".join(s) + "\n"
    p = folder / "README.md"
    if "--check" in sys.argv:
        assert x == p.read_text()
    else:
        p.write_text(x)
    print("meniscus", len(x))


if __name__ == "__main__":
    main()
