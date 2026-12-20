"""Trace release, shear and inventories without depending on behavioral labels."""
from pathlib import Path
from math import hypot, isfinite
from hashlib import sha256
import json, sys

root = Path(__file__).resolve().parents[1]
P = root / "results/reproduction"
R = root / "reproduction"
read = lambda k: json.loads((P / (k + ".json")).read_bytes())
base = json.loads((root / "results/cohort/frozen.json").read_bytes())["revision"]


def digest(parent, paths):
    h = sha256(parent.encode())
    for file in paths:
        h.update((R / file).read_bytes())
    return h.hexdigest()


v1 = digest(
    base,
    [
        "arena.mjs",
        "organs.mjs",
        "abdominal.mjs",
        "engagement.mjs",
        "coupling.mjs",
        "oviposition.mjs",
        "abdominal.json",
        "male.json",
        "female.json",
        "banc.json",
    ],
)
v2 = digest(v1, ["detachment.mjs", "grip.json"])
v3 = digest(
    v2,
    [
        "burrow/probe.mjs",
        "burrow/afferents.json",
        "presets.mjs",
        "../results/reproduction/surface-reference.json",
    ],
)
plan = {
    "continuous-develop-intact": ("开发组 · 线性闭合", "develop", "intact", v1, 4500),
    "continuous-motor-develop-intact": ("开发组 · 局部抑制", "develop", "intact", v2, 4500),
    "continuous-motor-heldA-intact": ("留出组 · 局部抑制", "heldA", "intact", v2, 4500),
    "continuous-motor-heldA-separate": ("同初态 · 240 秒分开", "heldA", "separate", v2, 700),
    "continuous-motor-heldA-mid": ("同初态 · 500 秒分开", "heldA", "mid", v2, 700),
    "continuous-probe-heldA-intact": ("同初态 · 掘入反馈", "heldA", "intact", v3, 4500),
}


def measure(q, short=False):
    history = q["history"]
    cols = q["columns"]
    cfg = q["cfg"]
    assert len(cols) == len(set(cols)) and q["base"] == base
    if short:
        assert q["duration"] == 30 and q["revision"] == v2
    else:
        _, key, arm, rev, end = plan[q["id"]]
        assert (q["key"], q["arm"], q["revision"], q["duration"]) == (
            key,
            arm,
            rev,
            end,
        )
        assert cfg["seed"] == (52249 if key == "heldA" else 84971)
    assert not cfg["cut"] and [x["sex"] for x in cfg["flies"]] == ["M", "F"]
    assert cfg["female"] == dict(ripe=3) and cfg["food"] == []
    assert (
        q["errors"] == {"leak": 0, "breach": 0}
        and q["interactions"]["penetration"] < 1e-6
    )
    assert q["cpu"] > 0 and q["seconds"] > 0 and q["peakKiB"] > 0
    assert all(len(p) == len(cols) and all(map(isfinite, p)) for p in history)
    assert all(0 < y[0] - x[0] <= 2.000001 for x, y in zip(history, history[1:]))
    assert history[0][0] == 0 and history[-1][0] == q["duration"]
    assert {i for i in range(0, int(q["duration"] * 100) + 1, 200)} <= {
        round(p[0] * 100) for p in history
    }
    index = {k: i for i, k in enumerate(cols)}
    val = lambda p, name: p[index[name]]
    for k in ["sperm", "stored", "used", "uterus", "eggs"]:
        assert val(history[0], k) == 0
    for k in ["sperm", "used", "eggs"]:
        assert all(val(b, k) >= val(a, k) for a, b in zip(history, history[1:]))
    for k in ["energy1", "energy2", "water1", "water2"]:
        assert all(0 < val(p, k) <= 1 for p in history)
    assert all(val(p, "stored") + val(p, "used") <= val(p, "sperm") for p in history)
    t = q["tract"]
    store = q["store"]
    f = q["first"]
    link = q["link"]
    ev = link["events"]
    assert store["initialSperm"] == 4000 and store["initialFluid"] == 1
    assert (
        store["ejected"] == t["spermReceived"] == store["initialSperm"] - store["sperm"]
    )
    assert t["spermReceived"] == t["lost"] + t["used"] + t["stored"] + t["free"]
    assert 0 <= t["stored"] <= 1000 and min(t[k] for k in ["lost", "used", "free"]) >= 0
    assert abs(store["released"] - t["received"]) < 1e-9
    assert abs(t["received"] + store["fluid"] - 1) < 1e-9
    eggs = t["eggs"]
    assert t["ovulated"] == len(eggs) + int(bool(t["uterus"]))
    assert t["initial"] + t["matured"] == t["ovulated"] + t["ripe"]
    inventory = eggs + ([t["uterus"]] if t["uterus"] else [])
    assert t["used"] == sum(e["spermUsed"] for e in inventory)
    assert all(e["spermUsed"] == int(e["fertilized"]) for e in inventory)
    assert all(
        e["ovulatedAt"] < e["fertilizedAt"] for e in inventory if e.get("fertilized")
    )
    assert (
        val(history[-1], "used") == t["used"]
        and val(history[-1], "stored") == t["stored"]
    )
    assert val(history[-1], "sperm") == t["spermReceived"] and val(
        history[-1], "eggs"
    ) == len(eggs)
    first = lambda key: next((p for p in history if val(p, key) > 0), None)
    if eggs:
        assert first("eggs")[0] == f["deposition"] and f["contact"] <= f["deposition"]
    for number, e in enumerate(eggs, 1):
        surface = cfg["substrates"][e["site"]]
        assert hypot(surface["x"] - e["x"], surface["y"] - e["y"]) <= surface["r"]
        if e["fertilized"]:
            assert e["fertilizedAt"] < e["depositedAt"]
        p = next(row for row in history if val(row, "eggs") == number)
        # The tract samples body age before the end-of-step time increment.
        assert abs(p[0] - e["depositedAt"] - 0.01) < 1e-6
        assert (
            val(p, "tipZ") <= 0
            and val(p, "indent") > 0
            and val(p, "CMU_L") + val(p, "CMU_R") > 0
        )
        if "site" in cols:
            assert val(p, "site") == e["site"]
            assert hypot(val(p, "tipX") - e["x"], val(p, "tipY") - e["y"]) < 1e-5
    assert all(e["locked"] == (i % 2 == 0) for i, e in enumerate(ev)) and bool(
        len(ev) % 2
    ) == bool(link["engaged"])
    assert all(b["at"] > a["at"] for a, b in zip(ev, ev[1:]))
    assert link["broken"] == len(ev) // 2
    times = [
        (x["at"], ev[i + 1]["at"] if i + 1 < len(ev) else q["duration"] + 0.01)
        for i, x in enumerate(ev)
        if x["locked"]
    ]
    lengths = [y - x for x, y in times]
    assert abs(link["coupled"] - sum(lengths)) < 1e-5
    assert abs(link["longest"] - max(lengths, default=0)) < 1e-5
    if t["spermReceived"]:
        assert abs(f["sperm"] - link["transferred"]) < 1e-5
        p = first("sperm")
        assert p[0] == f["sperm"] and val(p, "seal") > 0 and val(p, "gap") < 0.56
        assert any(
            x <= f["sperm"] + 1e-5 < y and y >= f["lastSperm"] - 1e-5 for x, y in times
        )
    if "apart" in f:
        assert "sperm" in f and f["apart"] >= f.get("separated", 0)
        assert any(
            hypot(
                val(x, "x2") - val(x, "x1"),
                val(x, "y2") - val(x, "y1"),
                val(x, "z2") - val(x, "z1"),
            )
            >= 3
            and val(x, "seal") == 0
            for x in history
            if x[0] >= f["apart"]
        )
    if "separated" in f:
        assert any(abs(e["at"] - f["separated"]) < 1e-5 and not e["locked"] for e in ev)
    start = times[lengths.index(max(lengths))][0] if times else None
    coupling = bool(
        t["spermReceived"]
        and start
        and f.get("song", 1e8) < start
        and f.get("open", 1e8) < start
        and f.get("grasp", 1e8) < start
        and start
        < f.get("recruitment", 1e8)
        < f["sperm"]
        <= f["lastSperm"]
        < f.get("separated", 0)
        <= f.get("apart", 0)
        and f["sperm"] <= f.get("stored", 1e8) < f["separated"]
        and link["longest"] > 240
        and t["spermReceived"] == 4000
        and "request" in f
        and f["request"] < f["separated"]
        and not any(e["shear"] for e in ev)
        and max(val(x, "ssft") for x in history) > 0.55
        and max(val(x, "CaMKII") for x in history)
        - min(val(x, "CaMKII") for x in history)
        > 0.1
    )
    completed = bool(
        coupling
        and eggs
        and eggs[0]["fertilized"]
        and f["apart"]
        < f.get("ovulation", 0)
        < f.get("fertilization", 0)
        < f.get("deposition", 0)
    )
    return dict(
        held=start,
        opportunities=len(lengths),
        duration=link["longest"],
        received=t["spermReceived"],
        stored=t["stored"],
        free=t["free"],
        used=t["used"],
        lost=t["lost"],
        fluid=t["received"],
        ovulated=t["ovulated"],
        eggs=len(eggs),
        fertile=sum(e["fertilized"] for e in eggs),
        natural=coupling,
        chain=completed,
        first=f,
        peakKiB=q["peakKiB"],
        cpu=q["cpu"],
        elapsed=q["seconds"],
    )


def intervention(reference, trial, at):
    assert (
        reference["cfg"] == trial["cfg"]
        and reference["revision"] == trial["revision"] == v2
    )
    assert reference["columns"] == trial["columns"]
    pre = lambda q: [x for x in q["history"] if x[0] <= at]
    x = pre(reference)
    assert x == pre(trial) and x[-1][0] == at
    cols = trial["columns"]
    i = cols.index("sperm")
    before = x[-1][i]
    engaged = x[-1][cols.index("seal")] > 0
    post = [p for p in trial["history"] if p[0] > at]
    events = [
        e for e in trial["link"]["events"] if e["at"] > at + 1e-6 and not e["locked"]
    ]
    hit = next((e for e in events if e["shear"] > 0), None)
    unchanged = all(p[i] == before and p[cols.index("seal")] == 0 for p in post)
    assert trial["tract"]["spermReceived"] == before or not unchanged
    stop = bool(
        engaged
        and hit
        and unchanged
        and trial["store"]["sperm"] + before == 4000
        and (before == 0 if at == 240 else 0 < before < 4000)
    )
    return dict(
        at=at,
        identical=len(x),
        before=before,
        sealed=engaged,
        opening=hit["at"] if hit else None,
        constant=unchanged,
        success=stop,
    )


def save_doc(name, lines):
    document = P / name
    content = "\n".join(lines) + "\n"
    if "--check" in sys.argv or "--check-interruptions" in sys.argv:
        assert document.read_text() == content
    else:
        document.write_text(content)


def clock(x):
    return "—" if x is None else f"{x:.2f}"


def preliminary(runs, data):
    ids = [
        "continuous-develop-intact",
        "continuous-motor-heldA-separate",
        "continuous-motor-heldA-mid",
    ]
    if not all(k in runs for k in ids):
        if "--check-interruptions" in sys.argv:
            raise RuntimeError("missing intervention")
        return
    a, b = [runs[k] for k in ids[1:]]
    seq = lambda d: [x for x in d["history"] if x[0] <= 240]
    assert seq(a) == seq(b) and a["columns"] == b["columns"] and a["cfg"] == b["cfg"]
    lines = [
        "# 机械中断与首次未能分离的记录",
        "",
        "[双体方案](../../reproduction/PROTOCOL.md) · [固定输入](README.md) · [局部抑制](release.md)",
        "",
        f"新模型的两场机械中断使用相同种子 52249 和相同身体初态。两场在 240 秒之前及该时刻的 {len(seq(a))} 个保存样本逐项一致。试验按预先设置的时间向两具身体施加反向载荷，并在之后维持分离条件。事后核对了中断前两组是否已有持续接合。单独判断外力下能否停止转移，自然分离用无外力组判定。",
        "",
        "| 场次 | 接合起始 s | 中断前总数 | 实际松开 s | 末次转移 s | 700 秒时总数 | 之后新增 |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for k, onset in zip(ids[1:], (240, 500), strict=True):
        d = runs[k]
        q = data[k]
        i = d["columns"].index("sperm")
        st = d["columns"].index("seal")
        at = next(x for x in d["history"] if x[0] == onset)
        after = [x for x in d["history"] if x[0] > onset]
        hit = next(
            e for e in d["link"]["events"] if e["at"] > onset and not e["locked"]
        )
        assert (
            at[st] > 0 and hit["shear"] > 0 and after and all(x[st] == 0 for x in after)
        )
        assert at[i] == hit["sperm"] == q["received"] and all(
            x[i] == at[i] for x in after
        )
        if onset == 240:
            assert at[i] == q["fluid"] == 0
        else:
            assert 0 < at[i] < 4000 and q["first"]["lastSperm"] <= 500
        lines.append(
            f"| [{onset} 秒外力]({k}.json) | {q['held']:.2f} | {at[i]} | {hit['at']:.2f} | {clock(q['first'].get('lastSperm'))} | {q['received']} | {q['received']-at[i]} |"
        )
    old = data[ids[0]]
    mid = data[ids[2]]
    x = runs[ids[0]]
    lines += [
        "",
        f"中途分离组的 {mid['received']} 个模型精子在 700 秒时分为游离 {mid['free']} 个、储存 {mid['stored']} 个、损失 {mid['lost']} 个、受精消耗 {mid['used']} 个。雌蝇共收到 {mid['fluid']:.4f} 份归一化精液。相关数量按每秒守恒检查，断开后的精液和精子漏流均为零。",
        "",
        "## 开发组的失败",
        "",
        f"[旧版 84971](continuous-develop-intact.json)完成 4,500 秒。最长接合从 {old['held']:.2f} 秒开始，持续 {old['duration']:.2f} 秒。转移了 {old['received']} 个模型精子，使用 {old['used']} 个。末态接合仍为 {x['link']['engaged']}，体内有 {int(x['tract']['uterus'] is not None)} 枚卵，外界 {old['eggs']} 枚。可以分别核对排卵、受精和未能落卵三个事实。该初态与 52249 不同，不用两者的差异单独推断因果。",
        "",
        "已完成试验从初次接触起没有复位和人为补入材料。开发组两次进程中断分别从第 1,320 和 2,400 秒的本机完整状态继续，运行时间不包含回滚丢弃的片段。中断对照按原定初态独立运行。复核命令为 `python3 tools/continuous_report.py --check-interruptions`。",
    ]
    save_doc("interruptions.md", lines)


def common_prefix(left, right):
    """Compare only identically named observables. Never interpolate elapsed time."""
    assert left["cfg"] == right["cfg"] and left["duration"] == right["duration"]
    assert len(set(left["columns"])) == len(left["columns"])
    common = [k for k in left["columns"] if k in right["columns"]]
    indices = [(k, left["columns"].index(k), right["columns"].index(k)) for k in common]
    previous = None
    for i, (a, b) in enumerate(zip(left["history"], right["history"])):
        changed = {k: [a[u], b[v]] for k, u, v in indices if a[u] != b[v]}
        if changed:
            return dict(
                commonColumns=common,
                identicalSamples=i,
                until=previous,
                firstDifferent=[a[0], b[0]],
                changed=changed,
            )
        previous = a[0]
    raise ValueError("Expected at least one difference in the observed trajectories")


def paired_report(runs, d):
    items = d["trials"]
    normal = "continuous-motor-heldA-intact"
    status = lambda ok: "满足" if ok else "未满足"
    u, v = d["matched"]["release"], d["matched"]["tip"]
    delta = d["depositionChangeSeconds"]
    dev = items["continuous-motor-develop-intact"]["first"]
    early = items[normal]["first"]["deposition"]
    late = items["continuous-probe-heldA-intact"]["first"]["deposition"]
    lines = [
        "# 从首次相遇到卵离开身体",
        "",
        "[方案](../../reproduction/PROTOCOL.md) · [全部读数索引](continuous.json) · [机械中断](interruptions.md) · [生殖道与回路](../../essay.md#935-体内卵储精和实际落卵) · [从相同初态运行](https://megagimen.github.io/Cyber-Fruitfly/pair.html?scene=heldA)",
        "",
        f"固定输入和无束缚双体的组合要求，R2 {status(d['r2'])}。原雌蝇和增加掘入反馈后的同一对完整链条，R3 双体部分{status(d['r3Paired'])}。单雌选址、未交配与断路实验另列。这些结果只涉及有限初态。孵化与种群延续未模拟。",
        "",
        "每场独立从成熟成虫释放。雌蝇起初有三枚成熟卵，子宫为空，没有精子或性肽。相同一片软面从开始就存在。压力由接触提供。求偶、接合、松开、卵成熟和落卵没有外部动作表。机械中断组按登记时刻施加外力。两只的三维位置自由积分，生殖器的几何与肌肉是简化模型。",
        "",
        "## 同一初态的差别",
        "",
        f"开发初态 84971。早期线性模型与局部抑制模型有 {len(u['commonColumns'])} 个共同字段，最先改变的保存样本在 {u['firstDifferent'][0]:.2f} 秒。早期版本转移后直到 4,500 秒仍未松开，没有卵离开身体。局部抑制版在 {dev['separated']:,.2f} 秒松开，在 [{dev['deposition']:,.2f} 秒](https://megagimen.github.io/Cyber-Fruitfly/cycle.html?run=continuous-motor-develop-intact&s={dev['deposition']:.2f})落下一枚受精卵。对照中的感觉与运动回路都有变化，不把全部效果归因于一个突触。",
        "",
        f"留出初态 52249。局部抑制版和增加掘入反馈版共有 {len(v['commonColumns'])} 个相同名称的字段，从开始到 {v['until']:,.2f} 秒，{v['identicalSamples']:,} 条保存记录完全一致。第 {v['firstDifferent'][0]:,.2f} 秒首次可见 {'、'.join(v['changed'])} 读数不同。排卵、受精和末端首次接触时刻相同。卵离开身体分别在 [{early:,.2f} 秒](https://megagimen.github.io/Cyber-Fruitfly/cycle.html?run=continuous-motor-heldA-intact&s={early:.2f})与 [{late:,.2f} 秒](https://megagimen.github.io/Cyber-Fruitfly/cycle.html?run=continuous-probe-heldA-intact&s={late:.2f})，相差 {delta:.2f} 秒。只比较有记录的字段。同一起点的两次运行不能当两个独立留出样本。",
        "",
        "## 行为时刻",
        "",
        "以下时刻均从释放起算，单位为秒。表中的开始指最长一次接合的开始。分离是转移开始后的实际脱离，拉开是此后间距首次超过 3 mm。外力打断但没有发生转移时，实际松开见[中断报告](interruptions.md)。",
        "",
        "| 场次 | 连接次数 | 开始 | 最长持续 | Crz 募集 | 首次转移 | 最后转移 | 首次储存 | 终止请求 | 分离 | 拉开 | 排卵 | 受精 | 落卵 |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    label = lambda k: f"[{plan[k][0]}]({k}.json)"
    for k, x in items.items():
        f = x["first"]
        seq = [
            x["held"],
            x["duration"],
            *[
                f.get(t)
                for t in (
                    "recruitment",
                    "sperm",
                    "lastSperm",
                    "stored",
                    "request",
                    "separated",
                    "apart",
                    "ovulation",
                    "fertilization",
                    "deposition",
                )
            ],
        ]
        lines.append(
            f"| {label(k)} | {x['opportunities']} | "
            + " | ".join(map(clock, seq))
            + " |"
        )
    lines += [
        "",
        "## 物质收支",
        "",
        "| 场次 | 转入 | 游离 | 储精 | 排出损失 | 已用 | 精液份额 | 排卵 | 外界卵 | 其中受精 |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for k, x in items.items():
        lines.append(
            f"| {label(k)} | {x['received']} | {x['free']} | {x['stored']} | {x['lost']} | {x['used']} | {x['fluid']:.4f} | {x['ovulated']} | {x['eggs']} | {x['fertile']} |"
        )
    lines += [
        "",
        "雄蝇的 4,000 个模型精子和一份精液是器官初始量。没有把实际转移数量解读为活体定量预测。每个病例检查实际接触、持续对位、身体分离后是否还有转移、能量和水、精液与精子余额，以及子宫内外卵的数量。",
        "",
        "## 配对干预",
        "",
    ]
    for z in d["interventions"]:
        lines.append(
            f"- 第 {z['at']} 秒干预。与自然组在干预前和干预时一致的样本共 {z['identical']} 个，干预时已转入 {z['before']} 个。实际脱离 {clock(z['opening'])} 秒。中断判据{status(z['success'])}。"
        )
    lines += [
        "",
        f"独立钳制实验中 vCrz、下游转移群、导管或导管投射关闭时零转移的判据{status(d['separateClamps'])}。该结果不证明所有候选中继在活体中必需。",
        "",
        "## 数据密度及开销",
        "",
        "模拟按每步 10 ms 进行。位置和活动值在前 30 秒、弯腹明显时按 0.1 秒记录，其他时刻每 2 秒记录，另存接合变化、首次转移与落卵的实际帧。精确时刻由每步观察器记下。CPU 和有效时长不含系统中断后回退到检查点所丢弃的片段，内存为单进程高水位。局部抑制留出组在第 480 和 2,880 秒恢复，局部抑制开发组在第 120、600、720、1,680、3,360 和 3,600 秒恢复，掘入反馈留出组在第 360、1,200 和 2,520 秒恢复。",
        "",
        "| 场次 | 仿真 s | 有效用时 s | CPU s | 内存 MiB | 保存帧 |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for k, x in items.items():
        lines.append(
            f"| {label(k)} | {runs[k]['duration']} | {x['elapsed']:.1f} | {x['cpu']:.1f} | {x['peakKiB']/1024:.1f} | {len(runs[k]['history'])} |"
        )
    lines += ["", "复查使用 `python3 tools/continuous_report.py --check`。"]
    save_doc("continuous.md", lines)


def run():
    for trial in read("short-motor"):
        measure(trial, True)
    if "--self-test" in sys.argv:
        print(
            "Conservation and time ordering verified for all five unrestricted short runs"
        )
        return
    runs = {i: read(i) for i in plan if (P / (i + ".json")).exists()}
    audited = {i: measure(t) for i, t in runs.items()}
    print("Continuous records", list(audited))
    print("Chains", [(i, d["natural"], d["chain"]) for i, d in audited.items()])
    preliminary(runs, audited)
    if "--check-interruptions" in sys.argv:
        return
    if "--check" in sys.argv or "--complete" in sys.argv:
        assert runs.keys() == plan.keys()
    if len(runs) < len(plan):
        return
    normal = "continuous-motor-heldA-intact"
    cuts = [
        intervention(runs[normal], runs["continuous-motor-heldA-" + arm], at)
        for arm, at in [("separate", 240), ("mid", 500)]
    ]
    clamps = {x["mode"]: x for x in read("bench")["assays"]}
    zero = all(
        clamps[k]["total"] == clamps[k]["fluid"] == 0
        for k in ("vCrz", "ssft", "duct", "ductProjection", "early")
    )
    r2 = audited[normal]["natural"] and all(c["success"] for c in cuts) and zero
    r3 = audited[normal]["chain"] and audited["continuous-probe-heldA-intact"]["chain"]
    trial = runs["continuous-probe-heldA-intact"]
    matched = dict(
        release=common_prefix(
            runs["continuous-develop-intact"], runs["continuous-motor-develop-intact"]
        ),
        tip=common_prefix(runs[normal], trial),
    )
    for event in (
        "sperm",
        "stored",
        "separated",
        "ovulation",
        "fertilization",
        "contact",
    ):
        assert trial["first"][event] == runs[normal]["first"][event]
    assert set(matched["tip"]["changed"]) == {"ppk"}
    delay = round(trial["first"]["deposition"] - runs[normal]["first"]["deposition"], 2)
    data = {
        "matched": matched,
        "depositionChangeSeconds": delay,
        "trials": audited,
        "interventions": cuts,
        "separateClamps": zero,
        "r2": r2,
        "r3Paired": r3,
    }
    out = P / "continuous.json"
    if "--check" in sys.argv:
        assert json.loads(out.read_bytes()) == data
    else:
        out.write_text(
            json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
        )
    paired_report(runs, data)
    print("Paired interruptions and transfer", r2, "Two continuous chains", r3)


if __name__ == "__main__":
    run()
