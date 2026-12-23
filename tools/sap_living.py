"""Compare paired positions using all releases. No result is used by the chamber."""
import json
from statistics import mean
from exchange_report import root, checked, table, row

dst = root / "results/unified/sap"


def raw(name):
    return json.loads((dst / (name + ".json")).read_text())


def body(s):
    records = raw("body")
    assert len(records) == 112
    arms = {
        "previous": "先前连续模型",
        "observe": "同步记录，连续模型驱动",
        "current": "受器电流",
        "events": "受器事件",
        "links": "去掉 GNG143 到 GNG108",
        "upper": "去掉 LgAG2 输出",
        "restore": "完整复接",
    }
    s += [
        "# 足部和唇瓣谁先接到平盘食物",
        "",
        "[感受器参数](INSULIN.md) · [局部连接图](NETWORK.md) · [同一身体 112 场](body.json) · [四段原始触觉重放](pads.json) · [几何对照](feet.json) · [另测有高度的液滴](../meniscus/README.md)",
        "",
        "## 平盘，4.5 秒自由活动",
        "",
        "果汁、纯水、墙后果实和低储备独居四种布置各有四个起点。两种神经输入都只在前足或唇瓣实际碰到糖时生效。水采用前一版连续模型。每组 16 场。计数为出现过的场数，体积是该组 16 场的合计。",
        "",
        *table("驱动", "足端糖", "唇瓣糖", "甜味图 MN9", "吃到", "食物 nL", "喝到", "水 nL"),
    ]

    def positive(q, k):
        return sum(x[k] > 0 for x in q)

    for name, title in arms.items():
        group = [t for t in records if t["spec"]["arm"] == name]
        assert len(group) == 16 and all(x["ms"] == 4500 for x in group)
        missing = name == "previous"
        s.append(
            row(
                title,
                *(
                    ["—"] * 3
                    if missing
                    else [
                        positive(group, "leg"),
                        positive(group, "lab"),
                        sum(x["sum"]["MN9"] > 0 for x in group),
                    ]
                ),
                positive(group, "food"),
                f"{sum(x['food'] for x in group):.5f}",
                positive(group, "drink"),
                f"{sum(x['drink']for x in group):.5f}",
            )
        )
    s += [
        "",
        "不接管身体时，记录器只读到原先伸吻后获得的触唇信号，不能据此认为前足会自主发起相同动作。启用神经驱动后，下表把早期中继发放与吞咽分开。GNG588 是 Fdg 的同型候选。所有体积为 nL，时间为毫秒。",
        "",
        *table(
            "起点",
            "场景",
            "原摄入食物",
            "新摄入食物",
            "新饮水",
            "首次足端尝糖",
            "LgAG2",
            "GNG353",
            "GNG468",
            "GNG588",
            "MN9",
        ),
    ]
    for x in records:
        tag = x["spec"]
        if tag["arm"] != "current":
            continue
        by = {
            t["spec"]["arm"]: t
            for t in records
            if all(t["spec"][k] == tag[k] for k in ("seed", "id"))
        }
        assert len(by) == len(arms)
        assert by["observe"]["digest"] == by["previous"]["digest"]
        assert {k: v for k, v in by["restore"].items() if k != "spec"} == {
            k: v for k, v in x.items() if k != "spec"
        }
        if tag["id"] == "pool":
            assert len({v["digest"] for v in by.values()}) == 1
        s.append(
            row(
                tag["seed"],
                tag["id"],
                f"{by['previous']['food']:.4f}",
                f"{x['food']:.4f}",
                f"{x['drink']:.4f}",
                x["time"].get("leg", "—"),
                *[x["sum"][k] for k in ("LgAG2", "GNG353", "GNG468", "GNG588", "MN9")],
            )
        )
    t = [x for x in records if x["spec"]["arm"] == "current"]
    assert sum(x["leg"] > 0 for x in t) == 12 and not any(
        x["lab"] or x["food"] or x["sum"]["MN9"] for x in t
    )
    s += [
        "",
        "结论限于这 4.5 秒。足端有糖的十二个起点都没有靠此回路令唇瓣接触平盘。纯水四个起点在七种条件下的轨迹和吞咽摘要都保持一致。液滴改变了接触几何，不能当作上述平盘问题已经解决的证据。",
    ]


def replay(s):
    a = raw("pads")
    assert len(a) == 4
    controls = {
        "intact": "原信号",
        "events": "事件时钟",
        "noReturn": "感器无返回输入",
        "eventsOutside": "事件，无返回",
        "up": "只用上行群",
        "upEvents": "上行事件",
        "upOutside": "上行，无返回",
        "upOutsideEvents": "上行事件，无返回",
        "quiet": "无刺激",
        "pair": "全足持续刺激",
        "upPair": "持续，上行",
        "noReturnPair": "持续，无返回",
        "allInhibit": "四段候选抑制切断",
        "ganglionReturn": "去掉 DNg103 返回",
        "distal": "第 4 跗节也给第 5 跗节",
        "distalPair": "扩展接触，仅上行",
        "restore": "复接",
    }
    for r in a:
        x = r["trials"]
        assert len(x) == len(controls)
        assert {k: v for k, v in x[0].items() if k != "name"} == {
            k: v for k, v in x[-1].items() if k != "name"
        }
    s += [
        "",
        "## 68 条相同波形重放及干预",
        "",
        "逐步保留四个自由活动试验的真实接触时序和胰岛素轨迹。重放时不反过来改变身体。将所有前足从首次接触起固定为 100 mM、扩大足部信号、阻止返回感器等仅作诊断。前五列神经输出对四个试验求和。GNG468 没有放电时也保留相对静息的膜电位峰值，10 ms 采样会漏掉步内的尖峰。",
        "",
        *table(
            "条件",
            "LgAG2",
            "GNG353",
            "GNG468",
            "Fdg",
            "MN9",
            "MN9 有响应的组数",
            "GNG468 最大值 mV",
        ),
    ]
    for k, title in controls.items():
        x = [next(r for r in panel["trials"] if r["name"] == k) for panel in a]
        s.append(
            row(
                title,
                *[
                    sum(r["count"][v] for r in x)
                    for v in ["LgAG2", "GNG353", "GNG468", "GNG588", "MN9"]
                ],
                sum(r["count"]["MN9"] > 0 for r in x),
                f"{max(r['max']['GNG468'] for r in x):.5f}",
            )
        )


def tarsus(s):
    a = raw("feet")
    assert len(a) == 48 and all(r["ms"] == 12000 for r in a)
    s += [
        "",
        "## 12 秒足端几何对照",
        "",
        "用原先的前足采样点和实际足端分段几何分别驱动接触。每个条件同时计算两种几何，只有其中一种回送给模型。每种布置各四个初态，合并左右足、糖和水通道。异同格为通道乘时间步，不是独立重复。列出的对照使用当时的连续口器回路。",
        "",
        *table(
            "布置", "传入几何", "仅旧点", "仅足段", "均接触", "吃到的场数", "喝到的场数", "取食总量 nL", "饮水总量 nL"
        ),
    ]
    for id in sorted(set(r["id"] for r in a)):
        for changed in (False, True):
            t = [x for x in a if x["id"] == id and x["changed"] == changed]
            assert len(t) == 4
            counts = [
                sum(q[j] for u in t for q in u["pair"].values()) for j in range(4)
            ]
            assert sum(counts) == 4 * 1200 * 4
            s.append(
                row(
                    id,
                    "足段" if changed else "旧点",
                    *counts[1:],
                    *[sum(u[k] > 0 for u in t) for k in ("food", "water")],
                    *[f"{sum(u[k]for u in t):.5f}" for k in ("food", "water")],
                )
            )


def main():
    s = []
    body(s)
    replay(s)
    tarsus(s)
    s += [
        "",
        "## 复核",
        "",
        "`node sap/live.mjs --check --all` 和 `node sap/diagnose.mjs --check --all` 分别复算自由活动与开环。足端用 `node sap/foot.mjs --check` 复测接触与部分完整轨迹。用 `python3 tools/sap_living.py --check` 重算全部表格。",
    ]
    checked(dst / "LIVING.md", "\n".join(s) + "\n")
    print(len(s), "lines")


if __name__ == "__main__":
    main()
