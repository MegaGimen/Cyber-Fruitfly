"""Identify by morphology, then independently evaluate actual presynaptic events and lesions."""
from pathlib import Path
import json, sys
from statistics import median
from collections import Counter

repo = Path(__file__).resolve().parents[1]
base = repo / "results/unified/palate"


def get(name):
    return json.loads((base / (name + ".json")).read_text())


def line(*row):
    return "| " + " | ".join(map(str, row)) + " |"


def txt(rows):
    n = None
    for x in rows:
        if not x.startswith("|"):
            n = None
        else:
            if n:
                assert n == x.count("|")
            n = x.count("|")
    return "\n".join(rows) + "\n"


def morphology():
    m = get("matches")
    refs = {
        "sync": "GNG159",
        "sink": "DNg61",
        "bract": "DNge173",
        "roundup": "GNG108",
        "foxglove": "GNG458",
        "bluebell": "DNg60",
        "rattle": "GNG132",
        "G2N-1": "GNG232",
    }
    assert m["panel"] == m["evaluated"] == 2508 and m["types"] == 943
    lines = [
        "# 哪些连接和哪些放电支持前足伸吻",
        "",
        "[实验约定](../../../palate/PLAN.md) · [静态解剖](wiring.json) · [形态](matches.json) · [起始感觉电流](SENSE.md) · [独立全脑阳性对照](REFERENCE.md)",
        "",
        "## 不用突触强度识别细胞",
        "",
        "把 [Sterne 等图 3](https://elifesciences.org/articles/71679)的 8 种公开三维形态与同一坐标系的 2,508 颗候选细胞比较。只取类型名以 GNG 或 DNg 开头的 943 类，按类型内的双向形态覆盖调和平均值的中位数排名。允许标准左右镜像。另将深度坐标倒置，保留与正常方向相同的计算。下表列预先指定的候选。",
        "",
        line("标本名", "候选", "排名 4 / 8 / 12 µm", "8 µm 第一", "候选分数", "反转后排名"),
        line(*["---"] * 6),
    ]
    for k, id in refs.items():

        def find(j, d):
            return next(a for a in m["orders"][j][str(d)]["types"] if a[0] == id)

        primary = find(k, 8)
        lines.append(
            line(
                k,
                id,
                " / ".join(str(find(k, d)[1]) for d in (4, 8, 12)),
                m["orders"][k]["8"]["types"][0][0],
                f"{primary[2]:.3f}",
                find(k + "_z", 8)[1],
            )
        )
    lines += [
        "",
        "SS31372 的两份公开资料在标记类别上存在冲突。以骨架文件区分，sync 对应 GNG159 的解释在三档容差都排名第一，也有 [Tastekin 等图 7A](https://doi.org/10.1016/j.cell.2026.08.016)所示上、下游的组合。sink 在 8 µm 最接近 DNge055。只凭名称把它对应给 DNg61 没有足够支持。G2N-1 在三档都以 GNG241 最接近，原候选 GNG232 均排第二。形状相似没有解决跨标本、跨性别的一一身份。",
    ]
    return lines


def events(lines):
    s = get("ancestry")
    assert len(s) == 8
    lines += [
        "",
        "## 从运动电位逐次追到前足",
        "",
        "[完整脉冲来源](ancestry.json) · [两种输入的越阈电位](threshold.json) · [500 ms 断路和尾窗](causal.json)",
        "",
        "本节仅在隔离的感觉输入下检验神经传递。使用 [Ling 等](https://doi.org/10.1523/jneurosci.0649-14.2014)的发放频率，规则事件仅施加在雄性标本对应的受器候选。采用类似全脑阳性对照的强脉冲触发。移除项目额外的输入负荷缩放和传递耗竭，使用原有的符号和接触数。在保留这两项的原始 236 个条件中，MN9 没有放电。两种模型的结果分开解释。",
        "",
        "在单独上行输入下，每份时序都能在第一次 10331 号 MN9 越阈时，根据实际到达的脉冲和不应期重新计算阈值。按每个突触前细胞的贡献求和，把最大正项中最大的一次事件继续向前追。保留所有正项的完整祖先、负贡献和合并输入组在相同时刻的电位。",
        "",
        line("序号", "初次越阈 ms", "参与的事件", "到达受器的事件", "合并刺激后最早不同的事件"),
        line(*["---"] * 5),
    ]
    for i, q in enumerate(s):
        assert q["seed"] == i
        path = q["chain"]
        assert [r[0] for r in path] == [10331, 26764, 12935, 12617, 17282, 24850, 92929]
        assert all(a[2] > b[2] + 18 for a, b in zip(path, path[1:]))
        keys = set()
        roots = 0
        for r in q["rows"]:
            if "stimulus" in r:
                roots += 1
                assert r["node"][2] == "LgAG2" and r["stimulus"] == r["t"] - 1
            else:
                assert r["previous"] <= 7.0002 and r["initial"] >= 6.9998
                assert (
                    abs(sum(v["contribution"] for v in r["parents"]) - r["initial"])
                    < 1e-5
                )
                for p in r["parents"]:
                    if p["sign"] > 0:
                        assert all((p["node"][0], t) in keys for t in p["spikes"])
            keys.add((r["node"][0], r["t"]))
        assert roots == q["roots"] and len(keys) == len(q["rows"])
        change = next(r for r in q["rows"] if not r["peer"])
        lines.append(
            line(
                i,
                q["last"] / 10,
                len(keys),
                roots,
                change["node"][2] + f" 于 {change['t']/10:.1f} ms",
            )
        )
    lines += [
        "",
        "最大正项依次来自 LgAG2 92929、GNG353 24850、GNG468 17282、GNG588 12617、GNG143 12935、GNG108 26764，最终到 MN9 10331。六对原始接触数是 51、115、170、153、185 和 348。这个排序忽略了较小的共同贡献。下表还单独切断了通向同一 GNG353 的其余同型受器，检验是否只有第一颗在起作用。",
        "",
    ]


def cuts(lines):
    left = get("ablation_initial")
    right = get("ablation_new")
    assert len(left) == len(right) == 256
    assert not set(r["spec"]["seed"] for r in left) & set(
        r["spec"]["seed"] for r in right
    )
    labels = [
        "完整",
        "LgAG2 到 GNG353",
        "GNG353 到 GNG468",
        "GNG468 到 GNG588",
        "GNG588 到 GNG143",
        "GNG143 到 GNG108",
        "GNG108 到 MN9",
        "其余 LgAG2 到同一 GNG353",
        "两类型间全部",
        "DNg103 到 GNG468",
        "DNg103 到 GNG588",
        "GNG534 到 GNG143",
        "AN27X021 到 GNG353",
        "DNg103 的前述两组",
        "上述四组抑制输入",
        "复接",
    ]
    lines += [
        "## 固定 350 ms 断开末端",
        "",
        "[探索时序](ablation_initial.json) · [新的受器时序](ablation_new.json)",
        "",
        "每格是 8 份输入里指定的 10331 号 MN9 至少放电一次的份数。上行只给 LgAG2，合并另给 LgLG4。每次修改限于列出的连接，其他投射、背景连接和外部时序相同。350 ms 覆盖探索时序的首发范围，在新组中预先固定。最后一列是 32 种输入中全图脉冲总数的最大值，用于揭示异常扩散。",
        "",
        line("处理", "接触数", "探索上行", "探索合并", "新上行", "新合并", "最大脉冲数"),
        line(*["---"] * 7),
    ]
    for block, key in enumerate(labels):
        z = block * 16
        signs = left[z]["spec"]["signs"]
        counts = []
        for part in [left, right]:
            for j in (0, 1):
                v = part[z + j : z + 16 : 2]
                for q, c in zip(v, part[j:16:2]):
                    assert (
                        q["spec"]["signs"] == signs
                        and q["spec"]["seed"] == c["spec"]["seed"]
                    )
                    assert (
                        q["hash"] == c["hash"]
                        and q["spec"]["skin"] == ["up", "both"][j]
                    )
                    if key == "复接":
                        assert q["digest"] == c["digest"]
                counts.append(sum(q["stats"]["MN9"][1] > 0 for q in v))
        if 1 <= block <= 6:
            assert counts == [0] * 4
        if block in (0, 15):
            assert counts == [8, 0, 7, 2]
        if block == 14:
            assert counts == [8, 8, 8, 7]
        lines.append(
            line(
                key,
                sum(p[2] for p in signs),
                *counts,
                f"{max(q['n']for q in left[z:z+16]+right[z:z+16]):,}",
            )
        )
    c = get("causal")
    intact, cut = next(v for v in c if v["name"] == "intact"), next(
        v for v in c if v["name"] == "Roundup>MN9"
    )
    assert intact["results"] == c[-1]["results"]
    main = intact["results"][0]["up"]
    bad = cut["results"][0]["up"]
    spread = intact["results"][7]["both"]
    lines += [
        "",
        "单独上行刺激下，发现组 8/8、新时序 7/8 有响应，六段中任一段中断都消去这些响应。只保留上述主路径第一颗受器通向 GNG353 时也没有响应，说明其它受器的共同输入有作用。四组抑制同时移除后，合并刺激的响应数增加，但单独上行组也改变，不能据此说发现单一的行为开关。",
        "",
        f"把时间拉长到 500 ms 加 300 ms 尾窗，并阻断左右 Roundup 到左右 MN9 的四对终末后，探查组 0 的上行条件由 {main['counts']['MN9']} 次变成 {bad['counts']['MN9']} 次。全图脉冲由 {main['all']:,} 次增到 {bad['all']:,} 次，撤去刺激后的最后 100 ms 仍有 {bad['tail']:,} 次。第 7 组完整合并刺激时尾窗也有 {spread['tail']:,} 次。早期断路不能排除晚期异常。此条件未用作观察室的运动控制器，也未证实果蝇在活体里用同一序列伸吻。",
        "",
        "## 复算",
        "",
        "按[原始刺激说明](REFERENCE.md)准备数据后，逐项运行 `python3 tools/palate_shapes.py --check`、`node palate/causal.mjs --check`、`node palate/ancestry.mjs --check`、`node palate/segments.mjs --check --all` 和 `node palate/segments.mjs --new --check --all`。用 `python3 tools/palate_report.py --check` 复核标识、事件祖先、配对、复接和本表。",
    ]


def main():
    lines = morphology()
    events(lines)
    cuts(lines)
    f = base / "PATH.md"
    s = txt(lines)
    if "--check" in sys.argv:
        assert f.read_text() == s
    else:
        f.write_text(s)
    print("2508 morphologies, 8 event ancestries and 512 perturbations")


if __name__ == "__main__":
    main()
