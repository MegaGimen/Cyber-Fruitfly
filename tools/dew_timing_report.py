"""Report the whole stimulus envelope; separate matrix activity from fluid balance."""
from statistics import mean
import json
from dew_report import d, get
from exchange_report import table, row, checked


def fixed(s):
    k = get("kinetics")
    a = get("timeline")
    names = a["names"]
    allsteps = a["rows"]
    assert len(allsteps) == 130
    for p, t in zip(allsteps[::2], allsteps[1::2], strict=True):
        assert dict(p["spec"], profile="steady") == t["spec"]
        assert abs(sum(p["requested"]) - sum(t["requested"])) < 1e-4
        for q in [p, t]:
            assert [sum(v) for v in zip(*q["bins"])] == q["totals"]
    s += [
        "# 水、糖和接触的持续时间",
        "",
        "## 同一试验中的起始与持续反应",
        "",
        "[Lau 等](https://doi.org/10.1038/s41598-017-16849-6)记录用含 1 mM KCl 的水或 40 mM 蔗糖刺激感觉毛的结果。[补图 3]("
        + k["url"]
        + "#page=6)的数据每 200 ms 一个计数。读取原 PDF 两个坐标系及六组曲线，只用图上测量的点。每个处理 9 至 17 只，每只测 3 至 5 根长型唇瓣感毛。下列各列折成 Hz，表示感毛记录的组均值。",
        "",
        *table("刺激", "分组", "头 200 ms", "第一秒均值", "第二秒均值"),
    ]
    group = {
        "ppk28": "缺少 ppk28",
        "MB247": "MB247 表达恢复",
        "elav": "广泛神经表达恢复",
        "driver": "elav 驱动系背景的突变",
        "dumb2": "DopR1 突变",
        "control": "野生型对照",
    }
    for key, text in [("water", "水"), ("sugar40", "40 mM 蔗糖")]:
        for line, r in k["panels"][key]["series"].items():
            assert len(r) == 10
            s.append(
                row(
                    text,
                    group[line],
                    f"{r[0]:.2f}",
                    f"{mean(r[:5]):.2f}",
                    f"{mean(r[5:]):.2f}",
                )
            )
    s += [
        "",
        "DopR1 相关突变降低了水味的起始反应。恢复表达的两组也有响应。这个结果来自不同动物的记录，不能把一只虚拟动物的瞬时多巴胺浓度直接乘以这个比例。",
        "",
        "## 把两秒总输入保持相同",
        "",
        "[每段放电](timeline.json)用完整原曲线与两秒平均值成对比较。两种条件的请求脉冲总量一致，实际放电由神经积分产生。除表中六组，还添加野生型水曲线逐段扣除 ppk28 缺失背景的比较。每种曲线用一次连续电流和四个初相的事件电流。这里的计数包括末尾 300 ms，仍仅针对局部图。",
        "",
        *table("刺激", "分组", "类别", "条件数", "感器脉冲", "Usnea", "Phantom", "MN9", "MN7"),
    ]
    for key, label in [("water", "水"), ("sugar40", "糖")]:
        for line, name in (group | {"corrected": "扣背景"}).items():
            if line == "corrected" and key != "water":
                continue
            for profile, style in [("phasic", "原时序"), ("steady", "两秒平均")]:
                q = [
                    v
                    for v in allsteps
                    if (v["spec"]["kind"], v["spec"]["line"], v["spec"]["profile"])
                    == (key, line, profile)
                ]
                assert len(q) == 5
                xs = [
                    ["LB3a"] if key == "water" else ["LB3b", "LB3c"],
                    ["GNG175"],
                    ["GNG229"],
                    ["MN9"],
                    ["MN7"],
                ]
                vals = [
                    mean(sum(v["totals"][names.index(k)] for k in cols) for v in q)
                    for cols in xs
                ]
                s.append(row(label, name, style, len(q), *[f"{n:.1f}" for n in vals]))
    for key, title in [("water", "水"), ("sugar40", "蔗糖")]:
        q = [v for v in allsteps if v["spec"]["kind"] == key]
        cnt = lambda k: sum(x["totals"][names.index(k)] > 0 for x in q)
        s += [
            "",
            title
            + f"共 {len(q)} 组，Usnea、Phantom、Scapula、MN9、MN7 出现至少一次脉冲的组数分别为 {cnt('GNG175')}、{cnt('GNG229')}、{cnt('GNG087')}、{cnt('MN9')}、{cnt('MN7')}。",
        ]
    s += [
        "",
        "原时序改变了感器与中继放电，但没有让 MN9 对水开始放电。把整秒均值换成有时间结构的输入可以检验感器采样的偏差，仍不能说明已经找到足够的中枢条件。",
    ]


def free(s):
    a = get("body")
    assert len(a) == 36
    s += [
        "",
        "## 自由接触",
        "",
        "[36 场记录](body.json)采用同一只雄性与距中心 3 mm 的起点，观察 4.5 秒。参照组沿用连续水味投射。其余仅让唇瓣接触水的一侧激励 LB3a，受器脉冲在和糖相同的网络上传播。原先的连续投射与足部直达加项均关闭。受器脉冲只计 LB3a。该版本仍使用早期合并的唇瓣驱动。",
        "",
        *table(
            "液体 µL",
            "条件",
            "首次触唇 ms",
            "受器脉冲",
            "Usnea",
            "Phantom",
            "MN9",
            "抽取 nL",
            "实吞 nL",
            "头胸网格重叠帧数",
        ),
    ]
    for r in a:
        q, t = r["q"], r["t"]
        assert q["ms"] == 4500 and q["account"]["maxError"] < 1e-5
        pre = r["arm"] == "continuous"
        s.append(
            row(
                ("水 " if r["kind"] == "water" else "糖 ") + str(r["volume"]),
                r["arm"],
                q["first"].get("contact", "—"),
                *(["—"] * 4 if pre else [t["spikes"], *t["feedback"], q["n"]["MN9"]]),
                f"{q['account']['subjects'][0]['drawn']:.6f}",
                f"{q['intake']:.6f}",
                q["surfaces"]["frames"].get("any", 0),
            )
        )
    for v in (0.5, 0.6, 1):
        rows = [t for t in a if t["kind"] == "water" and t["volume"] == v]
        assert (
            len(rows) == 9 and len({q["q"]["first"].get("contact") for q in rows}) == 1
        )
    s += [
        "",
        "在多个体积下发生接触，也能在部分条件观察到 LB3a 与其下游的脉冲。仅用这组脉冲驱动口器时，没有达到参考模型的饮水结果。原先液滴观察室的连续水味投射能饮水，不能转算为脉冲模型的成功。",
    ]


def contact(s):
    records = get("contact")
    assert len(records) == 50
    s += [
        "",
        "## 自由运动时，前 200 ms 的波形是否有用",
        "",
        "[50 场接触记录](contact.json)从同一位置重新释放。每种输入方式各含连续电流一次和四种事件初相，合并给出。只改感器收到的频率曲线。口器一侧离开液滴后，再接触按重新开始处理。两秒整段的标称总刺激量相等，实际接触如果很短，收到的刺激量不会相等。此处为之前的局部网络及合并的唇瓣运动输出。",
        "",
        *table("溶液", "体积 µL", "波形", "场数", "LB3a 总数", "MN9 总数", "实吞场数", "净空实吞", "平均吞入 nL"),
    ]
    for (src, volume, profile) in dict.fromkeys(
        (r["plan"]["source"],r["plan"]["volume"],r["plan"]["profile"]) for r in records
    ):
        g=[r for r in records if (r["plan"]["source"],r["plan"]["volume"],r["plan"]["profile"])==(src,volume,profile)]
        assert len(g)==5
        t=[r["q"] for r in g]
        assert all(r["account"]["maxError"]<1e-5 for r in t)
        assert all(b-a+10<=2000 for row in g for side in row["epochs"] for a,b in side)
        s.append(row({"corrected":"水，扣背景","water":"水，原始","sugar40":"蔗糖 40 mM"}[src],volume,
            "原时序" if profile=="phasic" else "两秒平均",len(t),
            *[sum(r["n"][key] for r in t) for key in ["LB3a","MN9"]],
            sum(r["intake"]>0 for r in t),sum(r["intake"]>0 and not r["bad"] and not r["surfaces"]["first"].get("any") for r in t),
            f"{mean(r['intake'] for r in t):.5f}"))
    s+=["","保留起始强反应能改变这一小组糖刺激的实际摄入量。水感器也因此发放更多，但不能触发 MN9。重复使用同一几何和同一剂量、只变感器时钟，不能据此给出不同个体的摄入概率。"]


def main():
    s = []
    fixed(s)
    if (d / "body.json").is_file():
        free(s)
    if (d / "contact.json").is_file():
        contact(s)
    s += [
        "",
        "## 复查",
        "",
        "`python3 tools/dew_phasic.py --check`、`node dew/timing.mjs --check`、`node dew/live.mjs --check --all`、`node dew/drops.mjs --check --all`、`python3 tools/dew_timing_report.py --check`。",
    ]
    checked(d / "TIMING.md", "\n".join(s) + "\n")
    print(len(s), "rows")


if __name__ == "__main__":
    main()
