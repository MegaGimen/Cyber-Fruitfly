"""Cross-check the stored reproductive experiments against physical inventories and wiring."""
from pathlib import Path
import sys, json, math

repo = Path(__file__).resolve().parents[1]
root = repo / "results/reproduction"


def load(folder, name):
    return json.loads((folder / (name + ".json")).read_text())


def read(name):
    return load(root, name)


def links(db):
    t = {}
    for k, a in db["edges"].items():
        u, v = k.split(">")
        assert len(a) % 3 == 0
        w = 0
        for j, i, c in zip(a[::3], a[1::3], a[2::3]):
            assert 0 <= i < len(db["groups"][u]) and 0 <= j < len(db["groups"][v])
            assert c and isinstance(c, int)
            w += abs(c)
        t[k] = len(a) // 3, w
    return t


def text():
    r = read("bench")
    old = read("mating-dev-aggregate")
    b, m, s = [load(repo / "reproduction", x) for x in ("banc", "male", "abdominal")]
    bw, mw, sw = map(links, [b, m, s])
    assert b["nmeta"] == 188508 and b["nrows"] == 13620865 and b["incident"] == 65103
    assert all(isinstance(v, str) and len(v) == 18 for v in b["cells"])
    assert set(b["groups"]["cmu"]) == {"720575941518199955", "720575941573488392"}
    assert bw["oviDN>cmu"] == (0, 0) and bw["interneuron>cmu"] == (178, 1011)
    assert bw["spsn>sag"] == (12, 169) and bw["oviDN>interneuron"] == (362, 2565)
    assert len(b["groups"]["interneuron"]) == 129
    assert (
        {i for i in b["edges"]["oviDN>interneuron"][::3]}
        == set(range(129))
        == set(b["edges"]["interneuron>cmu"][1::3])
    )
    assert sw["crz>crz"] == (12, 1206) and sw["cdn>motor"] == (106, 1851)
    assert [s["nodes"][str(i)][3] for i in s["groups"]["crz"]] == ["acetylcholine"] * 4
    assert [s["nodes"][str(i)][3] for i in s["groups"]["cdn"]] == ["gaba"] * 7
    assert (
        int(s["matchedMaleCNS"]["11828"][0]) == 908554
        and s["matchedMaleCNS"]["11828"][4] == "gaba"
    )
    assert mw["lc16>pmpd"] == (0, 0) and mw["lc16>lcRelay"] == (223, 1068)
    assert sorted(m["cells"][str(i)][0] for i in m["groups"]["engage"]) == [
        10090,
        10104,
    ]
    assert old["leak"] == 0 and old["tract"]["spermReceived"] == 4000
    assert (
        old["tract"]["free"]
        + old["tract"]["stored"]
        + old["tract"]["lost"]
        + old["tract"]["used"]
        == 4000
    )
    lines = [
        "# 生殖道守恒与神经回路干预",
        "",
        "[自由运动的求偶与接受](courtship.md)和[局部松开反射](release.md)单列。以下结果来自[固定输入的独立试验](bench.json)。控制信号只在台架试验中钳制。自由个体的实验按[事前计划](../../reproduction/PROTOCOL.md)分开。这里只检验机制能否工作和切断后会改变什么。不能将这些次数算入自由求偶或完整生殖的成功率。",
        "",
        "## 接触计数",
        "",
        "| 标本 | 投射 | 非零边 | 接触数 |",
        "|---|---|---:|---:|",
    ]
    for label, table, keys in [
        (
            "MaleCNS",
            mw,
            [
                "pc>engage",
                "an>engage",
                "engage>motor",
                "engage>relay",
                "relay>motor",
                "ppm>lc16",
                "lc16>lcRelay",
                "lcRelay>pmpd",
                "pmpd>pcAll",
            ],
        ),
        ("MANC", sw, ["crz>crz", "crz>duct", "crz>cdn", "drive>cdn", "cdn>motor"]),
        (
            "BANC",
            bw,
            [
                "spsn>sag",
                "sag>pC1",
                "pC1>oviIN",
                "oviIN>oviEN",
                "oviEN>oviDN",
                "oviIN>oviDN",
                "oviDN>cmu",
                "oviDN>interneuron",
                "interneuron>cmu",
                "bristle>cmu",
                "ppk>cmu",
            ],
        ),
    ]:
        for k in keys:
            count, w = table[k]
            lines.append(f"| {label} | `{k}` | {count} | {w:,} |")
    lines += [
        "",
        "三个标本分别使用自己的 ID 与突触表。雄性 engage 指两枚 aSP22。MANC 的 duct 是接受四个 Crz 输入、经双侧腹神经干离开的全部 23 个效应神经元，不能从编号直接确定为输精肌或血清素细胞。BANC 的 129 个中继限于连接 oviDN 和 CMU 的腹神经索内部细胞。[器官、映射和有效增益说明](../../essay.md#932-繁殖实验用了哪几个标本)。",
        "",
        "## 两条时间尺度",
        "",
        "输入为单位压力，时长 1,800 秒，步长 0.05 秒。Crz 过半指四个候选细胞综合响应首次超过 0.5，解除读数指运动端抑制经计算后超过 0.3。这两列是观测阈值，运行时不启动或停止材料。维持压力的组即使出现解除信号也不分开。数值为秒，横线表示没有发生。",
        "",
        "| 条件 | Crz 过半 | 首个精子 | 移出总数 | 解除读数 |",
        "|---|---:|---:|---:|---:|",
    ]

    def time(x):
        return "—" if x is None else f"{x:.2f}"

    by = {z["mode"]: z for z in r["assays"]}
    assert len(by) == 20 and len(r["release"]) == 12 and len(r["sites"]) == 36
    for arm, z in by.items():
        assert z["after"] == 0 and 0 <= z["total"] <= 4000 and 0 <= z["stored"] <= 1000
        lines.append(
            f"| {arm} | {time(z['signal'])} | {time(z['first'])} | {z['total']} | {time(z['unlocked'])} |"
        )
    assert (
        by["early"]["total"] == 0
        and 0 < by["partial"]["total"] < 4000
        and by["intact"]["total"] == 4000
    )
    assert all(
        not by[k]["total"] for k in ["ssft", "cAMP", "vCrz", "duct", "ductProjection"]
    )
    assert all(by[k]["unlocked"] == None for k in ["CDN", "highCDN", "vCrz", "homolog"])
    ref = r["reference"]
    lines += [
        "",
        f"early 在第 240 秒去除压力，partial 在第 490 秒去除。后者共有 {by['partial']['total']} 个精子进入受体，之后增量为零。完整组缩至 0.01 秒步长后，首次通过为 {ref['first']:.2f} 秒，解除信号为 {ref['unlocked']:.2f} 秒。额外输入均持续 5 秒，第 10 分钟施加时 CDN 峰为 {by['challenge10']['pulse']:.3f}，第 15 分钟施加时为 {by['challenge15']['pulse']:.3f}。后者提前出现解除信号。只替换为可一对一匹配的 MaleCNS 投射时，30 分钟没有出现解除读数。",
        "",
        "早期[双体开发记录](mating-dev-aggregate.json)仅用了旧的标量腹部动力学。雄蝇减少 4,000 个精子，23 分钟时受体游离 2,987、储存 626、损失 387。初次结合持续约 14.66 分钟，早于参考量级。这个结果只用于定位问题。",
        "",
        "## 卵成熟、排卵和受精",
        "",
        "单枚第 2 期卵室从初始进度零开始。固定营养的器官试验在第 86 小时完成成熟，停止成熟或无可用蛋白均未完成。独立测试已有 3 枚成熟卵的个体，保持 2 小时，没有提供接触面。不会自动把卵排到体外。",
        "",
        "| 输入或阻断 | 首次排卵 s | 终点储精 | 已用于受精 | 终点子宫 |",
        "|---|---:|---:|---:|---|",
    ]
    assert [x["hours"] for x in r["growth"]] == [86, None, None]
    for z in r["release"]:
        t = z["egg"]
        state = "空" if not t else "受精卵" if t["fertilized"] else "未受精卵"
        assert z["stored"] + z["used"] + z["lost"] + z["free"] == (
            0 if z["key"] in ("virgin", "noSperm") else 4000
        )
        lines.append(
            f"| {z['key']} | {time(z['ovulation'])} | {z['stored']} | {z['used']} | {state} |"
        )
    lines += [
        "",
        "## 运动输出对照",
        "",
        "固定营养并预先运行器官到子宫内有卵且扩张。之后观察 18 秒，身体在底物上静止。已交配输入含一剂精液和 4,000 个精子。读数为从这段观察起点到实际落卵的秒数。纯软面和含糖软面在这里分别呈现，不是自由双选。",
        "",
        "| 条件 | 未交配 | 有储精 | 未交配 CMU 峰 | 有储精 CMU 峰 |",
        "|---|---:|---:|---:|---:|",
    ]
    s = {(v["mode"], v["mated"]): v for v in r["sites"]}

    def lat(a):
        if not a["ejected"]:
            return "保留"
        assert a["ejected"]["fertilized"] == a["mated"] and a["ejected"][
            "spermUsed"
        ] == int(a["mated"])
        return time(a["ejected"]["depositedAt"] - a["initial"])

    for mode in dict.fromkeys(x["mode"] for x in r["sites"]):
        a, b = s[mode, False], s[mode, True]
        lines.append(
            f"| {mode} | {lat(a)} | {lat(b)} | {a['peak']:.3f} | {b['peak']:.3f} |"
        )
    for k in ["CMU", "relay", "oviDN", "oviEN", "premotorBridge", "rigid", "air"]:
        assert all(s[k, v]["retained"] for v in [False, True])
    assert not s["intact", False]["retained"] and not s["intact", True]["retained"]
    lines += [
        "",
        "仅去掉 oviDN 到 CMU 中继的一段，已有储精组仍完成落卵。仅去掉末端刚毛传入也未完全阻断。关掉 CMU 或全部选定中继时才看到两个组都保留卵。ntOnly 丢弃未能仅靠快递质信息确定符号的调质输入，不能独立完成。这些反例不能通过只显示落卵动画看出。",
        "",
        "复核使用 `node reproduction/bench.mjs --check` 重新计算所有钳制试验，`python3 tools/tract_report.py --check` 逐条核对表格和守恒。",
    ]
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    data = text()
    out = root / "README.md"
    if "--check" in sys.argv:
        assert data == out.read_text()
    else:
        out.write_text(data)
