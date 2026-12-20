"""Check the complete contact matrix, raw timesteps and independently registered tests."""
import sys, hashlib, json, math
from itertools import product
from pathlib import Path

root = Path(__file__).resolve().parents[1]
p = root / "results/life"
read = lambda name: json.loads((p / f"motion-{name}.json").read_text())
signs = [1, -1]
novel = [95387, 61153, 24953]
old = [68723, 63279, 73501]
optics = dict(edges=True, rapid=True, tripod=True, scale=1, highpass=0.75)
design = {
    "dev": (
        [8402],
        ["moving"],
        ["intact", "prior", "LC16", "LPLC1", "T4T5", "parallelStop", "visualRelay"],
    ),
    "calibrated": ([8402], ["moving"], ["intact", "LC16", "LPLC1"]),
    "temporal": ([8402], ["moving"], ["intact", "sustained"]),
    "repeat": (old, ["moving"], ["intact"]),
    "static": (novel, ["high", "wide"], ["intact", "prior"]),
    "validation": (
        novel,
        ["moving"],
        ["intact", "prior", "occluded", "deafferent", "LC16", "LPLC1"],
    ),
    "controls": (novel, ["high", "wide"], ["occluded", "deafferent"]),
}
for line in (root / "motion/version.sha256").read_text().splitlines():
    digest, name = line.split()
    assert hashlib.sha256((root / name).read_bytes()).hexdigest() == digest, name


def write(name, raw):
    path = p / name
    if "--check" in sys.argv:
        assert path.read_text() == raw, name
    else:
        path.write_text(raw)


def valid(stage, partial=False):
    d = read(stage)
    seeds, forms, arms = design[stage]
    assert d["steps"] == 640
    labels = d.get("labels", d.get("columns"))
    if stage == "controls":
        schedule = [
            (a, b, c, e)
            for a, b in product(seeds, signs)
            for c, e in [("empty", "absent"), *product(forms, arms)]
        ]
        assert d["options"] == optics
    else:
        schedule = list(product(seeds, signs, forms, arms))
        assert (d["seeds"], d["forms"], d["controls"]) == (seeds, forms, arms)
        if stage not in ("dev", "calibrated"):
            assert d["optics"] == optics
    assert len(d["rows"]) <= len(schedule) and (
        partial or len(d["rows"]) == len(schedule)
    )
    for x, target in zip(d["rows"], schedule):
        key = tuple(x[k] for k in ("seed", "side", "form", "arm"))
        assert key == target, (key, target)
        for k in ("firstBump", "sip", "arrival", "lips", "cleared", "crossed"):
            assert x[k] is None or 1 <= x[k] <= 640
        if x["form"] == "moving":
            z = x["motion"]
            assert z["half"] == 3.4 and z["amplitude"] == 4.6 * x["side"]
            j = seeds.index(x["seed"]) if stage == "validation" else 0
            assert (
                z["frequency"] == [0.52, 0.43, 0.62][j]
                and z["phase"] == [0, 1.5, -1.2][j]
            )
        assert (
            0 <= x["hitTime"] <= 6.400001
            and abs(x["hitTime"] * 100 - round(x["hitTime"] * 100)) < 1e-5
        )
        assert bool(x["contacts"]) == (x["firstBump"] is not None) == (x["hitTime"] > 0)
        assert x["through"] == 0
        assert (x["sip"] is not None) == (x["intake"] > 0)
        if x["sip"]:
            assert x["lips"] and x["lips"] <= x["sip"]
        if x["arm"] == "absent":
            assert not x["contacts"]
        if x["arm"] == "deafferent":
            assert x["bristle"] == 0
        if x["arm"] == "occluded" and stage != "controls":
            assert x["sensory"] == 0
        h = x["history"]
        assert [z[0] for z in h] == list(range(5, 641, 5))
        assert all(len(z) == len(labels) and all(map(math.isfinite, z)) for z in h)
        assert abs(h[-1][-1] - x["intake"]) <= 0.0000051
        assert all(b[-1] >= a[-1] for a, b in zip(h, h[1:]))
        for z in h:
            if z[labels.index("touch")]:
                assert x["firstBump"] <= z[0]
            if z[-1] > 0:
                assert x["sip"] <= z[0]
            if z[1] < -5.8 and (x["firstBump"] is None or z[0] < x["firstBump"]):
                assert z[2] * x["side"] <= x["sideShift"] + 0.000006
            if stage != "controls":
                assert z[labels.index("lo")] < z[labels.index("hi")]
                if x["form"] == "moving":
                    assert (
                        abs(z[labels.index("hi")] - z[labels.index("lo")] - 6.8) < 2e-5
                    )
    return d["rows"]


def passed(x):
    return bool(
        not x["contacts"]
        and not x["through"]
        and not x["over"]
        and x["around"]
        and x["crossed"]
        and x["cleared"]
        and x["sip"]
        and x["crossed"] <= x["cleared"] <= x["sip"]
        and x["intake"] > 0
    )


def aggregate(rows):
    n = len(rows)
    return dict(
        n=n,
        touch=sum(bool(x["contacts"]) for x in rows),
        seconds=round(sum(x["hitTime"] for x in rows), 2),
        side=sum(x["sideShift"] > 2 for x in rows),
        clear=sum(bool(x["cleared"]) for x in rows),
        around=sum(x["around"] > 0 for x in rows),
        over=sum(x["over"] > 0 for x in rows),
        reach=sum(bool(x["arrival"]) for x in rows),
        mouth=sum(bool(x["lips"]) for x in rows),
        swallow=sum(bool(x["sip"]) for x in rows),
        clean=sum(passed(x) for x in rows),
    )


def lines(label, v):
    return f"| {label} | {v['n']} | {v['touch']} | {v['seconds']:.2f} | {v['side']} | {v['around']} | {v['over']} | {v['clear']} | {v['reach']} | {v['mouth']} | {v['swallow']} | {v['clean']} |"


header = [
    "| 条件 | 场次 | 碰撞 | 接触秒 | 提前侧移 | 侧绕 | 越顶 | 清出 | 抵达 | 触唇 | 吞咽 | 全程无碰撞并绕过吞咽 |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
]


def sec(k):
    return "—" if k is None else f"{k/100:.2f}"


def table(rows):
    out = [
        "| 种子 | 侧别 | 条件 | 第一次碰撞 s | 累计接触 s | 碰撞次数 | 越过远边 s | 清出 s | 首触唇 s | 首吞 s | 摄入 nL | 无碰绕过吞咽 |",
        "|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|",
    ]
    for x in rows:
        out.append(
            f"| {x['seed']} | {'+' if x['side']==1 else '−'} | {x['form']} · {x['arm']} | {sec(x['firstBump'])} | {x['hitTime']:.2f} | {x['contacts']} | {sec(x['crossed'])} | {sec(x['cleared'])} | {sec(x['lips'])} | {sec(x['sip'])} | {x['intake']:.3f} | {'是' if passed(x) else '—'} |"
        )
    return out


def development():
    result = [
        "# 视觉通路和关节开发试验",
        "",
        "[回路和论文](../../essay.md#937-移动目标会让它停步还是后退) · [试验前约定](../../motion/PROTOCOL.md) · [解剖接触](../../motion/contacts.json)",
        "",
        "## 视野高度和运动方向",
        "",
        "移动速度每秒 60°，目标宽度 10°。此处比较侧方从 100° 到 40° 的运动与其反向。列出基线和修订版各 244 个刺激中的部分群体平均响应。原始数据保留所有方向与切断条件。",
        "",
        "| 版次 | 侧别 | 4° | 10° | 20° | 40° | 100° | 10° 反向 | 仅解剖中继的减速量 · 10° |",
        "|---|---|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for tag in ["optics-early", "optics"]:
        d = read(tag)["rows"]
        assert len(d) == 244
        for side in signs:

            def trial(i, j, h):
                return next(
                    x["sample"]
                    for x in d
                    if x["from"] == i * side
                    and x["to"] == j * side
                    and x["height"] == h
                    and x["cut"].get("normal")
                )

            src = [trial(100, 40, h)["LPLC1"]["mean"] for h in [4, 10, 20, 40, 100]]
            opp = trial(40, 100, 10)["LPLC1"]["mean"]
            mapped = trial(100, 40, 10)["candidate"]["mean"]
            if tag == "optics":
                assert src[1] == max(src) and src[1] > opp
            result.append(
                f"| [{tag}](motion-{tag}.json) | {'+' if side>0 else '−'} | "
                + " | ".join(f"{v:.6f}" for v in [*src, opp, mapped])
                + " |"
            )
    result += [
        "",
        "最初的垂直抑制没有复现对较小目标的偏好。修订后两侧在此测试中均以 10° 高度响应最强，但仅经解剖候选中继的减速量明显不对称。另加的 PLP219 减速项是推定的功能增益。",
        "",
        "## 退行输入的标定",
        "",
        "| 台架 | 输入增益 1 的募集时刻 s |",
        "|---|---:|",
    ]
    for name in ["gain", "gain-rapid", "gain-rapid-tripod"]:
        d = read(name)["rows"]
        assert len(d) == 48
        x = next(x for x in d if x["o"].get("scale") == 1 and x["type"] == "expanding")
        result.append(f"| [{name}](motion-{name}.json) | {x['earliest']:.2f} |")
    a, b = read("filter")["rows"], read("filter-temporal")["rows"]
    usable = [x for x in b if x["adequate"]]
    assert not any(x["adequate"] for x in a) and (
        usable[0]["scale"],
        usable[0]["depression"],
    ) == (1, 0.75)
    result += [
        "",
        f"假想接触时刻 1.29 秒。连续强刺激还需要短暂退行之后能减弱。[乘性消耗](motion-filter.json) 0/{len(a)} 个组合满足标定条件，[减去低通背景](motion-filter-temporal.json) {len(usable)}/{len(b)} 个。取输入增益 1 和 0.75 秒，扩大物体在 {usable[0]['loom']['first']:.2f} 秒时越过步幅募集阈值。此处只是光学输入，不等同于身体已避开。",
        "",
        "## 自由关节身体",
        "",
        "开发初态 8402 各测两侧，单场 6.4 秒。第一版记录 14 场，快速积分与支撑修正 6 场，加入时间适应和关闭适应共 4 场。记录的时间单位为秒，横线代表观察结束前没有发生。计数按场，不将同一个体多次过墙并作多个样本。",
        "",
        *header,
    ]
    for tag in ["dev", "calibrated", "temporal"]:
        d = valid(tag)
        for arm in (
            ["intact", "prior"]
            if tag == "dev"
            else ["intact", "sustained"]
            if tag == "temporal"
            else ["intact"]
        ):
            result.append(
                lines(
                    f"[{tag} · {arm}](motion-{tag}.json)",
                    aggregate([x for x in d if x["arm"] == arm]),
                )
            )
    result += [
        "",
        "提前侧移要求首次碰触之前、身体横坐标仍小于 −5.8 mm 时，向预定侧偏离中轴超过 2 mm。清出要求越过远边 1.5 mm，姿态直立且当步没有接触。末列另要求全程无接触、没有越顶、绕行和清出以后实际吞下。",
        "",
        "开发组的一次无碰撞吞咽不能作为正式留出组结果。时间适应组正侧仍有接触且没有进食。",
    ]
    for tag in ["dev", "calibrated", "temporal"]:
        result += ["", "### " + tag, "", *table(valid(tag))]
    write("motion-development.md", "\n".join(result) + "\n")


def moving_only():
    raw = valid("validation")
    title = {
        "intact": "完整",
        "prior": "原版",
        "occluded": "遮挡墙面",
        "deafferent": "关闭刚毛",
        "LC16": "关闭 LC16",
        "LPLC1": "关闭 LPLC1",
    }
    stats = {arm: aggregate([x for x in raw if x["arm"] == arm]) for arm in title}
    rows = [
        "# 36 场活动墙实验",
        "",
        "[实验前规则](../../motion/PROTOCOL.md) · [原始数值](motion-validation.json) · [开发与校准](motion-development.md) · [相位的补充对照](../../motion/PHASES.md)",
        "",
        "每种处理是三个起点的左右镜像，六场各 6.4 秒。所有触碰计入碰撞，无论是果蝇撞上去还是墙扫到身体。清出是在墙的远边以外 1.5 mm，身体直立且该步无碰撞，之前可能已接触。最右一列同时要求未碰撞、未越顶、经过侧边、清出后已经吞咽。",
        "",
        *header,
    ]
    for arm in title:
        rows.append(lines(title[arm], stats[arm]))
    a = stats["intact"]
    b = stats["prior"]
    c = stats["occluded"]
    rows += [
        "",
        f"完整组相对原版的累计接触时间少 {b['seconds']-a['seconds']:.2f} 秒。但仍有 {a['touch']}/6 发生触碰，原版为 {b['touch']}/6。只有 {a['clean']}/6 场全程无接触且吞咽，原版与遮挡均能通过这一场。遮挡组共 {c['clean']}/6 场全程无接触且吞咽。运动接触时长的改善无法证明个体主动识别并避开了移动屏障。",
        "",
        "原有左、右试验中，气味所在侧和运动方向同时镜像。在一些相位，跟着气味走的一只可能正好等到墙移开。把方向和相位拆开的额外对照将单列。",
        "",
        *table(raw),
    ]
    write("moving.md", "\n".join(rows) + "\n")


def validation():
    moving = valid("validation")
    stat = valid("static")
    oldRows = valid("repeat")
    extra = valid("controls")
    archive = json.loads((p / "obstacles.json").read_bytes())
    active = [
        x for x in archive["rows"] if x["arm"] == "intact" and x["form"] == "moving"
    ]
    assert len(active) == 6
    group = {
        "moving": moving,
        "high": [x for x in stat + extra if x["form"] == "high"],
        "wide": [x for x in stat + extra if x["form"] == "wide"],
        "empty": [x for x in extra if x["arm"] == "absent"],
    }
    names = {"high": "固定高墙", "wide": "固定宽墙", "moving": "移动高墙", "empty": "无屏障"}
    labels = {
        "intact": "完整",
        "prior": "原版",
        "occluded": "遮墙",
        "deafferent": "关闭刚毛",
        "LC16": "切断 LC16",
        "LPLC1": "切断 LPLC1",
        "absent": "完整",
    }
    out = [
        "# 关节避障与实际吞咽",
        "",
        "[预先规则](../../motion/PROTOCOL.md) · [同期对照](../../motion/COMPARISONS.md) · [24 场开发试验](motion-development.md) · [旧版 96 场](obstacles.md) · [论文依据](../../essay.md#937-移动目标会让它停步还是后退)",
        "",
        "新活动墙共 36 场，三个相位各有一对镜像，旧移动初态另测 6 场。固定高墙和宽墙各 24 场，另有 6 场无屏障。每场 6.4 秒，没有删掉撞墙、后退后未抵达或未吞咽的样本。新组内完整、原版、遮挡与断路的起点相同。原版保留原有的静态视觉及触觉。遮挡组仍能感到气味、触碰和边界。",
        "",
        *header,
    ]
    detailed = {}
    for category, samples in group.items():
        block = detailed[category] = {}
        for arm, desc in labels.items():
            qs = [x for x in samples if x["arm"] == arm]
            if not qs:
                continue
            assert len(qs) == 6
            block[arm] = v = aggregate(qs)
            out.append(lines(names[category] + " · " + desc, v))
    v = detailed["moving"]
    full = v["intact"]
    passedDynamic = full["clean"] > 0 and full["seconds"] < v["prior"]["seconds"]
    staticGrades = {}
    for form in ("high", "wide"):
        q = detailed[form]["intact"]
        ctrl = detailed[form]["occluded"]
        achieved = any(
            x["around"]
            and x["sip"]
            and not x["over"]
            and (not x["contacts"] or x["cleared"])
            for x in group[form]
            if x["arm"] == "intact"
        )
        staticGrades[form] = bool(
            achieved and q["seconds"] < ctrl["seconds"] and q["side"] >= 3
        )
    out += [
        "",
        "提前侧移要求首次接触前且身体横坐标小于 −5.8 mm 时，向预定侧偏离中轴超过 2 mm。清出为单独越过原远边 1.5 mm、身体正立并且没有接触，先前可能碰过。最右列另要求从未接触、无越顶、已绕过并在清出后吞下。无屏障组也按相同的虚拟横坐标记录通过时间，但没有实体可绕。计数均按场。",
        "",
        "## 动态遮挡复核",
        "",
        "| 种子和侧别 | 频率 Hz | 起相 rad | 完整接触 s | 原版 s | 遮挡 s | 完整无碰吞咽 | 原版无碰吞咽 | 遮挡无碰吞咽 |",
        "|---|---:|---:|---:|---:|---:|---|---|---|",
    ]
    cmp = {
        "fewer": 0,
        "more": 0,
        "tied": 0,
        "onlyIntact": 0,
        "blindHit": 0,
        "priorHit": 0,
    }
    for seed, side in product(novel, signs):
        pair = {x["arm"]: x for x in moving if x["side"] == side and x["seed"] == seed}
        a, b, c = [pair[k] for k in ("intact", "prior", "occluded")]
        aa, bb, cc = [round(t["hitTime"], 2) for t in (a, b, c)]
        cmp["fewer" if aa < bb else "more" if aa > bb else "tied"] += 1
        cmp["onlyIntact"] += passed(a) and not passed(b) and not passed(c)
        cmp["blindHit"] += passed(a) and bool(c["firstBump"])
        cmp["priorHit"] += passed(a) and bool(b["firstBump"])
        out.append(
            f"| {seed} {'+' if side>0 else '−'} | {a['motion']['frequency']} | {a['motion']['phase']} | {aa:.2f} | {bb:.2f} | {cc:.2f} | "
            + " | ".join("是" if passed(t) else "—" for t in (a, b, c))
            + " |"
        )
    out += [
        "",
        f"移动完整组 {full['clean']}/6 全程无接触并绕过后吞咽，总接触 {full['seconds']:.2f} 秒，原版 {v['prior']['seconds']:.2f} 秒，遮挡 {v['occluded']['seconds']:.2f} 秒。相对原版，{cmp['fewer']} 个初态减少，{cmp['more']} 个增加，{cmp['tied']} 个持平。成功样本中，遮挡同一初态时发生碰撞的有 {cmp['blindHit']} 场，原版同一初态时发生碰撞的有 {cmp['priorHit']} 场。",
        "",
        f"移动墙完整组共有 {full['swallow']}/6 吞咽，原版 {v['prior']['swallow']}/6，遮挡 {v['occluded']['swallow']}/6。三种频率、相位和起点没有做完全交叉，不能把跨种子的差异归于其中一项。原版和遮挡也可通过的个体，不能据此证明新增回路是必需的。",
        "",
        f"按[登记规则](../../motion/PROTOCOL.md)，移动组{'达到' if passedDynamic else '未达到'}最低条件。固定高墙{'达到'if staticGrades['high']else '未达到'}，宽墙{'达到'if staticGrades['wide']else '未达到'}。这些结果限于局部回路和关节身体，不能用于推断任意障碍都能稳定避开。",
        "",
        "## 旧初态在新回路上复测",
        "",
        *header,
        lines("相同旧初态 · 新回路", aggregate(oldRows)),
        "",
        f"这些起点的[原版记录](obstacles.json)有 {sum(bool(x['hits'])for x in active)}/6 碰撞和 {sum(bool(x['sip'])for x in active)}/6 吞咽，接触总长 {sum(x['hitSeconds']for x in active):.2f} 秒。保留前后两轮结果。",
    ]
    for tag, rows in [
        ("validation", moving),
        ("repeat", oldRows),
        ("static", stat),
        ("controls", extra),
    ]:
        out += ["", "## [" + tag + "](motion-" + tag + ".json)", "", *table(rows)]
    grade = {
        "registeredMoving": passedDynamic,
        "registeredFixed": staticGrades,
        "all": passedDynamic and all(staticGrades.values()),
        "pairs": cmp,
        "groups": detailed,
        "olderStarts": aggregate(oldRows),
    }
    write("motion.md", "\n".join(out) + "\n")
    write("motion-evaluation.json", json.dumps(grade, indent=2, allow_nan=False) + "\n")
    print("Screen test", grade["all"], grade["pairs"], grade["registeredFixed"])


def asymmetry():
    d = read("unilateral")
    arms = [("baseline", 0)] + list(product(["LC16", "MDN"], [1, -1, 0]))
    key = list(product([13691, 46337], arms))
    assert len(d["rows"]) == len(d["conditions"]) == len(key) and d["steps"] == 250
    assert d["options"] == optics
    lat = json.loads((p / "lateral.json").read_text())
    assert len(lat["rows"]) == 28
    out = [
        "# 单侧及双侧刺激的转向",
        "",
        "[实验约定](../../motion/COMPARISONS.md) · [输入台架](lateral.json) · [自由关节身体](motion-unilateral.json) · [活体研究图 4](https://doi.org/10.1016/j.cub.2017.02.008)",
        "",
        "这些是有意给入的神经刺激，单独核查通路方向。没有把这些刺激加入自由避障试验。实验预期为左侧刺激后的转动相对对照偏右，右侧刺激后偏左，双侧刺激后前行减少。正偏航向左。",
        "",
        "## 分开看中继和步幅",
        "",
        "| 刺激 | 侧别 | 左 MDN | 右 MDN | 左步幅 | 右步幅 | 右减左 |",
        "|---|---|---:|---:|---:|---:|---:|",
    ]
    for x in lat["rows"]:
        if x["select"] == "zero":
            assert x["mdnLeft"] == x["mdnRight"] == 0
        out.append(
            f"| {x['label']} | {x['select']} | "
            + " | ".join(
                f"{x[k]:.3f}"
                for k in ("mdnLeft", "mdnRight", "left", "right", "yawProxy")
            )
            + " |"
        )
    out += [
        "",
        "步幅是单腿募集度之前的有符号系数。此算例未考虑不同步相和实际地面作用，正值不能直接解释成身体偏航。",
        "",
        "## 实际关节运动",
        "",
        "| 种子 | 刺激 | 时间 s | 偏航 rad | 相对空白 rad | 轴向位移 mm | 相对空白 mm | 支撑 s | 退行 s | 首次触边 s | 趋势 |",
        "|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---|",
    ]
    for x, (seed, (arm, side)) in zip(d["rows"], key, strict=True):
        assert (x["seed"], x["arm"], x["side"]) == (seed, arm, side) and not x["intake"]
        assert [s[0] for s in x["history"]] == list(range(5, 251, 5))
        assert all(
            len(s) == len(d["columns"]) and all(map(math.isfinite, s))
            for s in x["history"]
        )
        if arm == "baseline":
            ref = x
        else:
            assert x["history"][:10] == ref["history"][:10]
        desc = {0: "双", 1: "左", -1: "右"}[side] if arm != "baseline" else ""
        for k, t in [("through120", 0.7), ("through250", 2.0)]:
            v = x[k]
            r = ref[k]
            dy = v["yaw"] - r["yaw"]
            dx = v["along"] - r["along"]
            ok = side * dy < 0 if side else dx < 0
            verdict = "—" if arm == "baseline" else "符合" if ok else "不符"
            out.append(
                f"| {seed} | {arm}{desc} | {t:.1f} | {v['yaw']:.3f} | {dy:.3f} | {v['along']:.2f} | {dx:.2f} | {v['support']:.2f} | {v['retreat']:.2f} | {sec(x['rim'])} | {verdict} |"
            )
    out += [
        "",
        "触边时间从释放算起，其余积分从 0.50 秒刺激开始计算。身体失去支撑或撞边会改变偏航，离地后不会强制恢复步行。保留这些情况，以免把无地面负荷解释成转向失败或成功。",
    ]
    write("laterality.md", "\n".join(out) + "\n")


if __name__ == "__main__":
    development()
    if "--moving" in sys.argv or (p / "moving.md").exists():
        moving_only()
    if "--partial" in sys.argv:
        print("Partial trials checked", len(valid("validation", True)))
    if "--complete" in sys.argv or (p / "motion-evaluation.json").exists():
        validation()
    if "--clamps" in sys.argv or (p / "laterality.md").exists():
        asymmetry()
